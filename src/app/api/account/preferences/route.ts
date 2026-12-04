import {db} from "@/lib/db";
import {guarded,json,requireUser} from "@/lib/server/auth";
import {z} from "zod";
const version="marketing-email-v1";
export async function GET(){
 return guarded(async()=>{const user=await requireUser();if(user.role!=="CUSTOMER")return json({error:"Customer account required"},403);
 const row=await db.user.findUniqueOrThrow({where:{id:user.id},select:{marketingOptIn:true,marketingConsentAt:true,deleteRequestAt:true}});
 return json({marketingOptIn:row.marketingOptIn&&!row.deleteRequestAt,marketingConsentAt:row.marketingConsentAt,policyVersion:version});
 });
}
export async function PATCH(req:Request){
 return guarded(async()=>{const user=await requireUser();if(user.role!=="CUSTOMER")return json({error:"Customer account required"},403);
 const p=z.object({marketingOptIn:z.boolean()}).safeParse(await req.json().catch(()=>null));if(!p.success)return json({error:"Explicit consent selection required"},400);
 const granted=p.data.marketingOptIn;
 const result=await db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
 const row=await tx.user.findUniqueOrThrow({where:{id:user.id}});
 if(!row.isActive||!row.isVerified||row.role!=="CUSTOMER"||(row.deleteRequestAt&&granted))throw json({error:"Account not eligible for marketing opt-in"},409);
 if(row.marketingOptIn===granted)return {marketingOptIn:granted,marketingConsentAt:row.marketingConsentAt};
 const at=new Date();
 await tx.user.update({where:{id:user.id},data:{marketingOptIn:granted,marketingConsentAt:at}});
 await tx.marketingConsentEvent.create({data:{userId:user.id,granted,policyVersion:version}});
 return {marketingOptIn:granted,marketingConsentAt:at};
 });
 return json({...result,policyVersion:version});
 });
}
