import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getStoreContent} from "@/lib/server/store-content";
import {updateLegacyCore} from "@/lib/server/website-cms";
import {validDay} from "@/lib/store-content";
import {z} from "zod";
const schema=z.object({announcement:z.string().trim().max(120),heroTitle:z.string().trim().max(100),heroDescription:z.string().trim().max(500),campaignEnabled:z.boolean(),campaignTitle:z.string().trim().max(100),campaignDescription:z.string().trim().max(300),couponCode:z.string().trim().toUpperCase().max(20),start:z.string().max(10),end:z.string().max(10)});
export async function GET(){return guarded(async()=>{await requireRole("settings","manage");return json({content:await getStoreContent(),coupons:await db.coupon.findMany({select:{code:true,active:true},orderBy:{code:"asc"}})});});}
export async function PATCH(req:Request){return guarded(async()=>{const actor=await requireRole("settings","manage");const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid website content"},400);const c=parsed.data;if(c.campaignEnabled&&(!c.campaignTitle||!c.couponCode||!validDay(c.start)||!validDay(c.end)||c.start>c.end))return json({error:"An enabled campaign needs a title, existing coupon and valid IST date range"},400);return json({content:await updateLegacyCore(actor,c)});});}
