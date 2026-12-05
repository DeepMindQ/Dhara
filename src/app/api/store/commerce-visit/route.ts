import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {CHANNELS} from "@/lib/marketing-intelligence";
import {visitEnabled,visitToken,visitId,visitLifetime} from "@/lib/server/commerce-visits";
import {z} from "zod";
const schema=z.object({token:z.string().regex(visitToken),action:z.enum(["start","view_item","add_to_cart","begin_checkout","withdraw"]),channel:z.enum(CHANNELS).optional()}).strict();
export async function POST(req:Request){return guarded(async()=>{
 if(!visitEnabled())return json({error:"Optional measurement disabled"},404);
 const length=Number(req.headers.get("content-length")??0);if(length>1024)return json({error:"Invalid measurement"},400);
 const raw=await req.text();if(raw.length>1024)return json({error:"Invalid measurement"},400);
 let body:unknown;try{body=JSON.parse(raw);}catch{return json({error:"Invalid measurement"},400);}
 const p=schema.safeParse(body);if(!p.success)return json({error:"Invalid measurement"},400);
 const {token,action,channel}=p.data,id=visitId(token),now=new Date();
 if(action==="withdraw"){await db.commerceVisit.deleteMany({where:{id}});return json({ok:true});}
 if(action==="start"){await db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"commerce-visit-start"}))`;if(await tx.commerceVisit.findUnique({where:{id},select:{id:true}}))return;if(await tx.commerceVisit.count({where:{startedAt:{gte:new Date(+now-visitLifetime)}}})>=20000)throw json({error:"Optional measurement capacity reached"},429);await tx.commerceVisit.create({data:{id,channel:channel??"direct"}});});return json({ok:true});}
 const field=action==="view_item"?"viewedAt":action==="add_to_cart"?"basketAt":"checkoutAt";
 await db.commerceVisit.updateMany({where:{id,startedAt:{gte:new Date(+now-visitLifetime)},[field]:null},data:{[field]:now}});
 return json({ok:true});
 });}
