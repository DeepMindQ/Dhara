// Payment state machine shared by checkout verification, webhooks and the
// dev simulation endpoint. Every transition runs in ONE atomic database
// transaction, is idempotent (replaying a captured webhook changes nothing)
// and emits notifications + transactional emails only AFTER commit.
import { db } from "@/lib/db";
import { nextInvoiceNo } from "./orders";
import { cancelUnpaidOrder } from "./cancellation";
import { notify } from "./notify";
import { queueBusinessEmail } from "./outbox";
import { env } from "@/lib/env";
import { captureMatches, rupeesToPaise } from "./razorpay";

export type CaptureResult =
  | { ok: true; already: boolean; late?: boolean; orderId: string; orderNo: string; total: number }
  | { ok: false; reason: string };

/**
 * Marks a gateway payment captured: payment → success, order → placed with
 * a tax invoice, notification + payment confirmation email after commit.
 * Safe to call multiple times (webhook + checkout race).
 */
export async function markPaymentCaptured(opts: {
  gatewayPaymentId: string;
  gatewayOrderId: string;
  evidence: unknown;
  method?: string;
  rawPayload?: unknown;
}): Promise<CaptureResult> {
  const { gatewayPaymentId, rawPayload } = opts;

  const result = await db.$transaction(async (tx) => {
    let payment = await tx.payment.findUnique({ where: { gatewayPaymentId } });
    if (!payment && opts.gatewayOrderId) {
      payment = await tx.payment.findFirst({ where: { gatewayOrderId: opts.gatewayOrderId } });
    }
    if (!payment) return { ok: false as const, reason: "unknown_payment" };
    // Lock the order first, in the same order as cancellation and expiry.
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
    payment = await tx.payment.findUnique({where:{id:payment.id}});
    if (!payment || (opts.gatewayOrderId && payment.gatewayOrderId !== opts.gatewayOrderId)) return {ok:false as const,reason:"unknown_payment"};
    if (payment.gateway !== "razorpay" || !captureMatches(opts.evidence,{paymentId:gatewayPaymentId,orderId:opts.gatewayOrderId,amountPaise:rupeesToPaise(payment.amount)})) return {ok:false as const,reason:"capture_evidence_mismatch"};
    if (["success","refunded","partially_refunded"].includes(payment.status) && payment.gatewayPaymentId !== gatewayPaymentId)
      return {ok:false as const,reason:"additional_capture_requires_reconciliation"};


    if (["success","refunded","partially_refunded"].includes(payment.status)) {
      const order = await tx.order.findUnique({ where: { id: payment.orderId } });
      return {
        ok: true as const,
        already: true,
        late: order?.status === "cancelled",
        orderId: payment.orderId,
        orderNo: order?.orderNo ?? "",
        total: payment.amount,
      };
    }

    const order = await tx.order.findUnique({ where: { id: payment.orderId } });
    if (!order) return { ok: false as const, reason: "unknown_order" };
    if (order.total !== payment.amount || order.paymentMethod !== "razorpay") return {ok:false as const,reason:"order_amount_mismatch"};

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "success",
        collectedAt:new Date(),
        method: payment.method,
        gatewayPaymentId,
        rawPayload: rawPayload ? JSON.stringify(rawPayload).slice(0, 8000) : payment.rawPayload,
        failureReason: order.status === "cancelled" ? "Late capture after cancellation — finance reconciliation required" : null,
      },
    });

    if (["payment_pending", "payment_failed"].includes(order.status)) {
      const invoiceNo = order.invoiceNo ?? (await nextInvoiceNo(tx));
      await tx.order.update({
        where: { id: order.id },
        data: { status: "placed", invoiceNo, invoiceAt: new Date() },
      });
      await tx.orderEvent.create({data:{orderId:order.id,kind:"payment",status:"placed",actorName:"Payment gateway"}});
      await queueBusinessEmail(tx,"payment:"+payment.id,order.email,"payment_confirmed",{name:order.customerName,orderNo:order.orderNo,total:`₹${payment.amount}`,invoiceNo,eta:order.expectedDelivery?.toDateString()??"3–5 business days"});
    }

    return { ok: true as const, already: false, late: order.status === "cancelled", orderId: order.id, orderNo: order.orderNo, total: payment.amount };
  });

  if (result.ok && !result.already && result.late) {
    const order = await db.order.findUnique({where:{id:result.orderId}});
    await notify(order?.userId,"system",`Payment received after cancellation: ${result.orderNo}`,"Your order remains cancelled. The store must reconcile the payment; contact support.");
  }
  if (result.ok && !result.already && !result.late) {
    const order = await db.order.findUnique({
      where: { id: result.orderId },
      include: { items: true },
    });
    await notify(order?.userId, "order", `Payment received for ${result.orderNo}`,
      `Your payment of ₹${result.total} is confirmed. Order ${result.orderNo} is now being processed.`);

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
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
    payment = await tx.payment.findUnique({where:{id:payment.id}});
    if (!payment || (opts.gatewayOrderId && payment.gatewayOrderId !== opts.gatewayOrderId)) return {ok:false,reason:"unknown_payment"};
    if (["success","refunded","partially_refunded"].includes(payment.status)) return { ok: true, already: true };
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
      await tx.orderEvent.create({data:{orderId:order.id,kind:"payment",status:"payment_failed",actorName:"Payment gateway"}});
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
    if (await cancelUnpaidOrder(order.id,"Payment not completed in time",["payment_pending","payment_failed"])) count++;
  }
  return count;
}

/** True when the payment gateway runs in simulated mode (dev only). */
export const paymentSimulationActive = () => env.paymentSimulation;
