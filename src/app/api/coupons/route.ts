// Coupon validation for the checkout UI (server mode).
import { json, guarded } from "@/lib/server/auth";
import { validateCoupon } from "@/lib/server/orders";
import {validMoney} from "@/lib/money";

export async function GET(req: Request) {
  return guarded(async () => {
    const url = new URL(req.url);
    const code = url.searchParams.get("code")?.trim().toUpperCase() ?? "";
    const subtotal = Number(url.searchParams.get("subtotal") ?? 0);
    if (!validMoney(subtotal)) return json({valid:false,error:"Invalid subtotal"},400);
    if (!code) return json({ valid: false, error: "Enter a code" });
    const result = await validateCoupon(code, subtotal);
    if (!result.ok) return json({ valid: false, error: result.error });
    return json({ valid: true, discount: result.discount, code });
  });
}

// Authoritative basket quote: no client prices or category claims are trusted.
import {db} from "@/lib/db";
import {getSessionUser} from "@/lib/server/auth";
import {packsOf} from "@/lib/server/orders";
import {paise} from "@/lib/money";
import {z} from "zod";
const quoteSchema=z.object({code:z.string().trim().min(1).max(20),items:z.array(z.object({productId:z.string().min(1).max(120),packId:z.string().min(1).max(120),qty:z.number().int().min(1).max(20)})).min(1).max(30)});
export async function POST(req:Request){return guarded(async()=>{const parsed=quoteSchema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({valid:false,error:"Invalid basket"},400);const user=await getSessionUser();const lines:{productId:string;category:string}[]=[];const seen=new Set<string>();let total=0;for(const i of parsed.data.items){const p=await db.product.findFirst({where:{isActive:true,OR:[{id:i.productId},{slug:i.productId}]}});const pk=p&&packsOf(p).find(pk=>pk.id===i.packId);if(!p||!pk||!validMoney(pk.price)||pk.price<=0)return json({valid:false,error:"Basket item unavailable or bundle coupon not supported"},400);const key=p.id+":"+pk.id;if(seen.has(key))return json({valid:false,error:"Duplicate basket item"},400);seen.add(key);total+=paise(pk.price)*i.qty;lines.push({productId:p.id,category:p.category});}const result=await validateCoupon(parsed.data.code,total/100,db,{lines,customerId:user?.role==="CUSTOMER"?user.id:null});return json(result.ok?{valid:true,discount:result.discount,code:parsed.data.code.toUpperCase()}:{valid:false,error:result.error});});}
