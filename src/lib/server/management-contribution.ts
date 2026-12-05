import type {Prisma} from "@prisma/client";
import {json} from "./auth";
import {paise,sumPaise} from "@/lib/money";
import {contribution} from "./profitability";
import {validateTaxDocument,type TaxDocumentInput} from "./tax-document";
export async function managementContribution(tx:Prisma.TransactionClient,start:Date,end:Date){
  const range={gte:start,lt:end};
  const [orders,expenses,openCollections,unreconciled,legacy]=await Promise.all([
   tx.order.findMany({where:{deliveredAt:range,status:{in:["delivered","returned"]}},include:{items:true,payments:true,refunds:true,returnRequests:true},orderBy:{deliveredAt:"desc"},take:2001}),
   tx.businessExpense.findMany({where:{OR:[{incurredAt:range},{orderId:{not:null}}]},orderBy:{createdAt:"desc"},take:10001}),
   tx.payment.findMany({where:{method:{in:["cod","upi"]},status:"pending",order:{status:{in:["delivered","returned"]}}},select:{amount:true},take:20001}),
   tx.payment.findMany({where:{reconciled:false,status:{in:["success","partially_refunded","refunded"]}},select:{amount:true,feePaise:true},take:20001}),
   tx.order.count({where:{status:{in:["delivered","returned"]},deliveredAt:null}})]);
  if(orders.length>2000||expenses.length>10000||openCollections.length>20000||unreconciled.length>20000)throw json({error:"Contribution report exceeds bounded volume"},422);
  const ids=orders.map(o=>o.id),[costs,replacements,taxDocs]=await Promise.all([tx.orderItemCost.findMany({where:{orderId:{in:ids}},take:50001}),tx.replacementCost.findMany({where:{orderId:{in:ids}}}),tx.taxDocument.findMany({where:{orderId:{in:ids}}})]);
  if([costs,replacements,taxDocs].some(r=>r.length>50000))throw json({error:"Contribution evidence exceeds bounded volume"},422);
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
  return {summary:{delivered:rows.length,grossPaise:rows.reduce((n,r)=>n+r.grossPaise,0),refundPaise:rows.reduce((n,r)=>n+r.refundPaise,0),knownCostPaise:rows.reduce((n,r)=>n+r.knownCost,0),complete:complete.length,overheadPaise:overhead,contributionPaise:rows.length&&complete.length===rows.length?complete.reduce((n,r)=>n+(r.afterOutputTax??0),0)-overhead:null,codOutstandingPaise:sumPaise(openCollections.map(p=>p.amount)),unreconciledGrossPaise:sumPaise(unreconciled.map(p=>p.amount)),legacyMissingDeliveryDate:legacy},rows,products:[...productMap.values()].map(p=>({...p,marginPaise:p.missingUnits?null:p.grossPaise-p.knownCostPaise})),expenses:expenses.filter(e=>e.incurredAt>=start&&e.incurredAt<end)};
}
