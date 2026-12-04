import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {financeInsights,type FinanceEvent,type FinanceException} from "@/lib/finance-insights";
import {istDate,DAY,salesRange} from "@/lib/sales-intelligence";
import {paise} from "@/lib/money";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("payments","manage"),q=new URL(req.url).searchParams,now=new Date(),to=q.get("to")??istDate(now),from=q.get("from")??istDate(new Date(+now-29*DAY)),format=q.get("format")??"json";
 if(!["json","xlsx"].includes(format))return json({error:"Invalid report format"},400);
 let range:ReturnType<typeof salesRange>;try{range=salesRange(from,to);if(range.days>93)throw Error("Select at most 93 days");}catch(e){return json({error:(e as Error).message},400);}
 const dates={gte:range.start,lt:range.end},captured=["success","partially_refunded","refunded"];
 const result=await db.$transaction(async tx=>{
 const [payments,refunds,expenses,exceptions,openRefunds]=await Promise.all([
 tx.payment.findMany({where:{status:{in:captured},OR:[{collectedAt:dates},{reconciled:true,settlementDate:dates}]},select:{amount:true,collectedAt:true,settlementDate:true,bankNetPaise:true,reconciled:true},take:20001}),
 tx.refund.findMany({where:{status:"completed",processedAt:dates},select:{amount:true,processedAt:true},take:20001}),
 tx.businessExpense.findMany({where:{incurredAt:dates,reversedAt:null},select:{amountPaise:true,incurredAt:true},take:20001}),
 tx.payment.findMany({where:{OR:[{status:"pending",method:{in:["cod","upi"]},order:{status:{in:["delivered","returned"]}}},{status:{in:captured},OR:[{reconciled:false},{collectedAt:null},{feePaise:null}]}]},select:{amount:true,status:true,method:true,feePaise:true,reconciled:true,collectedAt:true,order:{select:{orderNo:true,deliveredAt:true}}},take:20001}),
 tx.refund.findMany({where:{OR:[{status:{in:["pending","approved","processing"]}},{status:"completed",processedAt:null}]},select:{amount:true,status:true,createdAt:true,order:{select:{orderNo:true}}},take:20001})
 ]);
 if([payments,refunds,expenses,exceptions,openRefunds].some(r=>r.length>20000))throw json({error:"Finance record limit exceeded; review data volume before reporting"},422);
 const events:FinanceEvent[]=[],queue:FinanceException[]=[];
 for(const p of payments){if(p.collectedAt)events.push({kind:"collection",date:p.collectedAt,amountPaise:paise(p.amount)});if(p.reconciled&&p.settlementDate&&p.bankNetPaise!==null)events.push({kind:"bank",date:p.settlementDate,amountPaise:p.bankNetPaise});}
 for(const r of refunds)if(r.processedAt)events.push({kind:"refund",date:r.processedAt,amountPaise:paise(r.amount)});
 for(const e of expenses)events.push({kind:"expense",date:e.incurredAt,amountPaise:e.amountPaise});
 for(const p of exceptions){const base={orderNo:p.order.orderNo,amountPaise:paise(p.amount)};if(p.status==="pending")queue.push({...base,kind:"manual_due",since:p.order.deliveredAt});else{if(!p.reconciled)queue.push({...base,kind:"unreconciled",since:p.collectedAt});if(!p.collectedAt)queue.push({...base,kind:"missing_collection_date",since:null});if(p.feePaise===null)queue.push({...base,kind:"missing_fee",since:p.collectedAt});}}
 for(const r of openRefunds)queue.push({orderNo:r.order.orderNo,amountPaise:paise(r.amount),kind:r.status==="completed"?"missing_refund_date":"refund_pending",since:r.status==="completed"?null:r.createdAt});
 return financeInsights(events,queue,range,now);
 },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
 if(format==="xlsx"){const metadata:(string|number|null)[][]=[["From IST",from],["To IST",to],["As of",result.asOf],["Basis","Recorded collections, refunds and bank credits by their respective dates; expenses by incurred date, not paid date"],["Exceptions","Current all-time overlapping queues; do not add amounts"]];for(const [k,v] of Object.entries(result.totals))metadata.push([k+" (INR)",v/100]);const file=reportWorkbook(["date","collection","refund","bank","expense"],result.trend,metadata);await audit(actor,"finance.export","report","finance-insights");return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="finance-intelligence.xlsx"',"Cache-Control":"no-store"}});}
 return json({...result,exceptions:result.exceptions.slice(0,200),exceptionCount:result.exceptions.length,scope:{from,to}});
 });}
