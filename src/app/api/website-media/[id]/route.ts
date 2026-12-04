import {db} from "@/lib/db";
import {getSessionUser} from "@/lib/server/auth";
import {getPublishedWebsite} from "@/lib/server/website-cms";
import {mediaIds} from "@/lib/website-cms";
export const dynamic="force-dynamic";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;if(!/^[a-z0-9]{20,40}$/.test(id))return new Response(null,{status:404});const user=await getSessionUser();if(user?.role!=="SUPER_ADMIN"&&!mediaIds(await getPublishedWebsite()).includes(id))return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});const file=await db.privateAttachment.findFirst({where:{id,purpose:"website"},select:{content:true}});if(!file)return new Response(null,{status:404});return new Response(new Uint8Array(file.content),{headers:{"Content-Type":"image/webp","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"}});}
