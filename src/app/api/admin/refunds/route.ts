// Refund management: approve, process (REAL Razorpay refund execution for
// gateway payments; manual UTR flow for COD/bank refunds), complete.
// Gateway refunds are confirmed by the refund.processed webhook; manual
// completion remains possible as a fallback. Finance-role gated.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { notify } from "@/lib/server/notify";
import { sendTemplateEmail } from "@/lib/server/email";
import { createRzpRefund, razorpayEnabled } from "@/lib/server/razorpay";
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
          order: { select: { orderNo: true, customerName: true, paymentMethod: true, email: true, userId: true } },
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

    let gatewayRefundId = refund.gatewayRefundId;
    let gateway = refund.gateway;
    let error: string | undefined;

    // "processing" on a Razorpay payment EXECUTES the gateway refund.
    if (
      input.status === "processing" &&
      refund.payment &&
      refund.payment.gateway === "razorpay" &&
      refund.payment.gatewayPaymentId &&
      !refund.payment.gatewayPaymentId.startsWith("sim_") &&
      !gatewayRefundId
    ) {
      if (!razorpayEnabled()) {
        return json({ error: "Razorpay is not configured — cannot execute this gateway refund" }, 503);
      }
      try {
        const rzpRefund = await createRzpRefund(refund.payment.gatewayPaymentId, refund.amount);
        gatewayRefundId = rzpRefund.id;
        gateway = "razorpay";
      } catch (e) {
        error = (e as Error).message;
        const failed = await db.refund.update({
          where: { id },
          data: { status: "failed", note: `Gateway refund failed: ${error.slice(0, 200)}` },
        });
        await audit(actor, "refund.gateway_failed", "refund", refund.id, {
          after: { error: error.slice(0, 300) },
        });
        return json({ error: `Gateway refund failed: ${error}`, refund: failed }, 502);
      }
    }

    const updated = await db.refund.update({
      where: { id },
      data: {
        status: input.status,
        ...(gatewayRefundId ? { gatewayRefundId } : {}),
        ...(gateway ? { gateway } : {}),
        reference: input.reference ?? gatewayRefundId ?? refund.reference,
        note: input.note ?? refund.note,
        processedAt: ["completed", "failed"].includes(input.status) ? new Date() : refund.processedAt,
      },
    });

    // Recompute the payment ledger state from all completed refunds.
    if (input.status === "completed" && refund.paymentId) {
      await db.$transaction(async (tx) => {
        const completed = await tx.refund.findMany({
          where: { paymentId: refund.paymentId!, status: "completed" },
        });
        const refundedTotal = completed.reduce((n, r) => n + r.amount, 0);
        const payment = await tx.payment.findUnique({ where: { id: refund.paymentId! } });
        if (payment) {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status:
                refundedTotal >= payment.amount
                  ? "refunded"
                  : refundedTotal > 0
                    ? "partially_refunded"
                    : payment.status,
            },
          });
        }
      });
    }

    await notify(
      refund.order.userId,
      "refund",
      `Refund ${refund.refundNo} — ${input.status}`,
      input.status === "completed"
        ? `₹${refund.amount} has been refunded${updated.reference ? ` (ref ${updated.reference})` : ""}. It reaches your account in 2–5 working days.`
        : `Your refund of ₹${refund.amount} is now ${input.status}.`
    );
    if (input.status === "completed") {
      void sendTemplateEmail(refund.order.email, "refund_processed", {
        name: refund.order.customerName,
        amount: `₹${refund.amount}`,
        orderNo: refund.order.orderNo,
        status: "processed",
        reference: updated.reference ?? "—",
      }).catch(() => undefined);
    }
    await audit(actor, `refund.${input.status}`, "refund", refund.id, {
      before: { status: refund.status },
      after: {
        status: input.status,
        reference: updated.reference,
        gatewayRefundId: gatewayRefundId ?? null,
      },
    });

    return json({ refund: updated });
  });
}
