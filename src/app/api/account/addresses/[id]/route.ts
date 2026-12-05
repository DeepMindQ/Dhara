import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { z } from "zod";

const patchSchema = z.object({
  label: z.enum(["Home", "Office", "Other"]).optional(),
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  line1: z.string().trim().min(5).max(200).optional(),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  state: z.string().trim().max(60).optional(),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/).optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
 const user=await requireUser(),{id}=await params;
 const parsed=patchSchema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return json({error:"Please check the address fields"},400);
 const {existing,address}=await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
 const existing=await tx.address.findFirst({where:{id,userId:user.id}});
 if(!existing)throw json({error:"Address not found"},404);
 const {line2,state,isDefault,...rest}=parsed.data;
 // A nonempty address book must have exactly one default. To unset it,
 // choose another address instead of leaving the book without a default.
 if(isDefault===false&&existing.isDefault)throw json({error:"Select another default address first"},409);
 if(isDefault===true)await tx.address.updateMany({where:{userId:user.id,isDefault:true,id:{not:id}},data:{isDefault:false}});
 const address=await tx.address.update({where:{id},data:{...rest,...(isDefault===true?{isDefault:true}:{}),...(line2!==undefined?{line2:line2||null}:{}),...(state!==undefined?{state:state||null}:{})}});
 return {existing,address};
 });
 await audit(user,"address.update","address",id,{before:existing,after:address});
 return json({address});
 });
}
export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
 const user=await requireUser(),{id}=await params;
 await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
 const existing=await tx.address.findFirst({where:{id,userId:user.id}});
 if(!existing)throw json({error:"Address not found"},404);
 await tx.address.delete({where:{id}});
 if(existing.isDefault){
 const next=await tx.address.findFirst({where:{userId:user.id},orderBy:[{createdAt:"desc"},{id:"asc"}]});
 if(next)await tx.address.update({where:{id:next.id},data:{isDefault:true}});
 }
 });
 await audit(user,"address.delete","address",id);
 return json({ok:true});
 });
}
