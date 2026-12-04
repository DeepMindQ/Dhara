// Refund management (Section 2): approve, process, complete; refund status
// and transaction reference. Finance-role gated (Section 5).
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("refunds", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

    const where: Prisma.RefundWhereInput = {
      ...(status && status !== "all" ? { status } : {}),
    };

    const [total, refunds] = await Promise.all([
      db.refund.count({ where }),
      db.refund.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderNo: true, customerName: true, paymentMethod: true } },
          returnReq: { select: { returnNo: true, type: true } },
        },
      }),
    ]);

    return json({ refunds, total, page, pageSize });
  });
}

const patchSchema = z.object({
  status: z.enum(["approved", "processing", "completed", "failed"]),
  reference: z.string().trim().max(60).optional(),
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("refunds", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Refund id required" }, 400);
    const refund = await db.refund.findUnique({
      where: { id },
      include: { order: true, payment: true },
    });
    if (!refund) return json({ error: "Refund not found" }, 404);
    if (refund.status === "completed")
      return json({ error: "Refund already completed" }, 409);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid refund update" }, 400);
    const input = parsed.data;

    const updated = await db.refund.update({
      where: { id },
      data: {
        status: input.status,
        reference: input.reference ?? refund.reference,
        note: input.note ?? refund.note,
        processedAt: ["completed", "failed"].includes(input.status) ? new Date() : refund.processedAt,
      },
    });

    if (input.status === "completed" && refund.paymentId && refund.payment) {
      const remaining = refund.payment.amount - refund.amount;
      await db.payment.update({
        where: { id: refund.paymentId },
        data: { status: remaining > 0 ? "success" : "refunded" },
      });
    }

    await notify(
      refund.order.userId,
      "refund",
      `Refund ${refund.refundNo} — ${input.status}`,
      input.status === "completed"
        ? `₹${refund.amount} has been refunded${input.reference ? ` (ref ${input.reference})` : ""}. It reaches your account in 2–5 working days.`
        : `Your refund of ₹${refund.amount} is now ${input.status}.`
    );
    await audit(actor, `refund.${input.status}`, "refund", refund.id, {
      before: { status: refund.status },
      after: { status: input.status, reference: input.reference },
    });

    return json({ refund: updated });
  });
}
