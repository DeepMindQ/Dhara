import {guarded,json,getSessionUser} from "@/lib/server/auth";
import {resolvePromotionLines,publicPromotionQuote} from "@/lib/server/promotions";
import {z} from "zod";
const schema=z.object({code:z.string().trim().uppercase().max(20).default(""),items:z.array(z.object({productId:z.string().min(1).max(120),packId:z.string().min(1).max(120),qty:z.number().int().min(1).max(20)})).min(1).max(30)});
export async function POST(req:Request){return guarded(async()=>{const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid basket"},400);const user=await getSessionUser();return json(await publicPromotionQuote(await resolvePromotionLines(parsed.data.items),parsed.data.code,user?.role==="CUSTOMER"?user.id:null));});}
