import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {cmsState,changeCms} from "@/lib/server/website-cms";
import {websiteSchema} from "@/lib/website-cms";
import {db} from "@/lib/db";
import {z} from "zod";
import {publicCouponStatus} from "@/lib/store-content";
export async function GET(){return guarded(async()=>{await requireRole("settings","manage");const [state,coupons]=await Promise.all([cmsState(),db.coupon.findMany({select:{code:true,active:true,validFrom:true,validTo:true,maxUses:true,usedCount:true,audience:true,eligibleCustomerIds:true,minDeliveredOrders:true},orderBy:{code:"asc"},take:1000})]);const now=new Date();return json({state,coupons:coupons.map(c=>({code:c.code,active:c.active,status:publicCouponStatus(c,now)}))});});}
const schema=z.object({version:z.number().int().nonnegative(),action:z.enum(["save","publish","schedule","cancel","restore"]),document:websiteSchema.optional(),at:z.string().datetime({offset:true}).optional(),revisionId:z.string().uuid().optional()});
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("settings","manage"),parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:parsed.error.issues[0]?.message??"Invalid publication command"},400);return json({state:await changeCms(actor,parsed.data)});});}
