import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {sumPaise} from "@/lib/money";
export async function GET(req:Request){
 return guarded(async()=>{
  await requireRole("payments","manage");
  const day=new URL(req.url).searchParams.get("date")??new Date(Date.now()+19800000).toISOString().slice(0,10);
  const start=new Date(day+"T00:00:00+05:30");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(+start)||new Date(+start+19800000).toISOString().slice(0,10)!==day||+start>Date.now())return json({error:"Invalid closing date"},400);
  const range={gte:start,lt:new Date(+start+86400000)};
  const [placed,dispatch,delivered,collections,bank,refunds,expenses,legacy,exceptions]=await Promise.all([
   db.order.findMany({where:{createdAt:range},select:{total:true,status:true}}),db.order.count({where:{dispatchedAt:range}}),db.order.count({where:{deliveredAt:range}}),
   db.payment.findMany({where:{collectedAt:range,status:{in:["success","partially_refunded","refunded"]}},select:{amount:true,method:true}}),
   db.payment.findMany({where:{reconciled:true,settlementDate:range,bankNetPaise:{not:null}},select:{bankNetPaise:true}}),
   db.refund.findMany({where:{status:"completed",processedAt:range},select:{amount:true}}),
   db.businessExpense.findMany({where:{incurredAt:range,reversedAt:null},select:{amountPaise:true}}),
   db.payment.count({where:{collectedAt:null,status:{in:["success","partially_refunded","refunded"]}}}),
   db.order.count({where:{status:{in:["delivery_failed","returned_to_origin","partially_delivered"]}}})
  ]);
  return json({date:day,orders:placed.length,orderValuePaise:sumPaise(placed.filter(o=>!["cancelled","payment_pending","payment_failed"].includes(o.status)).map(o=>o.total)),dispatch,delivered,collectionsPaise:sumPaise(collections.map(p=>p.amount)),codUpiPaise:sumPaise(collections.filter(p=>p.method!=="razorpay").map(p=>p.amount)),bankPaise:bank.reduce((n,p)=>n+(p.bankNetPaise??0),0),refundPaise:sumPaise(refunds.map(r=>r.amount)),expensesPaise:expenses.reduce((n,e)=>n+e.amountPaise,0),legacyMissingCollectionDate:legacy,currentDeliveryExceptions:exceptions});
 });
}
