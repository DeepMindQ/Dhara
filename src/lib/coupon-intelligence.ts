import {paise} from "./money";
import {DAY,istDate} from "./sales-intelligence";
export type CouponOrder={orderNo:string;couponCode:string|null;createdAt:Date;status:string;source:string;userId:string|null;total:number;discount:number;financialSnapshot:string|null};
export type CouponRegister={code:string;active:boolean;usedCount:number;maxUses:number|null;minDeliveredOrders:number;eligibleCustomerIds:string[]};
export function couponSavings(o:Pick<CouponOrder,"discount"|"financialSnapshot">):number|null{
 try{const d=paise(o.discount);if(!o.financialSnapshot)return d;const snap=JSON.parse(o.financialSnapshot);if(snap.promotions?.length){return Number.isSafeInteger(snap.couponPaise)&&snap.couponPaise>=0&&snap.couponPaise<=d?snap.couponPaise:null;}return d;}catch{return null;}
}
const pending=(s:string)=>["payment_pending","payment_failed"].includes(s);
export function couponIntelligence(orders:CouponOrder[],coupons:CouponRegister[],allTime:Record<string,number>,start:Date,end:Date){
 type Metric={code:string;orders:number;confirmed:number;pending:number;cancelled:number;customers:number;couponPaise:number;unknown:number;valuePaise:number;usedCount:number|null;maxUses:number|null;currentOrders:number;variance:number|null;active:boolean|null};
 const by=new Map<string,Metric>(),buyers=new Map<string,Set<string>>(),unique=new Set<string>();
 const get=(code:string)=>{let m=by.get(code);if(!m){const c=coupons.find(c=>c.code===code),current=allTime[code]??0;m={code,orders:0,confirmed:0,pending:0,cancelled:0,customers:0,couponPaise:0,unknown:0,valuePaise:0,usedCount:c?.usedCount??null,maxUses:c?.maxUses??null,currentOrders:current,variance:c?c.usedCount-current:null,active:c?.active??null};by.set(code,m);}return m;};
 coupons.forEach(c=>get(c.code));const trend=new Map<string,{date:string;confirmed:number;couponPaise:number}>();for(let t=+start;t<+end;t+=DAY){const date=istDate(new Date(t));trend.set(date,{date,confirmed:0,couponPaise:0});}
 const records=orders.filter(o=>o.couponCode).map(o=>{const code=o.couponCode!,m=get(code),saving=couponSavings(o);m.orders++;
 if(o.status==="cancelled")m.cancelled++;else if(pending(o.status))m.pending++;else{m.confirmed++;m.valuePaise+=paise(o.total);if(saving===null)m.unknown++;else m.couponPaise+=saving;if(o.userId){const set=buyers.get(code)??new Set<string>();set.add(o.userId);buyers.set(code,set);unique.add(o.userId);}const day=trend.get(istDate(o.createdAt));if(day){day.confirmed++;day.couponPaise+=saving??0;}}
 return {orderNo:o.orderNo,date:istDate(o.createdAt),code,status:o.status,channel:o.source,orderValue:o.total,couponSaving:saving===null?null:saving/100};});
 const rows=[...by.values()].map(m=>({...m,customers:buyers.get(m.code)?.size??0,couponSaving:m.couponPaise/100,value:m.valuePaise/100,remaining:m.maxUses===null||m.usedCount===null?null:Math.max(0,m.maxUses-m.usedCount)})).sort((a,b)=>b.confirmed-a.confirmed||a.code.localeCompare(b.code));
 return {rows,records,trend:[...trend.values()].map(t=>({date:t.date,confirmed:t.confirmed,couponSaving:t.couponPaise/100})),kpis:{confirmed:rows.reduce((n,r)=>n+r.confirmed,0),pending:rows.reduce((n,r)=>n+r.pending,0),cancelled:rows.reduce((n,r)=>n+r.cancelled,0),couponSaving:rows.reduce((n,r)=>n+r.couponPaise,0)/100,value:rows.reduce((n,r)=>n+r.valuePaise,0)/100,uniqueCustomers:unique.size,unknown:rows.reduce((n,r)=>n+r.unknown,0),counterMismatches:rows.filter(r=>r.variance!==null&&r.variance!==0).length}};
}
