import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {audit} from "@/lib/server/audit";
import {paise,sumPaise} from "@/lib/money";
import {parseRupees} from "@/lib/server/payment-money";
import {cashLock} from "@/lib/server/cash-journal";
import {contribution} from "@/lib/server/profitability";
import {validateTaxDocument,type TaxDocumentInput} from "@/lib/server/tax-document";
import {z} from "zod";
export async function GET(req:Request){
 return guarded(async()=>{
  await requireRole("payments","manage");
  const q=new URL(req.url).searchParams,month=q.get("month")??new Date(Date.now()+19800000).toISOString().slice(0,7);
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return json({error:"Invalid reporting month"},400);
  const start=new Date(month+"-01T00:00:00+05:30"),[y,m]=month.split("-").map(Number),end=new Date(Date.UTC(y,m,1)-19800000);
  const range={gte:start,lt:end};
  const [orders,expenses,openCollections,unreconciled,legacy]=await Promise.all([
   db.order.findMany({where:{deliveredAt:range,status:{in:["delivered","returned"]}},include:{items:true,payments:true,refunds:true,returnRequests:true},orderBy:{deliveredAt:"desc"}}),
   db.businessExpense.findMany({where:{OR:[{incurredAt:range},{orderId:{not:null}}]},orderBy:{createdAt:"desc"}}),
   db.payment.findMany({where:{method:{in:["cod","upi"]},status:"pending",order:{status:{in:["delivered","returned"]}}},select:{amount:true}}),
   db.payment.findMany({where:{reconciled:false,status:{in:["success","partially_refunded","refunded"]}},select:{amount:true,feePaise:true}}),
   db.order.count({where:{status:{in:["delivered","returned"]},deliveredAt:null}})]);
  const ids=orders.map(o=>o.id),[costs,replacements,taxDocs]=await Promise.all([db.orderItemCost.findMany({where:{orderId:{in:ids}}}),db.replacementCost.findMany({where:{orderId:{in:ids}}}),db.taxDocument.findMany({where:{orderId:{in:ids}}})]);
  const costMap=new Map(costs.map(c=>[c.itemId,c])),activeExpenses=expenses.filter(e=>!e.reversedAt);
  const expenseTotal=(orderId:string,category:string)=>{const rows=activeExpenses.filter(e=>e.orderId===orderId&&e.category===category);return rows.length?rows.reduce((n,e)=>n+e.amountPaise,0):null;};
  const productMap=new Map<string,{product:string;units:number;grossPaise:number;knownCostPaise:number;missingUnits:number}>();
  const rows=orders.map(o=>{
   const items=o.items.filter(i=>i.qty>i.qtyCancelled);
   let itemCost=0,missingItems=false;
   for(const i of items){const qty=i.qty-i.qtyCancelled,c=costMap.get(i.id);if(!c)missingItems=true;else itemCost+=c.unitCostPaise*qty;
    const key=i.productId??i.name,p=productMap.get(key)??{product:i.name,units:0,grossPaise:0,knownCostPaise:0,missingUnits:0};
    p.units+=qty;p.grossPaise+=paise(i.unitPrice)*qty;if(c)p.knownCostPaise+=c.unitCostPaise*qty;else p.missingUnits+=qty;productMap.set(key,p);}
   const replacementRows=replacements.filter(r=>r.orderId===o.id);
   const shipped=o.returnRequests.filter(r=>r.replacementShipment);
   const missingReplacement=shipped.some(r=>!replacementRows.some(c=>c.returnId===r.id))||replacementRows.some(c=>c.unitCostPaise===null);
   const gateway=o.payments.filter(p=>["success","partially_refunded","refunded"].includes(p.status));
   const fee= gateway.length===1&&gateway[0].feePaise!==null?gateway[0].feePaise:null;
   const refundPaise=sumPaise(o.refunds.filter(r=>r.status==="completed").map(r=>r.amount));
   const docs=taxDocs.filter(d=>d.orderId===o.id);let taxPaise:number|null=null;
   if(docs.some(d=>d.kind==="invoice")){
    try{const invoice=docs.find(d=>d.kind==="invoice")!,i=validateTaxDocument(JSON.parse(invoice.snapshot) as TaxDocumentInput),credits=docs.filter(d=>d.kind==="credit_note").map(d=>validateTaxDocument(JSON.parse(d.snapshot) as TaxDocumentInput));if(credits.reduce((n,d)=>n+d.total,0)===refundPaise)taxPaise=i.cgst+i.sgst+i.igst-credits.reduce((n,d)=>n+d.cgst+d.sgst+d.igst,0);}catch{taxPaise=null;}
   }
   const input={grossPaise:paise(o.total),refundPaise,itemCostPaise:missingItems||!items.length?null:itemCost,replacementCostPaise:missingReplacement?null:replacementRows.reduce((n,c)=>n+c.qty*(c.unitCostPaise??0),0),feePaise:fee,courierPaise:expenseTotal(o.id,"courier"),packagingPaise:expenseTotal(o.id,"packaging"),otherPaise:expenseTotal(o.id,"order_other")??0,taxPaise};
   const calc=contribution(input);
   return {id:o.id,orderNo:o.orderNo,deliveredAt:o.deliveredAt,...input,...calc,pendingRefund:o.refunds.some(r=>["pending","approved","processing"].includes(r.status)),collectionRecorded:gateway.length>0};
  });
  const overhead=activeExpenses.filter(e=>!e.orderId&&e.incurredAt>=start&&e.incurredAt<end).reduce((n,e)=>n+e.amountPaise,0);
  const complete=rows.filter(r=>r.afterOutputTax!==null&&!r.pendingRefund&&r.collectionRecorded);
  return json({month,summary:{delivered:rows.length,grossPaise:rows.reduce((n,r)=>n+r.grossPaise,0),refundPaise:rows.reduce((n,r)=>n+r.refundPaise,0),knownCostPaise:rows.reduce((n,r)=>n+r.knownCost,0),complete:complete.length,overheadPaise:overhead,contributionPaise:rows.length&&complete.length===rows.length?complete.reduce((n,r)=>n+(r.afterOutputTax??0),0)-overhead:null,codOutstandingPaise:sumPaise(openCollections.map(p=>p.amount)),unreconciledGrossPaise:sumPaise(unreconciled.map(p=>p.amount)),legacyMissingDeliveryDate:legacy},rows,products:[...productMap.values()].map(p=>({...p,marginPaise:p.missingUnits?null:p.grossPaise-p.knownCostPaise})),expenses:expenses.filter(e=>e.incurredAt>=start&&e.incurredAt<end).slice(0,500)});
 });
}
const entry=z.object({action:z.literal("record"),orderNo:z.string().trim().max(80).optional(),category:z.enum(["courier","packaging","order_other","rent","utilities","marketing","staff","other_overhead"]),amount:z.string(),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reference:z.string().trim().min(3).max(100),note:z.string().trim().max(300).optional()});
const reverse=z.object({action:z.literal("reverse"),id:z.string(),reason:z.string().trim().min(8).max(300)});
export async function POST(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("payments","manage"),p=z.discriminatedUnion("action",[entry,reverse]).safeParse(await req.json().catch(()=>null));
  if(!p.success)return json({error:"Complete expense evidence"},400);
  const input=p.data;
  if(input.action==="reverse"){return db.$transaction(async tx=>{await cashLock(tx);if(await tx.cashJournalEntry.count({where:{kind:"expense",sourceId:input.id,reversedAt:null}}))throw json({error:"Reverse linked cash evidence first"},409);const changed=await tx.businessExpense.updateMany({where:{id:input.id,reversedAt:null},data:{reversedAt:new Date(),reversalReason:input.reason}});if(changed.count!==1)return json({error:"Expense already reversed or missing"},409);await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"expense.reverse",entity:"businessExpense",entityId:input.id,after:JSON.stringify({reason:input.reason})}});return json({ok:true});});}
  let amountPaise:number;try{amountPaise=parseRupees(input.amount);}catch{return json({error:"Invalid amount; use up to two decimals"},400);}
  const date=new Date(input.date+"T00:00:00+05:30");if(!Number.isFinite(+date)||new Date(+date+19800000).toISOString().slice(0,10)!==input.date||+date>Date.now())return json({error:"Invalid incurred date"},400);
  const orderCategory=["courier","packaging","order_other"].includes(input.category);
  if(orderCategory!==Boolean(input.orderNo))return json({error:"Order-linked costs require order number; overhead must be unlinked"},400);
  if(amountPaise===0&&(!input.note||input.note.length<8))return json({error:"Zero cost requires explicit evidence"},400);
  const order=input.orderNo?await db.order.findUnique({where:{orderNo:input.orderNo}}):null;if(input.orderNo&&!order)return json({error:"Order not found"},404);
  if(await db.businessExpense.findUnique({where:{category_reference:{category:input.category,reference:input.reference}}}))return json({error:"Expense reference already registered"},409);
  const expense=await db.businessExpense.create({data:{orderId:order?.id,category:input.category,amountPaise,incurredAt:date,reference:input.reference,note:input.note,createdBy:actor.id}});
  await audit(actor,"expense.record","businessExpense",expense.id,{after:{category:expense.category,amountPaise,reference:expense.reference}});return json({expense},201);
 });
}
