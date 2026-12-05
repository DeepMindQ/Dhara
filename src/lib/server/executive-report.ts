import type {Prisma} from "@prisma/client";
import {db} from "@/lib/db";
import {json} from "./auth";
import {salesRange,istDate,DAY,excludedOrderStatuses} from "@/lib/sales-intelligence";
import {comparison,dailyRows} from "@/lib/executive-report";
import {paise} from "@/lib/money";
import {cashCredit,procurementExposure} from "@/lib/financial-management";
import {managementContribution} from "./management-contribution";
import {purchaseInclude} from "./procurement";
import {env} from "@/lib/env";
import {getSettings} from "./settings";
const paidStates=["success","partially_refunded","refunded"];
export async function executiveReport(tx:Prisma.TransactionClient,from:string,to:string,now:Date){
 const range=salesRange(from,to);if(range.days>31||to>istDate(now))throw json({error:"Select up to 31 calendar days through today"},400);
 const settings=await getSettings(tx),dates={gte:range.previousStart,lt:range.end};
 const [orders,deliveries,collections,refunds,cash,expenses,customers,tickets,followups,batches,procurement,paid,contribution,previousContribution,measuredVisits,convertedVisits]=await Promise.all([
 tx.order.findMany({where:{createdAt:dates,status:{notIn:excludedOrderStatuses}},select:{id:true,createdAt:true,source:true,total:true,userId:true},take:20001}),
 tx.order.findMany({where:{deliveredAt:dates,status:{in:["delivered","returned"]}},select:{deliveredAt:true},take:20001}),
 tx.payment.findMany({where:{collectedAt:dates,status:{in:paidStates}},select:{amount:true,collectedAt:true},take:20001}),
 tx.refund.findMany({where:{processedAt:dates,status:"completed"},select:{amount:true,processedAt:true},take:20001}),
 tx.cashJournalEntry.findMany({where:{bookedAt:dates,reversedAt:null},select:{bookedAt:true,kind:true,amountPaise:true},take:20001}),
 tx.businessExpense.findMany({where:{incurredAt:dates,reversedAt:null},select:{incurredAt:true,amountPaise:true},take:20001}),
 tx.user.count({where:{role:"CUSTOMER",isActive:true}}),
 tx.supportTicket.groupBy({by:["status","priority"],where:{status:{in:["open","in_progress"]}},_count:{_all:true}}),
 tx.customerFollowUp.findMany({where:{status:"open"},select:{dueAt:true},take:10001}),
 tx.productBatch.findMany({where:{qty:{gt:0}},select:{qty:true,status:true,bestBefore:true,product:{select:{isActive:true}}},take:20001}),
 tx.purchaseOrder.findMany({where:{approvedAt:{not:null}},include:purchaseInclude,take:501}),
 tx.cashJournalEntry.groupBy({by:["sourceId"],where:{kind:"supplier",reversedAt:null},_sum:{amountPaise:true}}),
 managementContribution(tx,range.start,range.end),managementContribution(tx,range.previousStart,range.start),tx.commerceVisit.count({where:{startedAt:{gte:range.start,lt:range.end}}}),tx.$queryRaw<{count:bigint}[]>`SELECT COUNT(DISTINCT v."id") AS count FROM "CommerceVisit" v JOIN "CommerceVisitOrder" l ON l."visitId"=v."id" JOIN "Order" o ON o."id"=l."orderId" WHERE v."startedAt">=${range.start} AND v."startedAt"<${range.end} AND o."status" NOT IN ('cancelled','payment_pending','payment_failed')`
 ]);
 if([orders,deliveries,collections,refunds,cash,expenses,batches].some(x=>x.length>20000)||followups.length>10000||procurement.length>500)throw json({error:"Executive report exceeds bounded volume; narrow period"},422);
 const rows=dailyRows(range.previousStart,range.end),byDay=new Map(rows.map(r=>[r.day,r]));
 for(const o of orders){const r=byDay.get(istDate(o.createdAt))!;r.orders++;r.orderValuePaise+=paise(o.total);}
 for(const o of deliveries)if(o.deliveredAt)byDay.get(istDate(o.deliveredAt))!.delivered++;
 for(const p of collections)if(p.collectedAt)byDay.get(istDate(p.collectedAt))!.collectionsPaise+=paise(p.amount);
 for(const r of refunds)if(r.processedAt)byDay.get(istDate(r.processedAt))!.refundsPaise+=paise(r.amount);
 for(const c of cash){const r=byDay.get(istDate(c.bookedAt))!;if(cashCredit(c.kind))r.bankCreditsPaise+=c.amountPaise;else r.bankDebitsPaise+=c.amountPaise;}
 for(const e of expenses)byDay.get(istDate(e.incurredAt))!.expensePaise+=e.amountPaise;
 const current=rows.slice(range.days),previous=rows.slice(0,range.days),sum=(rs:typeof rows,k:Exclude<keyof typeof rows[number],"day">)=>rs.reduce((n,r)=>n+r[k],0);
 const measures=(rs:typeof rows)=>({orders:sum(rs,"orders"),orderValuePaise:sum(rs,"orderValuePaise"),delivered:sum(rs,"delivered"),collectionsPaise:sum(rs,"collectionsPaise"),refundsPaise:sum(rs,"refundsPaise"),netCollectionsPaise:sum(rs,"collectionsPaise")-sum(rs,"refundsPaise"),bankCreditsPaise:sum(rs,"bankCreditsPaise"),bankDebitsPaise:sum(rs,"bankDebitsPaise"),netBankMovementPaise:sum(rs,"bankCreditsPaise")-sum(rs,"bankDebitsPaise"),expensePaise:sum(rs,"expensePaise")});
 const a=measures(current),b=measures(previous),kpis={...Object.fromEntries(Object.keys(a).map(k=>[k,comparison(a[k as keyof typeof a],b[k as keyof typeof b])])),contributionPaise:comparison(contribution.summary.contributionPaise,previousContribution.summary.contributionPaise)};
 const scopeOrders=orders.filter(o=>o.createdAt>=range.start),sourceRows=[...new Set(scopeOrders.map(o=>o.source))].sort().map(source=>{const os=scopeOrders.filter(o=>o.source===source);return {source,orders:os.length,valuePaise:os.reduce((n,o)=>n+paise(o.total),0)};});
 const paidMap=new Map(paid.map(x=>[x.sourceId,x._sum.amountPaise??0])),exposure=procurement.map(o=>{const ordered=o.lines.reduce((n,l)=>n+l.orderedQty*l.unitCostPaise,0),received=o.lines.reduce((n,l)=>n+l.unitCostPaise*l.receipts.reduce((a,r)=>a+r.acceptedQty,0),0);return procurementExposure(ordered,received,paidMap.get(o.id)??0,["approved","partial"].includes(o.status));});
 const cutoff=new Date(+now+settings.minShelfLifeDays*DAY),available=batches.filter(b=>b.product.isActive&&b.status==="active"&&(b.bestBefore?b.bestBefore>cutoff:!env.isProduction)).reduce((n,b)=>n+b.qty,0);
 const snapshot={measuredVisits,convertingVisits:Number(convertedVisits[0]?.count??0),activeCustomers:customers,linkedBuyers:new Set(scopeOrders.flatMap(o=>o.userId?[o.userId]:[])).size,openSupport:tickets.reduce((n,t)=>n+t._count._all,0),highPrioritySupport:tickets.filter(t=>t.priority==="high").reduce((n,t)=>n+t._count._all,0),openFollowups:followups.length,overdueFollowups:followups.filter(t=>t.dueAt<now).length,sellableBatchUnits:available,expiring30Units:batches.filter(b=>b.status==="active"&&b.bestBefore&&b.bestBefore>now&&+b.bestBefore<=+now+30*DAY).reduce((n,b)=>n+b.qty,0),openPurchaseOrders:procurement.filter(o=>["approved","partial"].includes(o.status)).length,remainingCommitmentPaise:exposure.reduce((n,e)=>n+e.remainingCommitment,0),receivedUnpaidPaise:exposure.reduce((n,e)=>n+e.receivedUnpaid,0),excessAdvancePaise:exposure.reduce((n,e)=>n+e.excessAdvance,0),contributionComplete:contribution.summary.complete,contributionDelivered:contribution.summary.delivered};
 return {scope:{from,to,previousFrom:istDate(range.previousStart),previousTo:istDate(new Date(+range.start-DAY)),asOf:now.toISOString()},kpis,current,previous,sourceRows,snapshot};
}
export type ExecutiveReport=Awaited<ReturnType<typeof executiveReport>>;
export async function liveExecutiveReport(from:string,to:string,now=new Date()){return db.$transaction(tx=>executiveReport(tx,from,to,now),{isolationLevel:"RepeatableRead",timeout:60000,maxWait:10000});}
