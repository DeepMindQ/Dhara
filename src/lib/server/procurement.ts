import {db} from "@/lib/db";
import {json,type SessionUser} from "./auth";
import {packsOf} from "./orders";
import {can} from "./roles";
import {catalogueLock} from "./catalogue-management";
import {outstanding,type PurchaseCommand} from "@/lib/procurement";
import type {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
const include={supplier:{select:{id:true,name:true,active:true}},lines:{include:{receipts:true}}} as const;
export const purchaseInclude=include;
const dayStart=(day:string)=>new Date(day+"T00:00:00+05:30");
const dayEnd=(day:string)=>new Date(+dayStart(day)+86400000-1);
async function productPack(tx:Prisma.TransactionClient,productId:string,packId:string){
 await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${productId} FOR UPDATE`;
 const p=await tx.product.findUnique({where:{id:productId}}),pack=p&&packsOf(p).find(pk=>pk.id===packId);
 if(!p?.isActive||!pack)throw json({error:"Select a current active product and pack"},409);
 return {p,pack};
}
async function event(tx:Prisma.TransactionClient,actor:SessionUser,action:string,id:string,after:unknown){await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"procurement."+action,entity:"purchase_order",entityId:id,after:JSON.stringify(after)}});}
export async function purchaseAction(actor:SessionUser,input:PurchaseCommand){
 return db.$transaction(async tx=>{
  // All catalogue mutations and procurement commands use the same catalogue lock;
  // product rows precede any batch creation, matching checkout lock ordering.
  await catalogueLock(tx);const now=new Date();
  const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true,staffAccess:true}});
  if(!current?.isActive||!can(current.role,"inventory","manage",current.staffAccess))throw json({error:"Inventory management access required"},403);
  if(input.action==="create"){
   if(dayEnd(input.expectedDay)<now)throw json({error:"Expected delivery cannot be in the past"},400);
   if(!await tx.supplier.findFirst({where:{id:input.supplierId,active:true}}))throw json({error:"Select an active supplier"},400);
   const keys=input.lines.map(l=>JSON.stringify([l.productId,l.packId]));if(new Set(keys).size!==keys.length)throw json({error:"Duplicate product and pack"},400);
   const lines:Prisma.PurchaseOrderLineCreateWithoutPurchaseOrderInput[]=[];for(const l of [...input.lines].sort((a,b)=>a.productId.localeCompare(b.productId)||a.packId.localeCompare(b.packId))){const {p,pack}=await productPack(tx,l.productId,l.packId);lines.push({...l,productName:p.name,packLabel:pack.label});}
   const po=await tx.purchaseOrder.create({data:{number:"PO-"+randomUUID(),supplierId:input.supplierId,expectedAt:dayEnd(input.expectedDay),note:input.note,createdBy:actor.id,lines:{create:lines}},include});await event(tx,actor,"create",po.id,po);return {order:po};
  }
  await tx.$queryRaw`SELECT "id" FROM "PurchaseOrder" WHERE "id" = ${input.id} FOR UPDATE`;
  const po=await tx.purchaseOrder.findUnique({where:{id:input.id},include});if(!po)throw json({error:"Purchase order not found"},404);
  if(input.action==="receive"){
   const prior=await tx.procurementReceipt.findUnique({where:{requestKey:input.requestKey}});
   if(prior)throw json({error:"Receipt key already recorded; refresh purchase order"},409);
  }
  if(po.revision!==input.revision)throw json({error:"Purchase order changed; reload"},409);
  if(input.action==="approve"){
   if(current.role!=="SUPER_ADMIN")throw json({error:"Owner approval required"},403);
   if(po.status!=="draft"||!po.supplier.active)throw json({error:"Only draft orders for active suppliers can be approved"},409);
   for(const l of po.lines)await productPack(tx,l.productId,l.packId);
   const updated=await tx.purchaseOrder.update({where:{id:po.id},data:{status:"approved",approvedBy:actor.id,approvedAt:now,revision:{increment:1}},include});await event(tx,actor,"approve",po.id,{revision:updated.revision});return {order:updated};
  }
  if(input.action==="close"){
   if(current.role!=="SUPER_ADMIN")throw json({error:"Owner approval required"},403);
   if(!["draft","approved","partial"].includes(po.status))throw json({error:"Order cannot be closed"},409);
   const updated=await tx.purchaseOrder.update({where:{id:po.id},data:{status:po.lines.some(l=>l.receipts.some(r=>r.acceptedQty>0))?"closed":"cancelled",closedAt:now,closeReason:input.reason,revision:{increment:1}},include});await event(tx,actor,"close",po.id,{status:updated.status,reason:input.reason});return {order:updated};
  }
  if(!["approved","partial"].includes(po.status)||!po.supplier.active)throw json({error:"Approved open order and active supplier required"},409);
  const line=po.lines.find(l=>l.id===input.lineId);if(!line)throw json({error:"Order line not found"},404);
  const remaining=outstanding(line.orderedQty,line.receipts);if(input.acceptedQty+input.rejectedQty<=0||input.acceptedQty+input.rejectedQty>remaining)throw json({error:"Receipt exceeds outstanding quantity or is empty"},409);
  if(input.rejectedQty&&(!input.reason||input.reason.length<3))throw json({error:"Rejection evidence required"},400);
  let batchId:string|null=null;
  if(input.acceptedQty){
   const {p,pack}=await productPack(tx,line.productId,line.packId);
   if(!input.batchCode||input.batchCode.length<2||!input.mfgDay||!input.expiryDay)throw json({error:"Accepted goods require batch and manufacturing/expiry dates"},400);
   const mfg=dayStart(input.mfgDay),expiry=dayEnd(input.expiryDay);if(mfg>now||expiry<=now||expiry<=mfg)throw json({error:"Invalid batch dates"},400);
   if(await tx.productBatch.findUnique({where:{batchCode:input.batchCode}}))throw json({error:"Batch code already exists"},409);
   await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${po.number+":"+input.reference},true)`;
   const batch=await tx.productBatch.create({data:{productId:p.id,packId:pack.id,packLabel:pack.label,sku:pack.sku??p.slug+"-"+pack.id,batchCode:input.batchCode,mfgDate:mfg,bestBefore:expiry,qty:input.acceptedQty,note:"Procurement "+po.number}});
   batchId=batch.id;await tx.stockReceipt.create({data:{batchId,supplierId:po.supplierId,reference:input.reference,receivedQty:input.acceptedQty,unitCostPaise:line.unitCostPaise,receivedAt:now,createdBy:actor.id}});
  }
  const receipt=await tx.procurementReceipt.create({data:{lineId:line.id,requestKey:input.requestKey,reference:input.reference,acceptedQty:input.acceptedQty,rejectedQty:input.rejectedQty,reason:input.reason,batchId,receivedAt:now,receivedBy:actor.id}});
  const complete=po.lines.every(l=>outstanding(l.orderedQty,l.receipts)-(l.id===line.id?input.acceptedQty:0)===0);
  const anyAccepted=po.lines.some(l=>l.receipts.some(r=>r.acceptedQty>0))||input.acceptedQty>0;
  const updated=await tx.purchaseOrder.update({where:{id:po.id},data:{status:complete?"received":anyAccepted?"partial":"approved",revision:{increment:1},...(complete?{closedAt:now}:{})},include});
  await event(tx,actor,"receive",po.id,{receipt,status:updated.status});return {order:updated,receipt};
 },{timeout:20000,maxWait:10000});
}
