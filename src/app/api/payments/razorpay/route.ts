// Razorpay checkout flow: create a gateway order for an existing Dhara
// order and verify the payment callback signature. The webhook receiver
// lives at POST /api/webhooks/razorpay (this file no longer receives
// webhooks). Duplicate prevention and atomic transitions are handled by
// the shared state machine in lib/server/payments.
// In development without Razorpay keys, a clearly-marked SIMULATION mode
// lets the full lifecycle be tested end-to-end (never in production).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import {
  razorpayEnabled,
  createRzpOrder,
  verifyPaymentSignature,
} from "@/lib/server/razorpay";
import { markPaymentCaptured } from "@/lib/server/payments";
import { env } from "@/lib/env";
import { audit } from "@/lib/server/audit";
import { randomBytes } from "node:crypto";
import { z } from "zod";

/** POST /api/payments/razorpay?action=order — create gateway order (or simulated one). */
export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    if (url.searchParams.get("action") !== "order")
      return json({ error: "Unknown action" }, 400);

    const body = z
      .object({ orderId: z.string().min(1) })
      .safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "Order required" }, 400);

    // Payment retry: allow both payment_pending and payment_failed orders.
    const order = await db.order.findFirst({
      where: { id: body.data.orderId, userId: user.id },
      include: { payments: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    if (!["payment_pending", "payment_failed"].includes(order.status))
      return json({ error: "This order is not awaiting payment" }, 409);

    const payment = order.payments.find((p) => p.method === "razorpay");
    if (!payment) return json({ error: "Payment record missing" }, 400);
    if (payment.status === "success")
      return json({ error: "This order is already paid" }, 409);

    // SIMULATION MODE (dev only, no Razorpay keys configured).
    if (!razorpayEnabled()) {
      if (!env.paymentSimulation)
        return json({ error: "Online payments are not configured on this store" }, 503);
      const simOrderId = `sim_${randomBytes(8).toString("hex")}`;
      await db.payment.update({
        where: { id: payment.id },
        data: { gatewayOrderId: simOrderId, status: "pending" },
      });
      return json({
        mode: "simulation",
        gatewayOrderId: simOrderId,
        amountPaise: order.total * 100,
        currency: "INR",
        orderNo: order.orderNo,
        customer: { name: order.customerName, email: order.email, contact: order.phone },
      });
    }

    const rzp = await createRzpOrder(order.total, order.orderNo);
    await db.payment.update({
      where: { id: payment.id },
      data: { gatewayOrderId: rzp.id, status: "pending" },
    });
    await audit(user, "payment.gateway.create", "payment", payment.id, {
      after: { gatewayOrderId: rzp.id, amount: order.total },
    });
    return json({
      mode: "razorpay",
      keyId: env.RAZORPAY_KEY_ID,
      gatewayOrderId: rzp.id,
      amountPaise: rzp.amount,
      currency: rzp.currency,
      orderNo: order.orderNo,
      customer: { name: order.customerName, email: order.email, contact: order.phone },
    });
  });
}

/** PATCH — verify checkout callback (HMAC of order|payment). */
export async function PATCH(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const body = z
      .object({
        razorpay_order_id: z.string().min(6),
        razorpay_payment_id: z.string().min(6),
        razorpay_signature: z.string().min(6),
      })
      .safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "Invalid payment callback" }, 400);

    if (!verifyPaymentSignature(body.data.razorpay_order_id, body.data.razorpay_payment_id, body.data.razorpay_signature))
      return json({ error: "Payment signature verification failed" }, 400);

    const payment = await db.payment.findFirst({
      where: { gatewayOrderId: body.data.razorpay_order_id },
    });
    if (!payment) return json({ error: "Unknown gateway order" }, 404);
    const order = await db.order.findUnique({ where: { id: payment.orderId } });
    if (!order) return json({ error: "Order missing" }, 404);
    if (order.userId !== user.id) return json({ error: "Not your payment" }, 403);

    const result = await markPaymentCaptured({
      gatewayPaymentId: body.data.razorpay_payment_id,
      gatewayOrderId: body.data.razorpay_order_id,
    });
    if (!result.ok) return json({ error: "Payment could not be recorded" }, 400);

    await audit(user, "payment.verify.success", "payment", payment.id, {
      before: { status: payment.status },
      after: { status: "success", paymentId: body.data.razorpay_payment_id },
    });
    if (result.late) return json({error:"Payment recorded after cancellation; contact support for reconciliation"},409);
    return json({ ok: true, already: result.already });
  });
}

/** DELETE is unused — retained hook for future payment cancellation. */
export async function DELETE() {
  return json({ error: "Not supported" }, 405);
}
