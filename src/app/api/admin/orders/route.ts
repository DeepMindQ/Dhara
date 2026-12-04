import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";

/** GET /api/admin/orders?status=placed&q=9190 — all orders, newest first. */
export async function GET(req: Request) {
  return guarded(async () => {
    await requireAdmin();
    const url = new URL(req.url);
    const status = url.searchParams.get("status");
    const q = url.searchParams.get("q")?.trim();

    const orders = await db.order.findMany({
      where: {
        ...(status && status !== "all" ? { status } : {}),
        ...(q
          ? {
              OR: [
                { orderNo: { contains: q } },
                { customerName: { contains: q } },
                { phone: { contains: q } },
                { city: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });

    return json({ orders });
  });
}
