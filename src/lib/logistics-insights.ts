import {DAY,istDate,type salesRange} from "./sales-intelligence";
export const packingStatuses=["placed","confirmed","processing","ready"];
export const transitStatuses=["shipped","out_for_delivery","delivery_failed"];
export const exceptionStatuses=["delivery_failed","returned_to_origin","partially_delivered"];
export const operationalStatuses=[...new Set([...packingStatuses,...transitStatuses,...exceptionStatuses])];
export type LogisticsOrder={orderNo:string;source:string;city:string;status:string;courier:string|null;trackingNumber:string|null;createdAt:Date;expectedDelivery:Date|null;dispatchedAt:Date|null;deliveredAt:Date|null};
export function logisticsInsights(cohort:readonly LogisticsOrder[],open:readonly LogisticsOrder[],range:ReturnType<typeof salesRange>,now:Date){
 const inside=(d:Date|null)=>d!==null&&d>=range.start&&d<range.end;
 const dispatched=cohort.filter(o=>inside(o.dispatchedAt)),delivered=cohort.filter(o=>inside(o.deliveredAt));
 const measurable=delivered.filter(o=>o.expectedDelivery!==null),onTime=measurable.filter(o=>o.deliveredAt!<=o.expectedDelivery!);
 const dispatchDurations=dispatched.filter(o=>o.dispatchedAt!>=o.createdAt).map(o=>(+o.dispatchedAt!-+o.createdAt)/3600000);
 const transitDurations=delivered.filter(o=>o.dispatchedAt&&o.deliveredAt!>=o.dispatchedAt).map(o=>(+o.deliveredAt!-+o.dispatchedAt!)/3600000);
 const average=(v:number[])=>v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:null;
 const trend=new Map<string,{date:string;orders:number;dispatch:number;delivery:number;late:number}>();
 for(let t=+range.start;t<+range.end;t+=DAY){const date=istDate(new Date(t));trend.set(date,{date,orders:0,dispatch:0,delivery:0,late:0});}
 for(const o of cohort){if(inside(o.createdAt)){const d=trend.get(istDate(o.createdAt));if(d)d.orders++;}if(inside(o.dispatchedAt)){const d=trend.get(istDate(o.dispatchedAt!));if(d)d.dispatch++;}if(inside(o.deliveredAt)){const d=trend.get(istDate(o.deliveredAt!));if(d){d.delivery++;if(o.expectedDelivery&&o.deliveredAt!>o.expectedDelivery)d.late++;}}}
 const courier=new Map<string,{name:string;delivered:number;measured:number;onTime:number;dispatch:number}>();
 for(const o of cohort){const name=o.courier?.trim()||"Not recorded",r=courier.get(name)??{name,delivered:0,measured:0,onTime:0,dispatch:0};if(inside(o.dispatchedAt))r.dispatch++;if(inside(o.deliveredAt)){r.delivered++;if(o.expectedDelivery){r.measured++;if(o.deliveredAt!<=o.expectedDelivery)r.onTime++;}}if(r.dispatch||r.delivered)courier.set(name,r);}
 const rows=open.map(o=>{const flags:string[]=[];if(packingStatuses.includes(o.status)&&+now-+o.createdAt>2*DAY)flags.push("stale_packing");if(transitStatuses.includes(o.status)&&o.expectedDelivery&&o.expectedDelivery<now)flags.push("overdue");if(transitStatuses.includes(o.status)&&(!o.trackingNumber?.trim()||!o.courier?.trim()))flags.push("missing_tracking");if(exceptionStatuses.includes(o.status))flags.push("exceptions");if(transitStatuses.includes(o.status)&&!o.dispatchedAt)flags.push("missing_dispatch");return {...o,flags,ageHours:Math.max(0,Math.floor((+now-+o.createdAt)/3600000))};}).sort((a,b)=>b.ageHours-a.ageHours);
 const queues=["stale_packing","overdue","missing_tracking","exceptions","missing_dispatch"].map(key=>({key,count:rows.filter(r=>r.flags.includes(key)).length}));
 const pipeline=operationalStatuses.map(status=>({status,count:open.filter(o=>o.status===status).length}));
 return {summary:{orders:cohort.filter(o=>inside(o.createdAt)).length,dispatched:dispatched.length,delivered:delivered.length,measured:measurable.length,onTime:onTime.length,onTimeRate:measurable.length?onTime.length/measurable.length*100:null,dispatchHours:average(dispatchDurations),transitHours:average(transitDurations),open:open.length},trend:[...trend.values()],couriers:[...courier.values()].sort((a,b)=>b.delivered-a.delivered).map(r=>({...r,onTimeRate:r.measured?r.onTime/r.measured*100:null})),queues,pipeline,records:rows,asOf:now.toISOString()};
}
export type LogisticsInsights=ReturnType<typeof logisticsInsights>;
