import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { attachmentAccess, PURPOSES, readUploadBody, storePhoto, type Purpose } from "@/lib/server/attachments";
import { z } from "zod";
const schema = z.object({ purpose:z.enum(PURPOSES), photo:z.string().max(7_000_000) });
export async function POST(req: Request) {
  return guarded(async()=>{
    const user=await requireUser();
    const parsed=schema.safeParse(await readUploadBody(req));
    if (!parsed.success) return json({error:"Invalid photo upload"},400);
    return json(await storePhoto(user,parsed.data.purpose,parsed.data.photo),201);
  });
}
export async function GET(req: Request) {
  return guarded(async()=>{
    const user=await requireUser();
    const id=new URL(req.url).searchParams.get("id");
    if (!id) return json({enabled:"private-db"});
    if (!/^[a-z0-9]{20,40}$/.test(id)) return json({error:"Not found"},404);
    const meta=await db.privateAttachment.findUnique({where:{id},select:{ownerId:true,purpose:true}});
    if (!meta || !PURPOSES.includes(meta.purpose as Purpose) || !attachmentAccess(user,meta.ownerId,meta.purpose as Purpose)) return json({error:"Not found"},404);
    const file=await db.privateAttachment.findUnique({where:{id},select:{content:true,mime:true}});
    if (!file) return json({error:"Not found"},404);
    return new Response(new Uint8Array(file.content),{headers:{"Content-Type":file.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline"}});
  });
}
