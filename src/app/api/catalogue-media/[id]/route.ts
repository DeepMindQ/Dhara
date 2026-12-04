import {db} from "@/lib/db";
import {getSessionUser} from "@/lib/server/auth";
import {can} from "@/lib/server/roles";
export const dynamic="force-dynamic";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;if(!/^[a-z0-9]{20,40}$/.test(id))return new Response(null,{status:404});const active=await db.product.count({where:{isActive:true,OR:[{image:"/api/catalogue-media/"+id},{gallery:{has:"/api/catalogue-media/"+id}}]}});if(!active){const user=await getSessionUser();if(!user||!can(user.role,"products","manage"))return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});}const file=await db.privateAttachment.findFirst({where:{id,purpose:"catalogue"},select:{content:true,mime:true}});if(!file)return new Response(null,{status:404});return new Response(new Uint8Array(file.content),{headers:{"Content-Type":"image/webp","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"}});}
