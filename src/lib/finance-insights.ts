import {paise} from "./money";
import {DAY,istDate,type salesRange} from "./sales-intelligence";
export type FinanceEvent={date:Date;amountPaise:number;kind:"collection"|"refund"|"bank"|"expense"};
export type FinanceException={orderNo:string;kind:"manual_due"|"unreconciled"|"refund_pending"|"missing_collection_date"|"missing_fee"|"missing_refund_date";amountPaise:number;since:Date|null};
export function financeInsights(events:FinanceEvent[],exceptions:FinanceException[],range:ReturnType<typeof salesRange>,now:Date){
 const buckets=new Map<string,{date:string;collection:number;refund:number;bank:number;expense:number}>();
 for(let t=+range.start;t<+range.end;t+=DAY){const date=istDate(new Date(t));buckets.set(date,{date,collection:0,refund:0,bank:0,expense:0});}
 for(const e of events){if(e.date<range.start||e.date>=range.end)continue;if(!Number.isSafeInteger(e.amountPaise)||e.amountPaise<0)throw Error("Invalid finance evidence");const b=buckets.get(istDate(e.date));if(b)b[e.kind]+=e.amountPaise;}
 const totals={collection:0,refund:0,bank:0,expense:0};for(const b of buckets.values()){totals.collection+=b.collection;totals.refund+=b.refund;totals.bank+=b.bank;totals.expense+=b.expense;}
 const ageing=["0–6 days","7–14 days","15–30 days","31+ days","Unknown date"];
 const kinds=["manual_due","unreconciled","refund_pending","missing_collection_date","missing_fee","missing_refund_date"] as const;
 const queues=kinds.map(kind=>{const rows=exceptions.filter(e=>e.kind===kind);const bands=Object.fromEntries(ageing.map(a=>[a,0]));for(const r of rows){const days=r.since?Math.max(0,Math.floor((+now-+r.since)/DAY)):null;bands[days===null?"Unknown date":days<7?"0–6 days":days<=14?"7–14 days":days<=30?"15–30 days":"31+ days"]+=r.amountPaise;}return {kind,count:rows.length,amountPaise:rows.reduce((n,r)=>n+r.amountPaise,0),bands};});
 return {totals:{...totals,netCollections:totals.collection-totals.refund},trend:[...buckets.values()].map(b=>({date:b.date,collection:b.collection/100,refund:b.refund/100,bank:b.bank/100,expense:b.expense/100})),queues,ageing,exceptions:exceptions.map(e=>({...e,since:e.since?.toISOString()??null})),asOf:now.toISOString()};
}
export const financePaise=paise;
export type FinanceInsights=ReturnType<typeof financeInsights>;
