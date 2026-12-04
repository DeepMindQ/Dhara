import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {audit} from "@/lib/server/audit";
import {sumPaise} from "@/lib/money";
import {parseRupees} from "@/lib/server/payment-money";
import {z} from "zod";
export async function GET(){
 return guarded(async()=>{
 await requireRole("coupons","view");
 const [campaigns,coupons,consented]=await Promise.all([db.marketingCampaign.findMany({orderBy:{createdAt:"desc"}}),db.coupon.findMany({select:{code:true,active:true}}),db.user.count({where:{role:"CUSTOMER",isActive:true,isVerified:true,marketingOptIn:true,deleteRequestAt:null}})]);
 const orders=await db.order.findMany({where:{couponCode:{in:campaigns.map(c=>c.couponCode)}},select:{couponCode:true,createdAt:true,status:true,total:true,discount:true,payments:{select:{amount:true,status:true}},refunds:{select:{amount:true,status:true}}}});
 return json({consented,coupons:coupons.filter(c=>!campaigns.some(m=>m.couponCode===c.code)),campaigns:campaigns.map(c=>{
 const matched=orders.filter(o=>o.couponCode===c.couponCode&&o.createdAt>=c.startsAt&&o.createdAt<c.endsAt&&!["cancelled","payment_failed","payment_pending"].includes(o.status));
 const captured=sumPaise(matched.flatMap(o=>o.payments.filter(p=>["success","partially_refunded","refunded"].includes(p.status)).map(p=>p.amount)));
 const refunded=sumPaise(matched.flatMap(o=>o.refunds.filter(r=>r.status==="completed").map(r=>r.amount)));
 return {...c,orders:matched.length,orderValuePaise:sumPaise(matched.map(o=>o.total)),discountPaise:sumPaise(matched.map(o=>o.discount)),netCollectedPaise:captured-refunded,couponActive:coupons.some(p=>p.code===c.couponCode&&p.active)};
 })});
 });
}
const create=z.object({action:z.literal("create"),name:z.string().trim().min(2).max(100),channel:z.enum(["whatsapp","email","social","offline","other"]),couponCode:z.string().trim().min(3).max(20),start:z.string(),end:z.string()});
const update=z.object({action:z.literal("update"),id:z.string(),active:z.boolean().optional(),spend:z.string().optional()});
const valid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+new Date(s))&&new Date(s).toISOString().slice(0,10)===s;
export async function POST(req:Request){
 return guarded(async()=>{
 const actor=await requireRole("coupons","manage"),p=z.discriminatedUnion("action",[create,update]).safeParse(await req.json().catch(()=>null));if(!p.success)return json({error:"Invalid campaign information"},400);
 const i=p.data;
 if(i.action==="create"){
 if(!valid(i.start)||!valid(i.end)||i.start>i.end)return json({error:"Invalid campaign dates"},400);
 const campaign=await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${i.couponCode}))`;
 if(!await tx.coupon.findUnique({where:{code:i.couponCode}}))throw json({error:"Create coupon first"},404);
 if(await tx.marketingCampaign.findUnique({where:{couponCode:i.couponCode}}))throw json({error:"Coupon already belongs to a campaign"},409);
 return tx.marketingCampaign.create({data:{name:i.name,channel:i.channel,couponCode:i.couponCode,startsAt:new Date(i.start+"T00:00:00+05:30"),endsAt:new Date(+new Date(i.end+"T00:00:00+05:30")+86400000)}});
 });
 await audit(actor,"campaign.create","marketingCampaign",campaign.id);return json({campaign},201);
 }
 let spendPaise:number|undefined;
 if(i.spend!==undefined){try{spendPaise=parseRupees(i.spend);}catch{return json({error:"Invalid actual campaign spend"},400);}}
 const result=await db.marketingCampaign.updateMany({where:{id:i.id},data:{...(i.active!==undefined?{active:i.active}:{}),...(spendPaise!==undefined?{spendPaise}:{})}});
 if(!result.count)return json({error:"Campaign missing"},404);
 await audit(actor,"campaign.update","marketingCampaign",i.id,{after:{active:i.active,spendPaise}});return json({ok:true});
 });
}
