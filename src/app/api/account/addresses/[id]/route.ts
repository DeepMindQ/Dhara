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
  pincode: z.string().trim().regex(/^\d{6}$/).optional(),
  isDefault: z.boolean().optional(),
});

async function owned(id: string, userId: string) {
  const address = await db.address.findUnique({ where: { id } });
  if (!address || address.userId !== userId) return null;
  return address;
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const user = await requireUser();
    const { id } = await params;
    const existing = await owned(id, user.id);
    if (!existing) return json({ error: "Address not found" }, 404);
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the address fields" }, 400);
    if (parsed.data.isDefault) {
      await db.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    }
    const { line2, state, ...rest } = parsed.data;
    const address = await db.address.update({
      where: { id },
      data: { ...rest, ...(line2 !== undefined ? { line2: line2 || null } : {}), ...(state !== undefined ? { state: state || null } : {}) },
    });
    await audit(user, "address.update", "address", id, { before: existing, after: address });
    return json({ address });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const user = await requireUser();
    const { id } = await params;
    const existing = await owned(id, user.id);
    if (!existing) return json({ error: "Address not found" }, 404);
    await db.address.delete({ where: { id } });
    if (existing.isDefault) {
      const next = await db.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
      if (next) await db.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    await audit(user, "address.delete", "address", id);
    return json({ ok: true });
  });
}
