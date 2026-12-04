import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";

export async function GET() {
  return guarded(async () => {
    await requireAdmin();

    const [totalOrders, customers, products, reviews, statusGroups, revenueAgg, recent] =
      await Promise.all([
        db.order.count(),
        db.user.count({ where: { role: "CUSTOMER" } }),
        db.product.count(),
        db.review.count(),
        db.order.groupBy({ by: ["status"], _count: { _all: true } }),
        db.order.aggregate({
          _sum: { total: true },
          where: { status: { not: "cancelled" } },
        }),
        db.order.findMany({
          orderBy: { createdAt: "desc" },
          take: 8,
          include: { items: true },
        }),
      ]);

    const byStatus: Record<string, number> = {};
    for (const g of statusGroups) byStatus[g.status] = g._count._all;

    return json({
      kpis: {
        totalOrders,
        revenue: revenueAgg._sum.total ?? 0,
        customers,
        products,
        reviews,
        pending: (byStatus["placed"] ?? 0) + (byStatus["packed"] ?? 0),
      },
      byStatus,
      recent: recent.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        customerName: o.customerName,
        city: o.city,
        total: o.total,
        status: o.status,
        itemCount: o.items.reduce((n, i) => n + i.qty, 0),
        createdAt: o.createdAt,
      })),
    });
  });
}
