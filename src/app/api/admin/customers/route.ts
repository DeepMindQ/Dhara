// Customer management (Section 2): searchable profiles with purchase
// history, activation and blocking.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("customers", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

    const where: Prisma.UserWhereInput = {
      role: "CUSTOMER",
      ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { phone: { contains: q } }] } : {}),
      ...(status === "blocked" ? { isActive: false } : status === "active" ? { isActive: true } : {}),
    };

    const [total, customers] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          isVerified: true,
          deleteRequestAt: true,
          createdAt: true,
          lastLoginAt: true,
        },
      }),
    ]);

    // purchase aggregates per customer (real transactions only)
    const ids = customers.map((c) => c.id);
    const orders = await db.order.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, total: true, status: true, createdAt: true },
    });
    const byCustomer = new Map<string, { orders: number; spent: number; last: Date | null }>();
    for (const o of orders) {
      if (!o.userId || ["cancelled", "payment_failed"].includes(o.status)) continue;
      const agg = byCustomer.get(o.userId) ?? { orders: 0, spent: 0, last: null };
      agg.orders += 1;
      agg.spent += o.total;
      if (!agg.last || o.createdAt > agg.last) agg.last = o.createdAt;
      byCustomer.set(o.userId, agg);
    }

    return json({
      customers: customers.map((c) => ({
        ...c,
        orders: byCustomer.get(c.id)?.orders ?? 0,
        spent: byCustomer.get(c.id)?.spent ?? 0,
        lastOrder: byCustomer.get(c.id)?.last ?? null,
      })),
      total,
      page,
      pageSize,
    });
  });
}

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("customers", "manage");
    const parsed = z
      .object({ id: z.string().min(1), isActive: z.boolean() })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const user = await db.user.findUnique({ where: { id: parsed.data.id } });
    if (!user || user.role !== "CUSTOMER") return json({ error: "Customer not found" }, 404);
    const updated = await db.user.update({
      where: { id: user.id },
      data: { isActive: parsed.data.isActive },
    });
    await audit(actor, parsed.data.isActive ? "customer.unblock" : "customer.block", "user", user.id, {
      before: { isActive: user.isActive },
      after: { isActive: updated.isActive },
    });
    return json({ ok: true });
  });
}
