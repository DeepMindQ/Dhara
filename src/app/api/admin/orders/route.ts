// Order management list (Section 2): search, filter, sort, paginate.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { ORDER_STATUSES } from "@/lib/server/orders";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("orders", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const sort = url.searchParams.get("sort") ?? "createdAt";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

    const where: Prisma.OrderWhereInput = {
      ...(q
        ? {
            OR: [
              { orderNo: { contains: q } },
              { customerName: { contains: q } },
              { phone: { contains: q } },
              { email: { contains: q } },
              { city: { contains: q } },
              { invoiceNo: { contains: q } },
            ],
          }
        : {}),
      ...(status && status !== "all" ? { status } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59`) } : {}),
            },
          }
        : {}),
    };

    const [total, orders] = await Promise.all([
      db.order.count({ where }),
      db.order.findMany({
        where,
        orderBy: sort.startsWith("-") ? { [sort.slice(1)]: "desc" } : { [sort]: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          items: { select: { name: true, packLabel: true, qty: true } },
          payments: { select: { method: true, status: true, gatewayPaymentId: true } },
          returnRequests: { select: { returnNo: true, status: true } },
        },
      }),
    ]);

    return json({
      orders,
      total,
      page,
      pageSize,
      statuses: ORDER_STATUSES,
    });
  });
}
