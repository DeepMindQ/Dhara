import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {salesRange,istDate,DAY,excludedOrderStatuses} from "@/lib/sales-intelligence";
import {comparativeMerchandise,retentionCohorts} from "@/lib/sales-advanced";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
import type {Prisma} from "@prisma/client";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("reports","manage"),q=new URL(req.url).searchParams,now=new Date(),from=q.get("from")??istDate(new Date(+now-29*DAY)),to=q.get("to")??istDate(now),source=q.get("source")??"",city=q.get("city")??"",product=q.get("product")??"",format=q.get("format")??"json";
 if(!["json","xlsx","cohort-xlsx"].includes(format)||[source,city,product].some(s=>s.length>150))return json({error:"Invalid filter"},400);
 let range;try{range=salesRange(from,to);if(range.days>93||to>istDate(now))throw Error("Select a historical or current period of at most 93 days");}catch(e){return json({error:(e as Error).message},400);}
 const through=new Date(Math.min(+range.end-1,+now)),monthEnd=istDate(through).slice(0,7),m=new Date(monthEnd+"-01T00:00:00Z");m.setUTCMonth(m.getUTCMonth()-11);const cohortStart=new Date(m.toISOString().slice(0,10)+"T00:00:00+05:30");
 const where:Prisma.OrderWhereInput={...(source?{source}:{}),...(city?{city}:{}),...(product?{items:{some:{productId:product}}}:{})};
 const selection={orderNo:true,createdAt:true,source:true,city:true,status:true,subtotal:true,discount:true,financialSnapshot:true,items:{select:{id:true,productId:true,name:true,packLabel:true,qty:true,qtyCancelled:true,lineTotal:true,product:{select:{category:true,name:true}}}},refunds:{where:{status:"completed",processedAt:{lte:now}},select:{amount:true,returnReq:{select:{type:true,status:true,allocationSnapshot:true}}}}} as const;
 const result=await db.$transaction(async tx=>{
 const [current,previous,activity,products]=await Promise.all([
 tx.order.findMany({where:{...where,createdAt:{gte:range.start,lt:range.end}},select:selection,take:10001}),
 tx.order.findMany({where:{...where,createdAt:{gte:range.previousStart,lt:range.start}},select:selection,take:10001}),
 tx.order.findMany({where:{userId:{not:null},status:{notIn:excludedOrderStatuses},createdAt:{gte:cohortStart,lte:through}},select:{userId:true,createdAt:true},take:50001}),
 tx.product.findMany({select:{id:true,name:true},orderBy:{name:"asc"},take:2000})
 ]);
 if(current.length>10000||previous.length>10000||activity.length>50000)throw json({error:"Report exceeds bounded analysis; narrow sales period or contact support for historical cohort reporting"},422);
 const ids=[...new Set(activity.flatMap(o=>o.userId?[o.userId]:[]))];if(ids.length>10000)throw json({error:"Cohort customer limit exceeded"},422);
 const first=ids.length?await tx.order.groupBy({by:["userId"],where:{userId:{in:ids},status:{notIn:excludedOrderStatuses},createdAt:{lte:through}},_min:{createdAt:true}}):[];
 const firstMap=new Map(first.flatMap(r=>r.userId&&r._min.createdAt?[[r.userId,r._min.createdAt] as const]:[]));
 const sales=comparativeMerchandise(current,previous,product),cohorts=retentionCohorts(activity.flatMap(r=>r.userId?[{userId:r.userId,createdAt:r.createdAt}]:[]),firstMap,through);
 if(sales.rows.length>10000)throw json({error:"Too many hierarchy rows; filter by product"},422);
 return {...sales,cohorts,options:{products},scope:{from,to,previousFrom:istDate(range.previousStart),previousTo:istDate(new Date(+range.start-1)),source,city,product,asOf:now.toISOString(),cohortThrough:istDate(through)}};
 },{isolationLevel:"RepeatableRead",timeout:25000,maxWait:10000});
 if(format!=="json"){
 const cohort=format==="cohort-xlsx",columns=cohort?["cohort","size",...Array.from({length:12},(_,i)=>"month_"+i+"_customers"),...Array.from({length:12},(_,i)=>"month_"+i+"_percent")]:["level","category","label","productId","pack","orders","units","gross","discount","refund","net","previousNet","delta","change","exact","estimated","unknown"];
 const rows=cohort?result.cohorts.map(r=>({cohort:r.cohort,size:r.size,...Object.fromEntries(r.months.flatMap((v,i)=>[["month_"+i+"_customers",v?.customers??null],["month_"+i+"_percent",v?.percent??null]]))})):result.rows;
 const wb=reportWorkbook(columns,rows,[["From IST",from],["To IST",to],["Prior from",result.scope.previousFrom],["Prior to",result.scope.previousTo],["As of",result.scope.asOf],["Net merchandise","Tax-inclusive, excludes shipping; less allocated discounts, cancelled quantities and attributable completed refunds. Unknown item values excluded. Not statutory revenue."],["Refunds","Current recorded completed refund evidence by originating order, not cash-period reporting; unattached refunds are excluded from item net and shown separately."],["Hierarchy","Current product category; rows at separate levels are not additive across levels."],["Cohorts","Storewide linked confirmed first purchase month; subsequent distinct buying accounts; most recent month partial; future cells blank. Sales filters do not affect cohorts."],...Object.entries(result.current)]);
 await audit(actor,"sales.advanced_export","report","sales-advanced",{after:result.scope});return new Response(new Uint8Array(wb),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="'+(cohort?"retention-cohorts":"merchandise-sales")+'.xlsx"',"Cache-Control":"no-store"}});
 }
 return json(result);
 });}
