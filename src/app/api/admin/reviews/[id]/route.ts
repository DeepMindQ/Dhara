import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { z } from "zod";

const patchSchema = z.object({
  approved: z.boolean().optional(),
  verified: z.boolean().optional(),
});

/** PATCH /api/admin/reviews/:id — approve/hide or mark verified. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    await requireRole("reviews", "manage");
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);

    const existing = await db.review.findUnique({ where: { id } });
    if (!existing) return json({ error: "Review not found" }, 404);

    const review = await db.review.update({
      where: { id },
      data: {
        ...(parsed.data.approved !== undefined ? { approved: parsed.data.approved } : {}),
        ...(parsed.data.verified !== undefined ? { verified: parsed.data.verified } : {}),
      },
    });
    return json({ review });
  });
}

/** DELETE /api/admin/reviews/:id */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    await requireRole("reviews", "manage");
    const { id } = await params;
    const existing = await db.review.findUnique({ where: { id } });
    if (!existing) return json({ error: "Review not found" }, 404);
    await db.review.delete({ where: { id } });
    return json({ ok: true });
  });
}
