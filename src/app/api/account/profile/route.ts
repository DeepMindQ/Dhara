// Profile management + account deletion request (Section 1).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional().or(z.literal("")),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the form" }, 400);
    const before = await db.user.findUnique({ where: { id: user.id } });
    const updated = await db.user.update({
      where: { id: user.id },
      data: { name: parsed.data.name, phone: parsed.data.phone || null },
    });
    await audit(user, "user.profile.update", "user", user.id, {
      before: { name: before?.name, phone: before?.phone },
      after: { name: updated.name, phone: updated.phone },
    });
    return json({ ok: true, user: { name: updated.name, phone: updated.phone } });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    if (["delete-request","delete-cancel"].includes(url.searchParams.get("action")??"")&&user.role!=="CUSTOMER")return json({error:"Customer account required"},403);
    if (url.searchParams.get("action") === "delete-request") {
      const body = z
        .object({ reason: z.string().trim().min(5).max(500) })
        .safeParse(await req.json().catch(() => null));
      if (!body.success) return json({ error: "Tell us why you're leaving (5+ characters)" }, 400);
      const requestedAt=await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
        const row=await tx.user.findUniqueOrThrow({where:{id:user.id}});
        const at=row.deleteRequestAt??new Date();
        if(!row.deleteRequestAt||row.marketingOptIn)await tx.user.update({where:{id:user.id},data:{deleteRequestAt:at,marketingOptIn:false,...(row.marketingOptIn?{marketingConsentAt:new Date()}:{})}});
        if(row.marketingOptIn)await tx.marketingConsentEvent.create({data:{userId:user.id,granted:false,policyVersion:"marketing-email-v1"}});
        if(!row.deleteRequestAt)await tx.auditLog.create({data:{actorId:user.id,actorName:user.name,actorRole:user.role,action:"user.delete.request",entity:"user",entityId:user.id,after:JSON.stringify({reason:body.data.reason,requestedAt:at})}});
        return at;
      });
      return json({ ok: true, requestedAt });
    }
    if (url.searchParams.get("action") === "delete-cancel") {
      await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${user.id} FOR UPDATE`;
        const row=await tx.user.findUniqueOrThrow({where:{id:user.id}});
        if(row.deleteRequestAt){
          await tx.user.update({where:{id:user.id},data:{deleteRequestAt:null}});
          await tx.auditLog.create({data:{actorId:user.id,actorName:user.name,actorRole:user.role,action:"user.delete.cancel",entity:"user",entityId:user.id,before:JSON.stringify({requestedAt:row.deleteRequestAt})}});
        }
      });
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  });
}
