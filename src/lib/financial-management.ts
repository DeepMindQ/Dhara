import {DAY,istDate} from "./sales-intelligence";
export type CashEvidence={id:string;kind:string;sourceId:string|null;account:string;reference:string;bookedAt:Date;amountPaise:number;reversedAt:Date|null};
export const cashCredit=(kind:string)=>kind==="settlement"||kind==="other_credit";
export function cashMovement(entries:CashEvidence[],start:Date,end:Date,account=""){
 const active=entries.filter(e=>!e.reversedAt&&(!account||e.account===account)&&e.bookedAt>=start&&e.bookedAt<end);
 const by=new Map<string,{date:string;credit:number;debit:number;net:number}>();for(let d=+start;d<+end;d+=DAY){const date=istDate(new Date(d));by.set(date,{date,credit:0,debit:0,net:0});}
 const categories:Record<string,number>={};let credit=0,debit=0;
 for(const e of active){if(!Number.isSafeInteger(e.amountPaise)||e.amountPaise<=0)throw Error("Invalid cash evidence");const c=cashCredit(e.kind),r=by.get(istDate(e.bookedAt))!;if(c){credit+=e.amountPaise;r.credit+=e.amountPaise;}else{debit+=e.amountPaise;r.debit+=e.amountPaise;}r.net=r.credit-r.debit;categories[e.kind]=(categories[e.kind]??0)+e.amountPaise;}
 let cumulative=0;return {credit,debit,net:credit-debit,categories,trend:[...by.values()].map(r=>({...r,cumulative:cumulative+=r.net})),count:active.length};
}
export function procurementExposure(ordered:number,received:number,paid:number,open:boolean){
 const unreceived=open?Math.max(0,ordered-received):0,receivedUnpaid=Math.max(0,received-paid),advance=Math.max(0,paid-received);
 return {ordered,received,paid,unreceived,receivedUnpaid,advance,remainingCommitment:Math.max(0,received+unreceived-paid),excessAdvance:Math.max(0,paid-received-unreceived)};
}

/** Compare recorded bank settlement evidence, including over-recording. Zero difference is not proof of a bank deposit. */
export function settlementEvidence(input:{reconciled:boolean;bankPaise:number|null;settlementDate:Date|null;reference:string|null;journalPaise:number;journalCount:number}){
 const {reconciled,bankPaise,settlementDate,reference,journalPaise,journalCount}=input;
 const differencePaise=bankPaise===null?null:bankPaise-journalPaise;
 const status=!reconciled?"unreconciled":bankPaise===null||!settlementDate||!reference?.trim()?"missing_evidence":journalCount!==1||differencePaise!==0?"unmatched":"matched";
 return {status,differencePaise,journalCount};
}
export function settlementExceptionTotals(rows:{status:string;differencePaise:number|null}[]){
 const unmatched=rows.filter(r=>r.status==="unmatched");return {shortfallPaise:unmatched.reduce((n,r)=>n+Math.max(0,r.differencePaise??0),0),excessPaise:unmatched.reduce((n,r)=>n+Math.max(0,-(r.differencePaise??0)),0),unmatchedCount:rows.filter(r=>r.status!=="matched").length,matchedCount:rows.filter(r=>r.status==="matched").length};
}
