import {DAY,IST_OFFSET,istDate} from "./sales-intelligence";
export type Cadence="daily"|"weekly"|"monthly";
export function closedReportPeriod(now:Date,cadence:Cadence){
 const local=new Date(+now+IST_OFFSET);if(local.getUTCHours()<6)return null;
 const today=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()));let start:Date,end:Date;
 if(cadence==="daily"){end=new Date(+today-DAY);start=end;}
 else if(cadence==="weekly"){const monday=new Date(+today-((today.getUTCDay()+6)%7)*DAY);end=new Date(+monday-DAY);start=new Date(+end-6*DAY);}
 else{const first=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),1));end=new Date(+first-DAY);start=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),1));}
 return {from:start.toISOString().slice(0,10),to:end.toISOString().slice(0,10)};
}
export function comparison(current:number|null,previous:number|null){return {current,previous,change:current===null||previous===null||previous===0?null:(current-previous)/Math.abs(previous)*100};}
export function dailyRows(start:Date,end:Date){return Array.from({length:(+end-+start)/DAY},(_,i)=>({day:istDate(new Date(+start+i*DAY)),orders:0,orderValuePaise:0,delivered:0,collectionsPaise:0,refundsPaise:0,bankCreditsPaise:0,bankDebitsPaise:0,expensePaise:0}));}
