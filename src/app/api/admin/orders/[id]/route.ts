import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";
import { z } from "zod";

const STATUSES = ["placed", "packed", "shipped", "delivered", "cancelled"] as const;

const patchSchema = z.object({
  status: z.enum(STATUSES).optional(),
  notes: z.string().trim().max(500).optional(),
});

/** PATCH /api/admin/orders/:id — update order status / internal notes. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    await requireAdmin();
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);

    const existing = await db.order.findUnique({ where: { id } });
    if (!existing) return json({ error: "Order not found" }, 404);

    const order = await db.order.update({
      where: { id },
      data: {
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      },
      include: { items: true },
    });
    return json({ order });
  });
}
