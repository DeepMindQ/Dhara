import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";

import {getSettings} from "@/lib/server/settings";
import {taxDocumentSchema,validateTaxDocument,type TaxDocumentInput} from "@/lib/server/tax-document";
import {paise} from "@/lib/money";
export async function GET(){
 return guarded(async()=>{await requireRole("payments","manage");return json({documents:await db.taxDocument.findMany({orderBy:{createdAt:"desc"},take:100})});});
}
export async function POST(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("payments","manage");
  const parsed=taxDocumentSchema.safeParse(await req.json().catch(()=>null));
  if(!parsed.success)return json({error:"Complete verified tax document fields",fields:parsed.error.flatten().fieldErrors},400);
  const input=parsed.data,settings=await getSettings();
  if(!settings.gstin||settings.gstin.toUpperCase()!==input.supplierGstin)return json({error:"Supplier GSTIN must first be verified in store settings"},409);
  let totals;try{totals=validateTaxDocument(input);}catch(e){return json({error:(e as Error).message},400);}
  const order=await db.order.findUnique({where:{orderNo:input.orderNo}});
  if(!order)return json({error:"Order not found"},404);
  const doc=await db.$transaction(async tx=>{
   // Serialize document numbering across different orders as well as within an order.
   await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"tax-document:"+input.supplierGstin+":"+totals.financialYear+":"+input.number}))`;
   await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
   const fresh=await tx.order.findUniqueOrThrow({where:{id:order.id}});
   if(!fresh.invoiceNo)throw json({error:"Original order invoice missing"},409);
   const original=await tx.taxDocument.findFirst({where:{orderId:order.id,kind:"invoice"}});
   if(input.kind==="invoice"){
    if(original||input.refundId||!["shipped","out_for_delivery","delivered","partially_delivered","returned","returned_to_origin","delivery_failed"].includes(fresh.status)||totals.total!==paise(fresh.total))throw json({error:"Invoice must match dispatched order and be unique"},409);
   }else{
    const refund=input.refundId?await tx.refund.findFirst({where:{id:input.refundId,orderId:order.id,status:"completed"}}):null;
    if(!original||!refund||totals.total!==paise(refund.amount)||original.supplierGstin!==input.supplierGstin||totals.date<original.issuedOn)throw json({error:"Credit note requires original tax invoice and exact completed refund"},409);
    if(await tx.taxDocument.findUnique({where:{refundId:refund.id}}))throw json({error:"Refund already documented"},409);
    const originalInput=JSON.parse(original.snapshot) as TaxDocumentInput;
    if(originalInput.placeOfSupply!==input.placeOfSupply||(originalInput.recipientGstin??null)!==(input.recipientGstin??null))throw json({error:"Credit note must match original recipient GSTIN and place of supply"},409);
    const orig=validateTaxDocument(originalInput);
    const previous=await tx.taxDocument.findMany({where:{orderId:order.id,kind:"credit_note"}});
    const used=previous.map(x=>validateTaxDocument(JSON.parse(x.snapshot) as TaxDocumentInput));
    for(const k of ["taxable","cgst","sgst","igst","total"] as const)if(used.reduce((n,x)=>n+x[k],0)+totals[k]>orig[k])throw json({error:"Credit exceeds original tax document"},409);
   }
   if(await tx.taxDocument.findFirst({where:{supplierGstin:input.supplierGstin,financialYear:totals.financialYear,number:input.number}}))throw json({error:"Document number already registered"},409);
   const saved=await tx.taxDocument.create({data:{orderId:order.id,refundId:input.kind==="credit_note"?input.refundId:null,kind:input.kind,supplierGstin:input.supplierGstin,financialYear:totals.financialYear,number:input.number,issuedOn:totals.date,reviewReference:input.reviewReference,originalDocumentId:input.kind==="credit_note"?original?.id:null,snapshot:JSON.stringify(input),createdBy:actor.id}});
   await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"tax_document.register",entity:"taxDocument",entityId:saved.id,after:JSON.stringify({number:saved.number,kind:saved.kind,reviewReference:saved.reviewReference,totalPaise:totals.total,originalDocumentId:saved.originalDocumentId,refundId:saved.refundId})}});
   return saved;
  });
  return json({document:doc},201);
 });
}
