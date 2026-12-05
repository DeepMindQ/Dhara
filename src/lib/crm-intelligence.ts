import {paise} from "./money";
import {DAY,excludedOrderStatuses} from "./sales-intelligence";
export const SEGMENTS=["No purchase","New buyer","Repeat buyer","Loyal buyer","At risk","Lapsed"] as const;
export type CrmCustomer={id:string;createdAt:Date;isActive:boolean;isVerified:boolean;marketingOptIn:boolean;marketingConsentAt:Date|null;deleteRequestAt:Date|null};
export type CrmOrder={id:string;userId:string|null;status:string;createdAt:Date;deliveredAt:Date|null;total:number;couponCode:string|null;payments:{status:string;amount:number}[];refunds:{status:string;amount:number}[];items:{productId:string|null;name:string;qty:number;qtyCancelled:number}[]};
export type CrmCase={userId:string|null;status:string;priority:string;createdAt:Date;updatedAt:Date};
export function marketingEligible(c:CrmCustomer){return c.isActive&&c.isVerified&&c.marketingOptIn&&c.marketingConsentAt!==null&&!c.deleteRequestAt;}
export function crmMetrics(c:CrmCustomer,orders:CrmOrder[],cases:CrmCase[],now:Date){
 const confirmed=orders.filter(o=>!excludedOrderStatuses.includes(o.status)&&o.createdAt<=now).sort((a,b)=>+a.createdAt-+b.createdAt),delivered=confirmed.filter(o=>o.deliveredAt&&o.deliveredAt<=now&&["delivered","returned"].includes(o.status));
 const first=confirmed[0]?.createdAt??null,last=confirmed.at(-1)?.createdAt??null,days=last?Math.max(0,Math.floor((+now-+last)/DAY)):null;
 const value=confirmed.reduce((n,o)=>n+paise(o.total),0),collected=orders.reduce((n,o)=>n+o.payments.filter(p=>["success","partially_refunded","refunded"].includes(p.status)).reduce((a,p)=>a+paise(p.amount),0),0),refunds=orders.reduce((n,o)=>n+o.refunds.filter(r=>r.status==="completed").reduce((a,r)=>a+paise(r.amount),0),0),net=collected-refunds;
 const segment=days===null?"No purchase":days>=90?"Lapsed":days>=60?"At risk":delivered.length>=3?"Loyal buyer":confirmed.length>=2?"Repeat buyer":"New buyer";
 const open=cases.filter(t=>["open","in_progress"].includes(t.status)),eligible=marketingEligible(c);
 const gaps=confirmed.slice(1).map((o,i)=>(+o.createdAt-+confirmed[i].createdAt)/DAY).filter(n=>n>0),avgGap=gaps.length?Math.round(gaps.reduce((a,b)=>a+b,0)/gaps.length):null;
 const products=new Map<string,{productId:string|null;name:string;units:number;orders:number}>();
 for(const o of confirmed){const seen=new Set<string>();for(const i of o.items){const qty=Math.max(0,i.qty-i.qtyCancelled);if(!qty)continue;const key=i.productId??"legacy:"+i.name,r=products.get(key)??{productId:i.productId,name:i.name,units:0,orders:0};r.units+=qty;if(!seen.has(key))r.orders++;seen.add(key);products.set(key,r);}}
 return {id:c.id,segment,confirmed:confirmed.length,delivered:delivered.length,first,last,recencyDays:days,orderValuePaise:value,collectedPaise:collected,refundPaise:refunds,netCollectedPaise:net,averageOrderPaise:confirmed.length?Math.round(value/confirmed.length):null,couponOrders:confirmed.filter(o=>o.couponCode).length,averageGapDays:avgGap,openCases:open.length,highPriorityCases:open.filter(t=>t.priority==="high").length,oldestOpenCaseDays:open.length?Math.max(...open.map(t=>Math.max(0,Math.floor((+now-+t.createdAt)/DAY)))):null,marketingEligible:eligible,retentionOpportunity:eligible&&!open.length&&(segment==="At risk"||segment==="Lapsed"||(avgGap!==null&&days!==null&&days>=Math.max(30,avgGap*1.5))),products:[...products.values()].sort((a,b)=>b.units-a.units||a.name.localeCompare(b.name))};
}
export function crmPortfolio(customers:CrmCustomer[],orders:CrmOrder[],cases:CrmCase[],now:Date){
 const byOrder=new Map<string,CrmOrder[]>(),byCase=new Map<string,CrmCase[]>();
 for(const o of orders)if(o.userId){const a=byOrder.get(o.userId)??[];a.push(o);byOrder.set(o.userId,a);}
 for(const t of cases)if(t.userId){const a=byCase.get(t.userId)??[];a.push(t);byCase.set(t.userId,a);}
 const rows=customers.map(c=>crmMetrics(c,byOrder.get(c.id)??[],byCase.get(c.id)??[],now)),buyers=rows.filter(r=>r.confirmed>0),repeat=rows.filter(r=>r.confirmed>1);
 return {rows,summary:{accounts:rows.length,buyers:buyers.length,repeatBuyers:repeat.length,repeatShare:buyers.length?repeat.length/buyers.length*100:null,loyal:rows.filter(r=>r.segment==="Loyal buyer").length,atRisk:rows.filter(r=>r.segment==="At risk"||r.segment==="Lapsed").length,retention:rows.filter(r=>r.retentionOpportunity).length,openCases:rows.reduce((n,r)=>n+r.openCases,0),netCollectedPaise:rows.reduce((n,r)=>n+r.netCollectedPaise,0)},segments:SEGMENTS.map(segment=>({segment,customers:rows.filter(r=>r.segment===segment).length,netCollectedPaise:rows.filter(r=>r.segment===segment).reduce((n,r)=>n+r.netCollectedPaise,0)}))};
}
