import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";

/** GET /api/admin/reviews?productId=... — all reviews incl. hidden ones. */
export async function GET(req: Request) {
  return guarded(async () => {
    await requireAdmin();
    const productId = new URL(req.url).searchParams.get("productId");
    const reviews = await db.review.findMany({
      where: productId ? { productId } : {},
      orderBy: { createdAt: "desc" },
      include: { product: { select: { name: true, slug: true } } },
    });
    return json({ reviews });
  });
}
