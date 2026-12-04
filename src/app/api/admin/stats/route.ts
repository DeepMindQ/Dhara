// Executive dashboard: every KPI computed from live database
// transactions — no hardcoded metrics. Low stock is derived from batch
// inventory (FEFO-eligible quantity per pack).
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { packsOf } from "@/lib/server/orders";
import { packAvailability } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import {sumPaise,paise} from "@/lib/money";

export async function GET() {
  return guarded(async () => {
    await requireRole("dashboard", "view");

    const [orders, customers, products, payments, returns, refunds, tickets, coupons] =
      await Promise.all([
        db.order.findMany({ include: { payments: true } }),
        db.user.count({ where: { role: "CUSTOMER", isActive: true } }),
        db.product.findMany({ where: { isActive: true } }),
        db.payment.findMany(),
        db.returnRequest.findMany({ include: { refunds: true } }),
        db.refund.findMany(),
        db.supportTicket.findMany(),
        db.coupon.findMany(),
      ]);

    const paidOrders = orders.filter(
      (o) => !["cancelled", "payment_failed", "payment_pending"].includes(o.status)
    );
    const cancelled = orders.filter((o) => o.status === "cancelled");
    const grossSales = sumPaise(paidOrders.map(o=>o.total))/100;
    const refundTotal = sumPaise(refunds.filter(r=>r.status==="completed"&&paidOrders.some(o=>o.id===r.orderId)).map(r=>r.amount))/100;
    const netSales = (paise(grossSales)-paise(refundTotal))/100;

    const settings = await getSettings();
    const availability = await packAvailability(
      products.map((p) => p.id),
      settings.minShelfLifeDays
    );
    const lowStockPacks = products.flatMap((p) =>
      packsOf(p)
        .map((pk) => ({
          product: p.name,
          slug: p.slug,
          pack: pk.label,
          stock: availability.get(`${p.id}:${pk.id}`) ?? 0,
        }))
        .filter((r) => r.stock <= 5)
    );

    const pendingOrders = orders.filter((o) =>
      ["placed", "confirmed", "processing", "ready"].includes(o.status)
    ).length;
    const pendingRefunds = refunds.filter((r) =>
      ["pending", "approved", "processing"].includes(r.status)
    );
    const pendingSettlement = payments
      .filter((p) => ["success","partially_refunded","refunded"].includes(p.status) && !p.reconciled)
      .reduce((s, p) => s + paise(p.amount), 0)/100;
    const paymentExceptions = payments.filter((p) => p.status === "failed").length;

    // sales by month (last 6)
    const monthly = new Map<string, number>();
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthly.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, 0);
    }
    for (const o of paidOrders) {
      const k = `${o.createdAt.getFullYear()}-${String(o.createdAt.getMonth() + 1).padStart(2, "0")}`;
      if (monthly.has(k)) monthly.set(k, (monthly.get(k) ?? 0) + paise(o.total));
    }
    const salesSeries = Array.from(monthly.entries()).map(([month, total]) => ({
      month,
      total:total/100,
    }));

    const statusCounts: Record<string, number> = {};
    for (const o of orders) statusCounts[o.status] = (statusCounts[o.status] ?? 0) + 1;

    const recent = await db.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { items: true },
    });

    return json({
      kpis: {
        grossSales,
        netSales,
        totalOrders: orders.length,
        customers,
        pendingOrders,
        refundAmount: refundTotal,
        activeProducts: products.length,
        lowStockSkus: lowStockPacks.length,
        pendingSettlements: pendingSettlement,
        cancelledOrders: cancelled.length,
        couponUsage: coupons.reduce((s, c) => s + c.usedCount, 0),
      },
      salesSeries,
      statusBreakdown: statusCounts,
      actionRequired: {
        newOrders: orders.filter((o) => o.status === "placed").length,
        lowStock: lowStockPacks.length,
        returnRequests: returns.filter((r) => r.status === "requested").length,
        pendingRefunds: pendingRefunds.length,
        supportTickets: tickets.filter((t) => ["open", "in_progress"].includes(t.status)).length,
        paymentExceptions,
      },
      lowStockList: lowStockPacks.slice(0, 12),
      recentOrders: recent.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        customer: o.customerName,
        city: o.city,
        items: o.items.length,
        total: o.total,
        status: o.status,
        createdAt: o.createdAt,
      })),
    });
  });
}
