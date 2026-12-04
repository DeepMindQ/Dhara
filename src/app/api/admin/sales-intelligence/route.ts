import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {salesRange,salesIntelligence,istDate,DAY,excludedOrderStatuses} from "@/lib/sales-intelligence";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
import type {Prisma} from "@prisma/client";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("reports","manage");
 const q=new URL(req.url).searchParams,now=new Date(),to=q.get("to")??istDate(now),from=q.get("from")??istDate(new Date(+now-29*DAY)),grain=q.get("grain")??"day",format=q.get("format")??"json",source=q.get("source")??"",payment=q.get("payment")??"",city=q.get("city")??"",product=q.get("product")??"";
 if(!["day","month"].includes(grain)||!["json","xlsx"].includes(format)||[source,payment,city,product].some(x=>x.length>150))return json({error:"Invalid filter"},400);
 let range:ReturnType<typeof salesRange>;try{range=salesRange(from,to);}catch(e){return json({error:(e as Error).message},400);}
 const scope:Prisma.OrderWhereInput={...(source?{source}:{}),...(payment?{paymentMethod:payment}:{}),...(city?{city}:{}),...(product?{items:{some:{productId:product}}}:{})};
 const selection={orderNo:true,createdAt:true,source:true,city:true,paymentMethod:true,status:true,userId:true,total:true,discount:true,items:{select:{productId:true,name:true,qty:true,qtyCancelled:true,unitPrice:true}}} as const;
 const dates={gte:range.start,lt:range.end};
 const result=await db.$transaction(async tx=>{
 const [orders,previous,collections,refunds,products,cities]=await Promise.all([
 tx.order.findMany({where:{...scope,createdAt:dates},select:selection,orderBy:[{createdAt:"desc"},{id:"desc"}],take:10001}),
 tx.order.findMany({where:{...scope,createdAt:{gte:range.previousStart,lt:range.start},status:{notIn:excludedOrderStatuses}},select:selection,take:10001}),
 tx.payment.findMany({where:{order:scope,collectedAt:dates,status:{in:["success","refunded","partially_refunded"]}},select:{collectedAt:true,amount:true},take:20001}),
 tx.refund.findMany({where:{order:scope,processedAt:dates,status:"completed"},select:{processedAt:true,amount:true},take:20001}),
 tx.product.findMany({select:{id:true,name:true},orderBy:{name:"asc"},take:2000}),
 tx.order.findMany({where:{createdAt:dates},distinct:["city"],select:{city:true},orderBy:{city:"asc"},take:2000})
 ]);
 if(orders.length>10000||previous.length>10000||collections.length>20000||refunds.length>20000)throw json({error:"Too many records; select a narrower reporting period"},422);
 const buyers=[...new Set(orders.flatMap(o=>o.userId?[o.userId]:[]))];
 const historical=buyers.length?await tx.order.groupBy({by:["userId"],where:{userId:{in:buyers},createdAt:{lt:range.start},status:{notIn:excludedOrderStatuses}}}):[];
 const data=salesIntelligence(orders,previous,collections.flatMap(p=>p.collectedAt?[{date:p.collectedAt,amount:p.amount}]:[]),refunds.flatMap(r=>r.processedAt?[{date:r.processedAt,amount:r.amount}]:[]),new Set(historical.flatMap(x=>x.userId?[x.userId]:[])),range,grain==="month"?"month":"day");
 return {...data,options:{products,cities:cities.map(c=>c.city).filter(Boolean)},scope:{from,to,source,payment,city,product,grain,asOf:now.toISOString()}};
 },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
 if(format==="xlsx"){const {kpis}=result;const metadata:(string|number|null)[][]=[["From (IST)",from],["To (IST)",to],["Channel",source||"All"],["Payment",payment||"All"],["City",city||"All"],["Product ID",product||"All"],["Order value definition","Non-cancelled, non-payment-pending or failed orders, total includes shipping and tax"],["Product filter","Whole orders containing product; product ranks use gross item value before discounts"],["Collections definition","Recorded payment collection dates, completed refunds by processed date; all order dates"],["Customer definition","Linked accounts only; returning = confirmed order before period across all channels"]];for(const [k,v] of Object.entries(kpis))metadata.push([k,v]);const file=reportWorkbook(["orderNo","date","source","city","payment","status","value"],result.records,metadata);await audit(actor,"sales.export","report","sales-intelligence",{after:result.scope});return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="sales-intelligence.xlsx"',"Cache-Control":"no-store"}});}
 return json({...result,records:result.records.slice(0,100),recordCount:result.records.length});
 });}
