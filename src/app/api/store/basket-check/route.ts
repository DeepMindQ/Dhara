import {getProducts} from "@/lib/server/catalogue";
import {publicBundles} from "@/lib/server/bundle-commerce";
import {basketEvidence} from "@/lib/basket-evidence";
import {guarded,json} from "@/lib/server/auth";
import {z} from "zod";
export const dynamic="force-dynamic";
const schema=z.object({items:z.array(z.object({productId:z.string().min(1).max(120),packId:z.string().min(1).max(120),qty:z.number().int().min(1).max(20)})).min(1).max(30)});
export async function POST(req:Request){return guarded(async()=>{const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid basket"},400);const items=parsed.data.items;if(new Set(items.map(i=>JSON.stringify([i.productId,i.packId]))).size!==items.length)return json({error:"Duplicate basket items"},400);const products=await getProducts(true);return json({lines:basketEvidence(items,products,await publicBundles(products)),asOf:new Date().toISOString()});});}
