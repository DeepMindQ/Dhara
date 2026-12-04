// Returns management (Section 2): review, approve or reject return and
// replacement requests. Approval triggers refund creation.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("returns", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

    const where: Prisma.ReturnRequestWhereInput = {
      ...(status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { returnNo: { contains: q } },
              { order: { orderNo: { contains: q } } },
              { user: { name: { contains: q } } },
              { user: { email: { contains: q } } },
            ],
          }
        : {}),
    };

    const [total, requests] = await Promise.all([
      db.returnRequest.count({ where }),
      db.returnRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderNo: true, total: true, customerName: true, city: true } },
          user: { select: { name: true, email: true, phone: true } },
          refunds: true,
        },
      }),
    ]);

    return json({
      requests: requests.map((r) => ({
        ...r,
        photos: r.photos ? JSON.parse(r.photos) : [],
        items: JSON.parse(r.items),
      })),
      total,
      page,
      pageSize,
    });
  });
}

const patchSchema = z.object({
  status: z.enum(["approved", "rejected", "picked_up", "completed", "cancelled"]),
  adminNote: z.string().trim().max(500).optional(),
  createRefund: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("returns", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Return id required" }, 400);
    const request = await db.returnRequest.findUnique({
      where: { id },
      include: { order: true, refunds: true },
    });
    if (!request) return json({ error: "Return not found" }, 404);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;

    if (request.status === "rejected" && input.status !== "cancelled")
      return json({ error: "This request was already rejected" }, 409);

    await db.returnRequest.update({
      where: { id },
      data: {
        status: input.status,
        adminNote: input.adminNote ?? request.adminNote,
        processedAt: ["approved", "rejected", "completed"].includes(input.status)
          ? new Date()
          : request.processedAt,
      },
    });

    // replacement closes the loop on delivery; returns create a refund row
    let refund: { refundNo: string } | null = null;
    if (
      (input.status === "completed" || (input.status === "approved" && input.createRefund !== false)) &&
      request.type === "return" &&
      !request.refunds.length &&
      request.refundable > 0
    ) {
      const payment = await db.payment.findFirst({
        where: { orderId: request.orderId, status: "success" },
      });
      const refundNo = `RFD-${Date.now().toString(36).toUpperCase().slice(-6)}`;
      refund = await db.refund.create({
        data: {
          refundNo,
          paymentId: payment?.id ?? null,
          returnId: request.id,
          orderId: request.orderId,
          amount: request.refundable,
          status: "pending",
          method: payment ? "original" : "upi",
        },
      });
    }

    if (input.status === "completed" && request.type === "return") {
      await db.order.update({
        where: { id: request.orderId },
        data: { status: "returned" },
      });
    }

    await notify(
      request.userId,
      "return",
      `Return ${request.returnNo} — ${input.status}`,
      input.adminNote || `Your ${request.type} request is now ${input.status}.`
    );
    await audit(actor, `return.${input.status}`, "return", request.id, {
      before: { status: request.status },
      after: { status: input.status, note: input.adminNote },
    });

    return json({ ok: true, refund });
  });
}
