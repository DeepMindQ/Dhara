import {paise} from "./money";
export const IST_OFFSET=19800000;
export const DAY=86400000;
export const excludedOrderStatuses=["cancelled","payment_pending","payment_failed"];
export const istDate=(d:Date)=>new Date(+d+IST_OFFSET).toISOString().slice(0,10);
const validDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+new Date(s))&&new Date(s).toISOString().slice(0,10)===s;
export function salesRange(from:string,to:string){if(!validDay(from)||!validDay(to)||from>to)throw Error("Invalid reporting dates");const start=new Date(from+"T00:00:00+05:30"),end=new Date(+new Date(to+"T00:00:00+05:30")+DAY);const days=(+end-+start)/DAY;if(days>366)throw Error("Choose a period of at most 366 days");return {start,end,days,previousStart:new Date(+start-days*DAY)};}
export type SalesOrder={orderNo:string;createdAt:Date;source:string;city:string;paymentMethod:string;status:string;userId:string|null;total:number;discount:number;items:{productId:string|null;name:string;qty:number;qtyCancelled:number;unitPrice:number}[]};
type Cash={date:Date;amount:number};
export function salesIntelligence(orders:SalesOrder[],previous:SalesOrder[],collections:Cash[],refunds:Cash[],priorBuyers:Set<string>,range:ReturnType<typeof salesRange>,grain:"day"|"month"){
 const confirmed=orders.filter(o=>!excludedOrderStatuses.includes(o.status)),prev=previous.filter(o=>!excludedOrderStatuses.includes(o.status));
 const value=confirmed.reduce((n,o)=>n+paise(o.total),0),prior=prev.reduce((n,o)=>n+paise(o.total),0);
 const collected=collections.reduce((n,p)=>n+paise(p.amount),0),refunded=refunds.reduce((n,p)=>n+paise(p.amount),0);
 const buyers=new Set(confirmed.flatMap(o=>o.userId?[o.userId]:[])),returning=[...buyers].filter(id=>priorBuyers.has(id)).length;
 type Rank={key:string;name:string;orders:number;value:number;units:number};
 const maps={channel:new Map<string,Rank>(),city:new Map<string,Rank>(),product:new Map<string,Rank>(),payment:new Map<string,Rank>(),status:new Map<string,Rank>()};
 const add=(map:Map<string,Rank>,key:string,name:string,amount:number,units=0,orders=1)=>{const r=map.get(key)??{key,name,orders:0,value:0,units:0};r.orders+=orders;r.value+=amount;r.units+=units;map.set(key,r);};
 const bucket=(d:Date)=>istDate(d).slice(0,grain==="month"?7:10);
 const trend=new Map<string,{period:string;orders:number;value:number;collections:number;refunds:number}>();
 for(let t=+range.start;t<+range.end;t+=DAY){const period=bucket(new Date(t));if(!trend.has(period))trend.set(period,{period,orders:0,value:0,collections:0,refunds:0});}
 for(const o of orders)add(maps.status,o.status,o.status,0);
 for(const o of confirmed){const v=paise(o.total),t=trend.get(bucket(o.createdAt));if(t){t.orders++;t.value+=v;}add(maps.channel,o.source,o.source,v);add(maps.city,o.city.trim()||"Unspecified",o.city.trim()||"Unspecified",v);add(maps.payment,o.paymentMethod,o.paymentMethod,v);const seen=new Set<string>();for(const i of o.items){const qty=Math.max(0,i.qty-i.qtyCancelled);if(!qty)continue;const key=i.productId??"legacy:"+i.name;add(maps.product,key,i.name,paise(i.unitPrice)*qty,qty,seen.has(key)?0:1);seen.add(key);}}
 for(const p of collections){const t=trend.get(bucket(p.date));if(t)t.collections+=paise(p.amount);}
 for(const p of refunds){const t=trend.get(bucket(p.date));if(t)t.refunds+=paise(p.amount);}
 const rank=(m:Map<string,Rank>)=>[...m.values()].sort((a,b)=>b.value-a.value||b.orders-a.orders||a.name.localeCompare(b.name)).map(v=>({...v,value:v.value/100}));
 return {kpis:{orders:confirmed.length,attempts:orders.length,value:value/100,previousValue:prior/100,previousOrders:prev.length,change:prior?((value-prior)/prior)*100:null,average:confirmed.length?Math.round(value/confirmed.length)/100:null,collections:collected/100,refunds:refunded/100,netCollections:(collected-refunded)/100,discounts:confirmed.reduce((n,o)=>n+paise(o.discount),0)/100,buyers:buyers.size,newBuyers:buyers.size-returning,returningBuyers:returning,repeatShare:buyers.size?returning/buyers.size*100:null,unlinkedOrders:confirmed.filter(o=>!o.userId).length},trend:[...trend.values()].map(t=>({...t,value:t.value/100,collections:t.collections/100,refunds:t.refunds/100})),channels:rank(maps.channel),cities:rank(maps.city),products:rank(maps.product),payments:rank(maps.payment),statuses:rank(maps.status),records:orders.map(o=>({orderNo:o.orderNo,date:istDate(o.createdAt),source:o.source,city:o.city,payment:o.paymentMethod,status:o.status,value:o.total}))};
}
export type SalesIntelligence=ReturnType<typeof salesIntelligence>;
