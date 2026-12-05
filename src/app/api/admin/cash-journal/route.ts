import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {cashAction,cashCommand} from "@/lib/server/cash-journal";
import {paise} from "@/lib/money";
export async function GET(){return guarded(async()=>{await requireRole("payments","manage");const [entries,expenses,payments,refunds]=await Promise.all([
 db.cashJournalEntry.findMany({orderBy:{bookedAt:"desc"},take:1001}),db.businessExpense.findMany({where:{reversedAt:null},orderBy:{incurredAt:"desc"},take:1001}),db.payment.findMany({where:{reconciled:true,bankNetPaise:{gt:0}},select:{id:true,bankNetPaise:true,settlementRef:true,order:{select:{orderNo:true}}},take:1001}),db.refund.findMany({where:{status:"completed",reference:{not:null},OR:[{gateway:null},{gateway:{not:"razorpay"}}]},select:{id:true,refundNo:true,amount:true},take:1001})]);
 if(entries.length>1000||expenses.length>1000||payments.length>1000||refunds.length>1000)return json({error:"Cash journal exceeds bounded register; contact administrator"},422);
 return json({entries,choices:{expense:expenses.map(e=>({id:e.id,label:e.category+" · "+e.reference,amountPaise:e.amountPaise})),settlement:payments.map(p=>({id:p.id,label:p.order.orderNo+" · "+p.settlementRef,amountPaise:p.bankNetPaise})),refund:refunds.map(r=>({id:r.id,label:r.refundNo,amountPaise:paise(r.amount)}))}});});}
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("payments","manage"),p=cashCommand.safeParse(await req.json().catch(()=>null));if(!p.success)return json({error:p.error.issues[0]?.message??"Invalid cash entry"},400);if(p.data.action==="record"&&p.data.kind==="supplier")return json({error:"Supplier payments are outside the online store scope"},403);return json(await cashAction(actor,p.data),p.data.action==="record"?201:200);});}
