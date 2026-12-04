import {sumPaise} from "@/lib/money";
export function customerMetrics(orders:{status:string;total:number;createdAt:Date;payments?:{status:string;amount:number}[];refunds?:{status:string;amount:number}[]}[],now=new Date()){
 const confirmed=orders.filter(o=>!["cancelled","payment_pending","payment_failed"].includes(o.status));
 const last=confirmed.reduce<Date|null>((d,o)=>!d||o.createdAt>d?o.createdAt:d,null);
 const captured=sumPaise(orders.flatMap(o=>(o.payments??[]).filter(p=>["success","partially_refunded","refunded"].includes(p.status)).map(p=>p.amount)));
 const refunded=sumPaise(orders.flatMap(o=>(o.refunds??[]).filter(r=>r.status==="completed").map(r=>r.amount)));
 return {orders:confirmed.length,orderValue:sumPaise(confirmed.map(o=>o.total))/100,captured:captured/100,refunded:refunded/100,netCollected:(captured-refunded)/100,lastOrder:last,segment:!last?"No confirmed order":+now-+last>90*86400000?"Inactive 90+ days":confirmed.length>1?"Repeat customer":"First-time customer"};
}
