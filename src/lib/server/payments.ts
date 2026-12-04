// Payment state machine shared by checkout verification, webhooks and the
// dev simulation endpoint. Every transition runs in ONE atomic database
// transaction, is idempotent (replaying a captured webhook changes nothing)
// and emits notifications + transactional emails only AFTER commit.
import { db } from "@/lib/db";
import { nextInvoiceNo } from "./orders";
import { notify } from "./notify";
import { sendTemplateEmail } from "./email";
import { env } from "@/lib/env";

export type CaptureResult =
  | { ok: true; already: boolean; orderId: string; orderNo: string; total: number }
  | { ok: false; reason: string };

/**
 * Marks a gateway payment captured: payment → success, order → placed with
 * a tax invoice, notification + payment confirmation email after commit.
 * Safe to call multiple times (webhook + checkout race).
 */
export async function markPaymentCaptured(opts: {
  gatewayPaymentId: string;
  gatewayOrderId?: string;
  method?: string;
  rawPayload?: unknown;
}): Promise<CaptureResult> {
  const { gatewayPaymentId, method, rawPayload } = opts;

  const result = await db.$transaction(async (tx) => {
    let payment = await tx.payment.findUnique({ where: { gatewayPaymentId } });
    if (!payment && opts.gatewayOrderId) {
      payment = await tx.payment.findFirst({ where: { gatewayOrderId: opts.gatewayOrderId } });
    }
    if (!payment) return { ok: false as const, reason: "unknown_payment" };

    if (payment.status === "success") {
      const order = await tx.order.findUnique({ where: { id: payment.orderId } });
      return {
        ok: true as const,
        already: true,
        orderId: payment.orderId,
        orderNo: order?.orderNo ?? "",
        total: payment.amount,
      };
    }

    const order = await tx.order.findUnique({ where: { id: payment.orderId } });
    if (!order) return { ok: false as const, reason: "unknown_order" };

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "success",
        method: method ?? payment.method,
        gatewayPaymentId,
        rawPayload: rawPayload ? JSON.stringify(rawPayload).slice(0, 8000) : payment.rawPayload,
        failureReason: null,
      },
    });

    if (["payment_pending", "payment_failed"].includes(order.status)) {
      const invoiceNo = order.invoiceNo ?? (await nextInvoiceNo(tx));
      await tx.order.update({
        where: { id: order.id },
        data: { status: "placed", invoiceNo, invoiceAt: new Date() },
      });
    }

    return { ok: true as const, already: false, orderId: order.id, orderNo: order.orderNo, total: payment.amount };
  });

  if (result.ok && !result.already) {
    const order = await db.order.findUnique({
      where: { id: result.orderId },
      include: { items: true },
    });
    await notify(order?.userId, "order", `Payment received for ${result.orderNo}`,
      `Your payment of ₹${result.total} is confirmed. Order ${result.orderNo} is now being processed.`);
    if (order) {
      void sendTemplateEmail(order.email ?? null, "payment_confirmed", {
        name: order.customerName,
        orderNo: order.orderNo,
        total: `₹${result.total}`,
        invoiceNo: order.invoiceNo ?? "—",
        eta: order.expectedDelivery?.toDateString() ?? "3–5 business days",
      }).catch(() => undefined);
    }
  }
  return result;
}

export type FailResult = { ok: boolean; already?: boolean; reason?: string };

/** Marks a gateway payment failed; the order stays retryable (payment_failed). */
export async function markPaymentFailed(opts: {
  gatewayPaymentId: string;
  gatewayOrderId?: string;
  reason?: string;
  rawPayload?: unknown;
}): Promise<FailResult> {
  const { gatewayPaymentId, reason, rawPayload } = opts;
  const result = await db.$transaction(async (tx) => {
    let payment = await tx.payment.findUnique({ where: { gatewayPaymentId } });
    if (!payment && opts.gatewayOrderId) {
      payment = await tx.payment.findFirst({ where: { gatewayOrderId: opts.gatewayOrderId } });
    }
    if (!payment) return { ok: false, reason: "unknown_payment" };
    if (payment.status === "success") return { ok: true, already: true };
    if (payment.status === "failed") return { ok: true, already: true };

    const order = await tx.order.findUnique({ where: { id: payment.orderId } });
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "failed",
        gatewayPaymentId,
        failureReason: (reason ?? "Payment failed at the gateway").slice(0, 300),
        rawPayload: rawPayload ? JSON.stringify(rawPayload).slice(0, 8000) : payment.rawPayload,
      },
    });
    if (order && order.status === "payment_pending") {
      await tx.order.update({ where: { id: order.id }, data: { status: "payment_failed" } });
    }
    return { ok: true, already: false };
  });

  if (result.ok && !result.already) {
    const payment = await db.payment.findUnique({ where: { gatewayPaymentId } });
    if (payment) {
      const order = await db.order.findUnique({ where: { id: payment.orderId } });
      await notify(
        order?.userId,
        "system",
        `Payment failed for ${order?.orderNo ?? "your order"}`,
        `${reason ?? "The payment was not completed."} You can retry the payment from your order history.`
      );
    }
  }
  return result;
}

/**
 * Abandons stale payment_pending orders (cancellation of un-paid
 * reservations) and releases their batch stock. Returns the count.
 */
export async function sweepAbandonedPayments(maxAgeMinutes = 30): Promise<number> {
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000);
  const stale = await db.order.findMany({
    where: {
      status: { in: ["payment_pending", "payment_failed"] },
      createdAt: { lt: cutoff },
    },
    include: { items: true, payments: true },
    take: 100,
  });
  let count = 0;
  for (const order of stale) {
    await db.$transaction(async (tx) => {
      // Re-check inside the transaction — a capture may have raced in.
      const fresh = await tx.order.findUnique({ where: { id: order.id } });
      if (!fresh || !["payment_pending", "payment_failed"].includes(fresh.status)) return;
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: "cancelled",
          cancelledAt: new Date(),
          cancelReason: "Payment not completed in time",
        },
      });
      for (const p of order.payments) {
        if (["created", "pending"].includes(p.status)) {
          await tx.payment.update({
            where: { id: p.id },
            data: { status: "failed", failureReason: "Abandoned — no payment in 30 minutes" },
          });
        }
      }
      // Release batch reservations (atomic per item).
      for (const item of order.items) {
        if (item.batchId && item.qty > 0) {
          await tx.productBatch
            .update({ where: { id: item.batchId }, data: { qty: { increment: item.qty } } })
            .catch(() => undefined);
        }
      }
      count++;
    });
  }
  return count;
}

/** True when the payment gateway runs in simulated mode (dev only). */
export const paymentSimulationActive = () => env.paymentSimulation;
