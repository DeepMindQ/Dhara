import {z} from "zod";
const id=z.string().min(1).max(120),revision=z.number().int().positive();
const money=z.number().int().min(0).max(2147483647);
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v);return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;},"Invalid date");
export const purchaseCommand=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),supplierId:id,expectedDay:day,note:z.string().trim().min(3).max(300),lines:z.array(z.object({productId:id,packId:id,orderedQty:z.number().int().min(1).max(100000),unitCostPaise:money})).min(1).max(30)}),
 z.object({action:z.literal("approve"),id,revision}),
 z.object({action:z.literal("close"),id,revision,reason:z.string().trim().min(8).max(300)}),
 z.object({action:z.literal("receive"),id,revision,lineId:id,requestKey:z.string().uuid(),reference:z.string().trim().min(2).max(100),acceptedQty:z.number().int().min(0).max(100000),rejectedQty:z.number().int().min(0).max(100000),reason:z.string().trim().max(300).optional(),batchCode:z.string().trim().max(40).optional(),mfgDay:day.optional(),expiryDay:day.optional()})
]);
export type PurchaseCommand=z.infer<typeof purchaseCommand>;
export const outstanding=(ordered:number,receipts:readonly {acceptedQty:number}[])=>Math.max(0,ordered-receipts.reduce((n,r)=>n+r.acceptedQty,0));
export function demandPlan(stock:number,open:number,minimum:number,recent30:number,prior30:number,leadDays:number,coverDays:number,safety:number){
 // Transparent weighted historical delivery rate; not a model of lost demand.
 const rate=(recent30*2+prior30)/90,forecast=Math.ceil(rate*30),target=Math.max(minimum,Math.ceil(rate*(leadDays+coverDays))+safety);
 return {dailyRate:rate,forecast30:forecast,target,proposed:Math.max(0,target-stock-open),coverageDays:rate>0?Math.floor(stock/rate):null,demandChange:prior30>0?(recent30-prior30)/prior30*100:null};
}
export type SupplierOrder={supplierId:string;status:string;expectedAt:Date;lines:{orderedQty:number;unitCostPaise:number;receipts:{acceptedQty:number;rejectedQty:number;receivedAt:Date}[]}[]};
export function supplierPerformance(orders:SupplierOrder[],suppliers:{id:string;name:string;active:boolean}[],now:Date){
 return suppliers.map(s=>{const pos=orders.filter(o=>o.supplierId===s.id&&["approved","partial","received","closed"].includes(o.status)),lines=pos.flatMap(o=>o.lines),ordered=lines.reduce((n,l)=>n+l.orderedQty,0),accepted=lines.reduce((n,l)=>n+l.receipts.reduce((a,r)=>a+r.acceptedQty,0),0),rejected=lines.reduce((n,l)=>n+l.receipts.reduce((a,r)=>a+r.rejectedQty,0),0),completed=pos.filter(o=>o.status==="received"),onTime=completed.filter(o=>o.lines.every(l=>l.receipts.filter(r=>r.acceptedQty>0).every(r=>r.receivedAt<=o.expectedAt))).length;
 return {...s,orders:pos.length,ordered,accepted,rejected,open:pos.filter(o=>["approved","partial"].includes(o.status)).reduce((n,o)=>n+o.lines.reduce((a,l)=>a+outstanding(l.orderedQty,l.receipts),0),0),overdue:pos.filter(o=>["approved","partial"].includes(o.status)&&o.expectedAt<now).length,completed:completed.length,onTime,onTimePercent:completed.length?onTime/completed.length*100:null,acceptancePercent:accepted+rejected?accepted/(accepted+rejected)*100:null,acceptedCost:lines.reduce((n,l)=>n+l.unitCostPaise*l.receipts.reduce((a,r)=>a+r.acceptedQty,0),0)/100};
 });
}
