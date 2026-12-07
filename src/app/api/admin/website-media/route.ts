import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {readUploadBody,sanitizePhoto} from "@/lib/server/attachments";
import {z} from "zod";
import {deleteWebsiteMedia} from "@/lib/server/website-cms";
export async function GET(){return guarded(async()=>{await requireRole("settings","manage");return json({images:await db.privateAttachment.findMany({where:{purpose:"website"},select:{id:true,byteSize:true,createdAt:true},orderBy:{createdAt:"desc"},take:200})});});}
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("settings","manage");const parsed=z.object({photo:z.string().max(7_000_000)}).safeParse(await readUploadBody(req));if(!parsed.success)return json({error:"Invalid photo"},400);let content:Buffer;try{content=await sanitizePhoto(parsed.data.photo);}catch{return json({error:"Choose a valid JPG, PNG or WebP under 5 MB"},400);}const media=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"website-media"}))`;const total=await tx.privateAttachment.aggregate({where:{purpose:"website"},_sum:{byteSize:true},_count:true});if(total._count>=200||(total._sum.byteSize??0)+content.length>100*1024*1024)throw json({error:"Website media storage limit reached"},409);return tx.privateAttachment.create({data:{ownerId:actor.id,purpose:"website",mime:"image/webp",byteSize:content.length,content:new Uint8Array(content)},select:{id:true}});});return json({id:media.id,url:"/api/website-media/"+media.id},201);});}

export async function DELETE(req:Request){return guarded(async()=>{const actor=await requireRole("settings","manage"),id=new URL(req.url).searchParams.get("id")??"";if(!/^[a-z0-9]{20,40}$/.test(id))return json({error:"Invalid image ID"},400);return json(await deleteWebsiteMedia(actor,id));});}
