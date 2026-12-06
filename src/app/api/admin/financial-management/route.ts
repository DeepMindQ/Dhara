import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {salesRange,istDate,DAY} from "@/lib/sales-intelligence";
import {cashMovement,cashCredit,settlementEvidence,settlementExceptionTotals} from "@/lib/financial-management";
import {managementContribution} from "@/lib/server/management-contribution";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
import {paise} from "@/lib/money";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("payments","manage"),q=new URL(req.url).searchParams,now=new Date(),from=q.get("from")??istDate(new Date(+now-29*DAY)),to=q.get("to")??istDate(now),account=q.get("account")??"",format=q.get("format")??"json";
 if(!["json","cash","expenses","contribution","reconciliation"].includes(format)||account.length>60)return json({error:"Invalid report filter"},400);
 let range;try{range=salesRange(from,to);if(range.days>93||to>istDate(now))throw Error("Select at most 93 days through today");}catch(e){return json({error:(e as Error).message},400);}
 const result=await db.$transaction(async tx=>{
 const [entries,expenses,payments,profit]=await Promise.all([
 tx.cashJournalEntry.findMany({orderBy:[{bookedAt:"desc"},{id:"desc"}],take:10001}),
 tx.businessExpense.findMany({where:{reversedAt:null},orderBy:{incurredAt:"desc"},take:10001}),
 tx.payment.findMany({where:{status:{in:["success","partially_refunded","refunded"]}},select:{id:true,amount:true,bankNetPaise:true,reconciled:true,settlementDate:true,settlementRef:true,collectedAt:true,order:{select:{orderNo:true}},feePaise:true},take:20001}),
 managementContribution(tx,range.start,range.end)
 ]);
 if(entries.length>10000||expenses.length>10000||payments.length>20000)throw json({error:"Management report exceeds bounded evidence volume"},422);
 const paid=new Map<string,number>(),entryCounts=new Map<string,number>();for(const e of entries)if(!e.reversedAt&&e.sourceId){const k=e.kind+":"+e.sourceId;paid.set(k,(paid.get(k)??0)+e.amountPaise);entryCounts.set(k,(entryCounts.get(k)??0)+1);}
 const cash=cashMovement(entries,range.start,range.end,account),journal=entries.filter(e=>e.bookedAt>=range.start&&e.bookedAt<range.end&&(!account||e.account===account)).map(e=>({id:e.id,account:e.account,reference:e.reference,date:istDate(e.bookedAt),kind:e.kind,sourceId:e.sourceId,creditPaise:cashCredit(e.kind)?e.amountPaise:0,debitPaise:cashCredit(e.kind)?0:e.amountPaise,status:e.reversedAt?"reversed":"recorded",note:e.note}));
 const expenseRows=expenses.map(e=>{const settled=paid.get("expense:"+e.id)??0;return {id:e.id,reference:e.reference,category:e.category,date:istDate(e.incurredAt),incurred:e.amountPaise,paid:settled,outstanding:Math.max(0,e.amountPaise-settled),inPeriod:e.incurredAt>=range.start&&e.incurredAt<range.end};});
 const reconciliation=payments.map(p=>({orderNo:p.order.orderNo,reference:p.settlementRef,collectionPaise:paise(p.amount),feePaise:p.feePaise,bankPaise:p.bankNetPaise,journalPaise:paid.get("settlement:"+p.id)??0,settlementDate:p.settlementDate?istDate(p.settlementDate):null,...settlementEvidence({reconciled:p.reconciled,bankPaise:p.bankNetPaise,settlementDate:p.settlementDate,reference:p.settlementRef,journalPaise:paid.get("settlement:"+p.id)??0,journalCount:entryCounts.get("settlement:"+p.id)??0})}));
 const exceptions=settlementExceptionTotals(reconciliation);
 const summary={incurred:expenseRows.filter(e=>e.inPeriod).reduce((n,e)=>n+e.incurred,0),expenseOutstanding:expenseRows.reduce((n,e)=>n+e.outstanding,0),unmatchedBank:exceptions.shortfallPaise,excessJournal:exceptions.excessPaise,unmatchedCount:exceptions.unmatchedCount,matchedCount:exceptions.matchedCount};
 return {cash,journal,expenses:expenseRows,reconciliation,summary,contribution:profit.summary,contributionRows:profit.rows.map(r=>({orderNo:r.orderNo,grossPaise:r.grossPaise,refundPaise:r.refundPaise,knownCost:r.knownCost,taxPaise:r.taxPaise,beforeTax:r.beforeTax,afterOutputTax:r.afterOutputTax,missing:r.missing.join(", "),collectionRecorded:r.collectionRecorded?"yes":"no",pendingRefund:r.pendingRefund?"yes":"no"})),accounts:[...new Set(entries.map(e=>e.account))].sort(),scope:{from,to,account,asOf:now.toISOString()}};
 },{isolationLevel:"RepeatableRead",timeout:30000,maxWait:10000});
 if(format!=="json"){const rows=format==="cash"?result.journal:format==="expenses"?result.expenses.map(({inPeriod,...e})=>({...e,inPeriod:inPeriod?"yes":"no"})):format==="reconciliation"?result.reconciliation:result.contributionRows;
 const columns=format==="cash"?["date","account","reference","kind","sourceId","creditPaise","debitPaise","status","note"]:format==="expenses"?["date","reference","category","incurred","paid","outstanding","inPeriod"]:format==="reconciliation"?["orderNo","reference","settlementDate","collectionPaise","feePaise","bankPaise","journalPaise","differencePaise","journalCount","status"]:["orderNo","grossPaise","refundPaise","knownCost","taxPaise","beforeTax","afterOutputTax","missing","collectionRecorded","pendingRefund"];
 const wb=reportWorkbook(columns,rows,[["From IST",from],["To IST",to],["Bank account",account||"All"],["As of",result.scope.asOf],["Currency","All monetary cells are integer INR paise; divide by 100 for rupees."],["Cash basis","Recorded bank statement entries only, not bank balance. Reversed entries excluded from movement."],["Exposure","Current all-time expense/reconciliation evidence, independent of bank filter."],["Contribution","Delivered cohort, current refund and expense evidence; unknown cost/tax or collection makes aggregate unavailable. Not statutory P&L."],...Object.entries(result.summary)]);await audit(actor,"finance.management_export","report",format,{after:result.scope});return new Response(new Uint8Array(wb),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="management-'+format+'.xlsx"',"Cache-Control":"no-store"}});}
 return json({...result,journal:result.journal.slice(0,300),journalCount:result.journal.length,expenses:result.expenses.slice(0,300),expenseCount:result.expenses.length,reconciliation:result.reconciliation.filter(r=>r.status!=="matched").slice(0,300),reconciliationCount:result.summary.unmatchedCount,contributionRows:result.contributionRows.slice(0,300),contributionCount:result.contributionRows.length});
 });}
