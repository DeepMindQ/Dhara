import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { z } from "zod";
import {audit} from "@/lib/server/audit";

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
    const actor=await requireRole("reviews", "manage");
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);

    const existing = await db.review.findUnique({ where: { id } });
    if (!existing) return json({ error: "Review not found" }, 404);

    if(parsed.data.verified===true){const purchase=existing.userId?await db.orderItem.findFirst({where:{productId:existing.productId,order:{userId:existing.userId,status:"delivered"},qty:{gt:0}}}):null;if(!purchase||purchase.qty<=purchase.qtyCancelled)return json({error:"Verified purchase evidence required"},409);}
    const review = await db.review.update({
      where: { id },
      data: {
        ...(parsed.data.approved !== undefined ? { approved: parsed.data.approved } : {}),
        ...(parsed.data.verified !== undefined ? { verified: parsed.data.verified } : {}),
      },
    });
    await audit(actor,"review.moderate","review",id,{after:{approved:review.approved,verified:review.verified}});
    return json({ review });
  });
}

/** DELETE /api/admin/reviews/:id */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    const actor=await requireRole("reviews", "manage");
    const { id } = await params;
    const existing = await db.review.findUnique({ where: { id } });
    if (!existing) return json({ error: "Review not found" }, 404);
    await db.review.delete({ where: { id } });
    await audit(actor,"review.delete","review",id);
    return json({ ok: true });
  });
}
