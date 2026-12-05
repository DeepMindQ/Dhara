import {db} from "@/lib/db";
import {can} from "./roles";
import {json,type SessionUser} from "./auth";
import type {Prisma} from "@prisma/client";
import {parseRupees} from "./payment-money";
import {paise} from "@/lib/money";
import {z} from "zod";
export const cashLock=async(tx:Prisma.TransactionClient)=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"finance-cash-journal"}))`;};
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const cashCommand=z.discriminatedUnion("action",[
 z.object({action:z.literal("record"),account:z.string().trim().min(2).max(60),reference:z.string().trim().min(3).max(100),date,kind:z.enum(["settlement","expense","supplier","refund","other_credit","other_debit"]),sourceId:z.string().min(1).max(120).optional(),amount:z.string(),note:z.string().trim().min(8).max(300)}),
 z.object({action:z.literal("reverse"),id:z.string().min(1),reason:z.string().trim().min(8).max(300)})
]);
async function event(tx:Prisma.TransactionClient,actor:SessionUser,action:string,id:string,after:unknown){await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"cash."+action,entity:"cash_journal",entityId:id,after:JSON.stringify(after)}});}
export async function cashAction(actor:SessionUser,input:z.infer<typeof cashCommand>){
 return db.$transaction(async tx=>{await cashLock(tx);
 const user=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true,staffAccess:true}});if(!user?.isActive||!can(user.role,"payments","manage",user.staffAccess))throw json({error:"Finance management access required"},403);
 if(input.action==="reverse"){const n=await tx.cashJournalEntry.updateMany({where:{id:input.id,reversedAt:null},data:{reversedAt:new Date(),reversalReason:input.reason}});if(n.count!==1)throw json({error:"Cash entry missing or already reversed"},409);await event(tx,actor,"reverse",input.id,{reason:input.reason});return {ok:true};}
 const bookedAt=new Date(input.date+"T00:00:00+05:30");if(!Number.isFinite(+bookedAt)||new Date(+bookedAt+19800000).toISOString().slice(0,10)!==input.date||bookedAt>new Date())throw json({error:"Invalid bank statement date"},400);
 let amountPaise:number;try{amountPaise=parseRupees(input.amount);if(!amountPaise)throw Error("Zero");}catch{throw json({error:"Enter a positive amount with at most two decimals"},400);}
 const linked=!input.kind.startsWith("other_");if(linked!==Boolean(input.sourceId))throw json({error:"Choose the corresponding evidence record"},400);
 const account=input.account.toLowerCase(),reference=input.reference.toUpperCase();
 if(await tx.cashJournalEntry.findUnique({where:{account_reference:{account,reference}}}))throw json({error:"Statement reference already recorded (including reversed entries)"},409);
 if(input.sourceId){
  const prior=await tx.cashJournalEntry.aggregate({where:{kind:input.kind,sourceId:input.sourceId,reversedAt:null},_sum:{amountPaise:true}}),used=prior._sum.amountPaise??0;
  if(input.kind==="settlement"){const p=await tx.payment.findUnique({where:{id:input.sourceId}});if(!p?.reconciled||p.bankNetPaise!==amountPaise||!p.settlementDate||used||!p.settlementRef||bookedAt<p.settlementDate)throw json({error:"Match one reconciled bank credit exactly; no duplicate settlement"},409);}
  if(input.kind==="refund"){const r=await tx.refund.findUnique({where:{id:input.sourceId}});if(!r||r.status!=="completed"||!r.processedAt||!r.reference||r.gateway==="razorpay"||await tx.settlementAdjustment.count({where:{refundId:r.id}})||amountPaise!==paise(r.amount)||used)throw json({error:"Only separately paid, completed manual refunds can be linked; gateway/settlement deductions are excluded"},409);}
  if(input.kind==="expense"){const e=await tx.businessExpense.findUnique({where:{id:input.sourceId}});if(!e||e.reversedAt||used+amountPaise>e.amountPaise)throw json({error:"Payment exceeds active expense balance"},409);}
  if(input.kind==="supplier"){const po=await tx.purchaseOrder.findUnique({where:{id:input.sourceId},include:{lines:{include:{receipts:true}}}});if(!po||!["approved","partial","received","closed"].includes(po.status))throw json({error:"Approved procurement evidence required"},409);const open=["approved","partial"].includes(po.status),cap=po.lines.reduce((n,l)=>n+l.unitCostPaise*(open?l.orderedQty:l.receipts.reduce((a,r)=>a+r.acceptedQty,0)),0);if(used+amountPaise>cap)throw json({error:"Supplier payment exceeds recorded commitment"},409);}
 }
 const entry=await tx.cashJournalEntry.create({data:{account,reference,bookedAt,kind:input.kind,sourceId:input.sourceId,amountPaise,note:input.note,createdBy:actor.id}});
 await event(tx,actor,"record",entry.id,{kind:entry.kind,amountPaise,reference,sourceId:entry.sourceId});return {entry};
 },{timeout:15000,maxWait:10000});
}
