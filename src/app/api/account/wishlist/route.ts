// Wishlist: save/remove products and move-to-cart support (Section 1).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { z } from "zod";

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const items = await db.wishlistItem.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: { product: true },
    });
    return json({
      items: items.map((i) => ({
        id: i.id,
        product: {
          id: i.product.id,
          slug: i.product.slug,
          name: i.product.name,
          image: i.product.image,
          category: i.product.category,
          packs: JSON.parse(i.product.packs),
          isActive: i.product.isActive,
        },
      })),
    });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = z
      .object({ productId: z.string().min(1) })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Product required" }, 400);
    const product = await db.product.findFirst({
      where: { OR: [{ id: parsed.data.productId }, { slug: parsed.data.productId }] },
    });
    if (!product) return json({ error: "Product not found" }, 404);
    await db.wishlistItem.upsert({
      where: { userId_productId: { userId: user.id, productId: product.id } },
      update: {},
      create: { userId: user.id, productId: product.id },
    });
    return json({ ok: true }, 201);
  });
}

export async function DELETE(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = z
      .object({ productId: z.string().min(1) })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Product required" }, 400);
    const product = await db.product.findFirst({
      where: { OR: [{ id: parsed.data.productId }, { slug: parsed.data.productId }] },
    });
    if (product) {
      await db.wishlistItem.deleteMany({
        where: { userId: user.id, productId: product.id },
      });
    }
    return json({ ok: true });
  });
}
