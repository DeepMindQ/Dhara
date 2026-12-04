import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";
import { z } from "zod";

const packSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sub: z.string().min(1),
  price: z.number().int().min(1),
  perUnit: z.string().optional(),
  save: z.number().int().optional(),
});

const patchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  featured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  packs: z.array(packSchema).min(1).max(8).optional(),
});

/** PATCH /api/admin/products/:id — edit catalog fields; packs arrive as JSON. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    await requireAdmin();
    const { id } = await params;
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid product update" }, 400);
    const input = parsed.data;

    const existing = await db.product.findFirst({
      where: { OR: [{ id }, { slug: id }] },
    });
    if (!existing) return json({ error: "Product not found" }, 404);

    const product = await db.product.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.packs !== undefined ? { packs: JSON.stringify(input.packs) } : {}),
      },
    });
    return json({ product });
  });
}

/** DELETE /api/admin/products/:id — remove a product (order history keeps
    its line-item snapshot). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guarded(async () => {
    await requireAdmin();
    const { id } = await params;
    const existing = await db.product.findFirst({
      where: { OR: [{ id }, { slug: id }] },
    });
    if (!existing) return json({ error: "Product not found" }, 404);
    await db.product.delete({ where: { id: existing.id } });
    return json({ ok: true });
  });
}
