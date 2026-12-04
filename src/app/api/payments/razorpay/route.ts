// Razorpay checkout flow (Section 4): create a gateway order for an
// existing Dhara order, verify the payment callback signature, and receive
// webhooks. Duplicate prevention: a payment row flips to success exactly
// once; webhook and verify both converge on the same guard.
import { db } from "@/lib/db";
import { json, guarded, requireUser, getSessionUser } from "@/lib/server/auth";
import {
  razorpayEnabled,
  createRzpOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/lib/server/razorpay";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { nextInvoiceNo } from "@/lib/server/orders";
import { z } from "zod";

/** POST /api/payments/razorpay/order — create gateway order. */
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

    const order = await db.order.findFirst({
      where: { id: body.data.orderId, userId: user.id },
      include: { payments: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    if (order.status !== "payment_pending")
      return json({ error: "This order is not awaiting payment" }, 409);

    const payment = order.payments.find((p) => p.method === "razorpay");
    if (!payment) return json({ error: "Payment record missing" }, 400);
    if (payment.status === "success")
      return json({ error: "This order is already paid" }, 409);

    if (!razorpayEnabled())
      return json({ error: "Online payments are not configured on this store" }, 503);

    const rzp = await createRzpOrder(order.total, order.orderNo);
    await db.payment.update({
      where: { id: payment.id },
      data: { gatewayOrderId: rzp.id, status: "pending" },
    });
    await audit(user, "payment.gateway.create", "payment", payment.id, {
      after: { gatewayOrderId: rzp.id, amount: order.total },
    });
    return json({
      keyId: process.env.RAZORPAY_KEY_ID,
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
      include: { order: true },
    });
    if (!payment) return json({ error: "Unknown gateway order" }, 404);
    if (payment.order.userId !== user.id) return json({ error: "Not your payment" }, 403);
    if (payment.status === "success") return json({ ok: true, already: true }); // duplicate prevention

    const order = await db.order.findUnique({ where: { id: payment.orderId } });
    if (!order) return json({ error: "Order missing" }, 404);

    await db.payment.update({
      where: { id: payment.id },
      data: {
        gatewayPaymentId: body.data.razorpay_payment_id,
        status: "success",
        netSettlement: payment.amount, // gateway charges reconciled later
      },
    });

    const invoiceNo = order.invoiceNo ?? (await nextInvoiceNo());
    await db.order.update({
      where: { id: order.id },
      data: { status: "placed", invoiceNo, invoiceAt: new Date() },
    });

    await notify(
      user.id,
      "order",
      `Payment received for ${order.orderNo}`,
      `₹${payment.amount} paid successfully. Invoice ${invoiceNo}.`
    );
    await audit(user, "payment.verify.success", "payment", payment.id, {
      before: { status: payment.status },
      after: { status: "success", paymentId: body.data.razorpay_payment_id },
    });
    return json({ ok: true });
  });
}

/** PUT — webhook receiver (payment.captured / payment.failed). */
export async function PUT(req: Request) {
  return guarded(async () => {
    const raw = await req.text();
    const signature = req.headers.get("x-razorpay-signature") ?? "";
    if (!verifyWebhookSignature(raw, signature))
      return json({ error: "Invalid webhook signature" }, 400);

    const event = JSON.parse(raw) as {
      event: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; error_description?: string } } };
    };
    const entity = event.payload?.payment?.entity;
    if (event.event === "payment.captured" && entity?.order_id) {
      const payment = await db.payment.findFirst({
        where: { gatewayOrderId: entity.order_id },
        include: { order: true },
      });
      if (payment && payment.status !== "success") {
        const order = payment.order;
        const invoiceNo = order.invoiceNo ?? (await nextInvoiceNo());
        await db.payment.update({
          where: { id: payment.id },
          data: { gatewayPaymentId: entity.id, status: "success" },
        });
        await db.order.update({
          where: { id: order.id },
          data: { status: "placed", invoiceNo, invoiceAt: new Date() },
        });
        await notify(order.userId, "order", `Payment received for ${order.orderNo}`, `₹${payment.amount} paid.`);
        await audit(null, "payment.webhook.captured", "payment", payment.id);
      }
    } else if (event.event === "payment.failed" && entity?.order_id) {
      const payment = await db.payment.findFirst({
        where: { gatewayOrderId: entity.order_id },
        include: { order: true },
      });
      if (payment && payment.status !== "success") {
        await db.payment.update({
          where: { id: payment.id },
          data: { status: "failed", failureReason: entity.error_description ?? "payment failed" },
        });
        await db.order.update({
          where: { id: payment.orderId },
          data: { status: "payment_failed" },
        });
        await notify(payment.order.userId, "system", `Payment failed for ${payment.order.orderNo}`, "You can retry the payment from your orders.");
        await audit(null, "payment.webhook.failed", "payment", payment.id);
      }
    }
    void getSessionUser;
    return json({ ok: true });
  });
}
