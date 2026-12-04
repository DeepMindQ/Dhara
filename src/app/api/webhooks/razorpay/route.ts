// Razorpay webhook receiver — POST /api/webhooks/razorpay
// (configure this exact URL + secret in the Razorpay dashboard).
// Guarantees:
//   • signature verification over the RAW body (HMAC-SHA256, webhook secret)
//   • idempotency: the event id is the WebhookEvent primary key, so a
//     duplicate delivery can never double-apply a state change
//   • atomic database transitions via lib/server/payments
//   • handled events: payment.captured, payment.failed, order.paid,
//     refund.processed; everything else is recorded for forensics
import { db } from "@/lib/db";
import { createHash } from "node:crypto";
import { verifyWebhookSignature } from "@/lib/server/razorpay";
import { markPaymentCaptured, markPaymentFailed } from "@/lib/server/payments";
import { env } from "@/lib/env";

type RzpWebhook = {
  id?: string;
  event: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; method?: string; error_description?: string } };
    refund?: { entity?: { id?: string; payment_id?: string; amount?: number; status?: string; notes?: Record<string, string> } };
  };
};

export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";

  if (!env.razorpayWebhookConfigured)
    return Response.json({ error: "Webhook secret not configured" }, { status: 503 });
  if (!verifyWebhookSignature(raw, signature))
    return Response.json({ error: "Invalid webhook signature" }, { status: 400 });

  let event: RzpWebhook;
  try {
    event = JSON.parse(raw) as RzpWebhook;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Stable id: Razorpay's evt id, or a content hash as fallback.
  const eventId = event.id ?? createHash("sha256").update(raw).digest("hex").slice(0, 40);

  // Idempotency gate — inserting the event id first means a replayed
  // webhook is rejected by the primary key before any state change.
  try {
    await db.webhookEvent.create({
      data: { id: eventId, type: event.event ?? "unknown", payload: raw.slice(0, 8000) },
    });
  } catch {
    // Duplicate delivery — already processed (or being processed).
    await db.webhookEvent
      .update({ where: { id: eventId }, data: { status: "duplicate" } })
      .catch(() => undefined);
    return Response.json({ ok: true, duplicate: true });
  }

  try {
    const paymentEntity = event.payload?.payment?.entity;
    const refundEntity = event.payload?.refund?.entity;

    switch (event.event) {
      case "payment.captured":
      case "order.paid": {
        if (paymentEntity?.id && paymentEntity.order_id) {
          const result = await markPaymentCaptured({
            gatewayPaymentId: paymentEntity.id,
            gatewayOrderId: paymentEntity.order_id,
            method: paymentEntity.method,
            rawPayload: paymentEntity,
          });
          if (!result.ok && result.reason === "unknown_payment") {
            // Payment row not linked yet (webhook raced the checkout):
            // link via gateway order id then retry once.
            const payment = await db.payment.findFirst({
              where: { gatewayOrderId: paymentEntity.order_id },
            });
            if (payment) {
              await db.payment.update({
                where: { id: payment.id },
                data: { gatewayPaymentId: paymentEntity.id },
              });
              await markPaymentCaptured({
                gatewayPaymentId: paymentEntity.id,
                method: paymentEntity.method,
                rawPayload: paymentEntity,
              });
            }
          }
        }
        break;
      }
      case "payment.failed": {
        if (paymentEntity?.id && paymentEntity.order_id) {
          await markPaymentFailed({
            gatewayPaymentId: paymentEntity.id,
            gatewayOrderId: paymentEntity.order_id,
            reason: paymentEntity.error_description ?? "Payment failed at the gateway",
            rawPayload: paymentEntity,
          });
        }
        break;
      }
      case "refund.processed": {
        if (refundEntity?.id && refundEntity.payment_id) {
          const gatewayPaymentId = refundEntity.payment_id;
          const payment = await db.payment.findUnique({ where: { gatewayPaymentId } });
          if (payment) {
            await db.$transaction(async (tx) => {
              await tx.refund.updateMany({
                where: { gatewayRefundId: refundEntity.id },
                data: { status: "completed", processedAt: new Date(), reference: refundEntity.id },
              });
              const refunds = await tx.refund.findMany({
                where: { paymentId: payment.id, status: "completed" },
              });
              const refundedTotal = refunds.reduce((n, r) => n + r.amount, 0);
              await tx.payment.update({
                where: { id: payment.id },
                data: {
                  status:
                    refundedTotal >= payment.amount ? "refunded" : "partially_refunded",
                },
              });
            });
          }
        }
        break;
      }
      default:
        // recorded only
        break;
    }

    await db.webhookEvent.update({
      where: { id: eventId },
      data: { status: "processed", processedAt: new Date() },
    });
    return Response.json({ ok: true });
  } catch (e) {
    await db.webhookEvent
      .update({ where: { id: eventId }, data: { status: "error", error: String(e).slice(0, 500) } })
      .catch(() => undefined);
    // 500 → Razorpay retries the event later.
    return Response.json({ error: "Processing failed" }, { status: 500 });
  }
}
