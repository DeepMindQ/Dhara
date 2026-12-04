import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {createCommerceOrder} from "@/lib/server/checkout";
import {z} from "zod";
const meta=z.object({source:z.enum(["phone","whatsapp","walk_in"]),customerEmail:z.string().trim().email().optional().or(z.literal("")),phone:z.string().regex(/^[6-9]\d{9}$/)});
export async function POST(req:Request){
 return guarded(async()=>{
 const actor=await requireRole("orders","manage");
 const raw=await req.json().catch(()=>null),parsed=meta.safeParse(raw);
 if(!parsed.success)return json({error:"Choose the sales channel and valid phone"},400);
 let customer:null|{id:string;email:string;role:string}=null;
 if(parsed.data.customerEmail){
  const row=await db.user.findFirst({where:{email:parsed.data.customerEmail.toLowerCase(),phone:parsed.data.phone,role:"CUSTOMER",isActive:true,isVerified:true},select:{id:true,email:true,role:true}});
  if(!row)return json({error:"No verified account matches both email and phone. Leave account email blank for an unlinked offline order."},409);
  customer=row;
 }
 return createCommerceOrder(new Request(req.url,{method:"POST",headers:req.headers,body:JSON.stringify({...raw,email:customer?.email??raw.email})}),customer,{actor,source:parsed.data.source});
 });
}
