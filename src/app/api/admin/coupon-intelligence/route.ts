import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {couponIntelligence} from "@/lib/coupon-intelligence";
import {salesRange,istDate,DAY} from "@/lib/sales-intelligence";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("coupons","manage"),q=new URL(req.url).searchParams,now=new Date(),from=q.get("from")??istDate(new Date(+now-29*DAY)),to=q.get("to")??istDate(now),code=q.get("code")??"",format=q.get("format")??"json";
 if(!["json","xlsx"].includes(format)||code.length>20)return json({error:"Invalid filter"},400);
 let range;try{range=salesRange(from,to);if(range.days>93)throw Error("Choose at most 93 days");}catch(e){return json({error:(e as Error).message},400);}
 const result=await db.$transaction(async tx=>{
 const [orders,coupons,counts]=await Promise.all([
 tx.order.findMany({where:{couponCode:code||{not:null},createdAt:{gte:range.start,lt:range.end}},select:{orderNo:true,couponCode:true,createdAt:true,status:true,source:true,userId:true,total:true,discount:true,financialSnapshot:true},orderBy:[{createdAt:"desc"},{id:"desc"}],take:10001}),
 tx.coupon.findMany({where:code?{code}:{},select:{code:true,active:true,usedCount:true,maxUses:true,minDeliveredOrders:true,eligibleCustomerIds:true},take:1001}),
 tx.order.groupBy({by:["couponCode"],where:{couponCode:code||{not:null},status:{not:"cancelled"}},_count:{_all:true},orderBy:{couponCode:"asc"},take:1001})
 ]);
 if(orders.length>10000||coupons.length>1000||counts.length>1000)throw json({error:"Too many records; narrow period or choose a coupon"},422);
 return couponIntelligence(orders,coupons,Object.fromEntries(counts.flatMap(r=>r.couponCode?[[r.couponCode,r._count._all]]:[])),range.start,range.end);
 },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
 const scope={from,to,code,asOf:now.toISOString()};
 if(format==="xlsx"){const file=reportWorkbook(["orderNo","date","code","status","channel","orderValue","couponSaving"],result.records,[["From IST",from],["To IST",to],["Coupon",code||"All"],["Scope","Order creation cohort, current status; confirmed excludes cancelled and unpaid/failed"],["Coupon savings","Original coupon discount only; not net of refunds; unknown evidence remains blank"],["Order value","Includes shipping and tax; not attributed incremental revenue"],["Counter reconciliation","All-time non-cancelled orders versus current reserved redemption counter"],...Object.entries(result.kpis)]);await audit(actor,"coupon.export","report","coupon-intelligence",{after:scope});return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="coupon-redemptions.xlsx"',"Cache-Control":"no-store"}});}
 return json({...result,records:result.records.slice(0,200),recordCount:result.records.length,scope});
 });}
