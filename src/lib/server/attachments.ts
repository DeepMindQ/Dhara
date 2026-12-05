// Private, provider-independent attachments. Suitable for bounded low-volume launch.
// No public object URLs. Metadata and bytes share the same transactional backup.
import { db } from "@/lib/db";
import { json, type SessionUser } from "./auth";
import { can } from "./roles";
import sharp from "sharp";
export const PURPOSES = ["returns","reviews","complaints"] as const;
export type Purpose = typeof PURPOSES[number];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_BODY = 7_100_000;
const USER_LIMIT = 40 * 1024 * 1024;
const MODULE = { returns: "returns", reviews: "reviews", complaints: "support" } as const;
export function attachmentAccess(user: Pick<SessionUser,"id"|"role"|"staffAccess">, ownerId: string, purpose: Purpose) {
  return user.id === ownerId || can(user.role, MODULE[purpose], "view",user.staffAccess);
}
export function attachmentId(url: string): string | null {
  return /^\/api\/uploads\?id=([a-z0-9]{20,40})$/.exec(url)?.[1] ?? null;
}
export async function ownedPhotoRefs(ownerId: string, purpose: Purpose, urls: string[]) {
  const ids = urls.map(attachmentId);
  if (ids.some(id=>!id) || new Set(ids).size !== ids.length) throw json({error:"Invalid attachment references"},400);
  if (ids.length && await db.privateAttachment.count({where:{id:{in:ids as string[]},ownerId,purpose}}) !== ids.length)
    throw json({error:"Invalid attachment references"},400);
  return urls;
}
export async function readUploadBody(req: Request): Promise<unknown> {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) throw json({error:"Photo too large"},413);
  const reader = req.body?.getReader();
  if (!reader) throw json({error:"Photo required"},400);
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const {done,value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw json({error:"Photo too large"},413); }
      chunks.push(value);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { throw json({error:"Invalid upload request"},400); }
  } finally { reader.releaseLock(); }
}
export async function sanitizePhoto(photo: string) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo);
  if (!m || m[2].length % 4 !== 0) throw new Error("Only valid JPG, PNG or WebP photos are accepted");
  const raw = Buffer.from(m[2],"base64");
  if (!raw.length || raw.length > MAX_BYTES) throw new Error("Photo must be under 5 MB");
  const img = sharp(raw, {limitInputPixels: 16_000_000, failOn:"error"});
  const meta = await img.metadata();
  if (meta.format !== m[1] || (meta.pages ?? 1) > 1) throw new Error("Invalid image format");
  // Decode and re-encode, stripping EXIF/location metadata and trailing content.
  const content = await img.rotate().resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}).webp({quality:85}).toBuffer();
  if (!content.length || content.length > MAX_BYTES) throw new Error("Processed image too large");
  return content;
}
export async function storePhoto(user: SessionUser, purpose: Purpose, photo: string) {
  let content: Buffer;
  try { content = await sanitizePhoto(photo); }
  catch { throw json({error:"Attach a valid JPG, PNG or WebP photo under 5 MB"},400); }
  const item = await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"attachment:"+user.id}))`;
    const recent = await tx.privateAttachment.count({where:{ownerId:user.id,createdAt:{gte:new Date(Date.now()-86400000)}}});
    const total = await tx.privateAttachment.aggregate({where:{ownerId:user.id},_sum:{byteSize:true}});
    if (recent >= 12 || (total._sum.byteSize ?? 0) + content.length > USER_LIMIT) throw json({error:"Upload quota reached. Contact support."},429);
    return tx.privateAttachment.create({data:{ownerId:user.id,purpose,mime:"image/webp",byteSize:content.length,content:new Uint8Array(content)},select:{id:true}});
  });
  return {ok:true,url:"/api/uploads?id="+item.id,storage:"private-db"};
}
