// Razorpay integration. Server-side order creation, payment verification
// (HMAC), webhook signature checks, real refunds and payment fee/GST
// settlement sync — all via the Razorpay REST API (no SDK dependency).
// Activates the moment RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are set.
// Use TEST keys (rzp_test_*) until go-live. All amounts are rupee-integers;
// the gateway works in paise.
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export const razorpayEnabled = () => env.razorpayEnabled;

const authHeader = () =>
  `Basic ${Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64")}`;

export type RzpOrder = { id: string; amount: number; currency: string };

/** Creates a gateway order via the Razorpay REST API. */
export async function createRzpOrder(
  amountRupees: number,
  receipt: string
): Promise<RzpOrder> {
  if (!razorpayEnabled()) throw new Error("Razorpay is not configured");
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader() },
    body: JSON.stringify({
      amount: amountRupees * 100,
      currency: "INR",
      receipt,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Razorpay order failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as RzpOrder;
}

export type RzpPaymentEntity = {
  id: string;
  order_id?: string;
  amount: number; // paise
  currency: string;
  status: string;
  method?: string;
  fee?: number; // paise, processing charges
  tax?: number; // paise, GST on charges
  error_description?: string;
  created_at?: number;
};

/** Fetches a payment (fee/tax/status) — used for reconciliation sync. */
export async function fetchRzpPayment(gatewayPaymentId: string): Promise<RzpPaymentEntity> {
  if (!razorpayEnabled()) throw new Error("Razorpay is not configured");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${gatewayPaymentId}`, {
    headers: { authorization: authHeader() },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Razorpay payment fetch failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as RzpPaymentEntity;
}

export type RzpRefund = { id: string; amount: number; currency: string; status: string; payment_id: string };

/**
 * Executes a REAL refund against the gateway (full when amountRupees is
 * omitted, partial otherwise). Returns the gateway refund (rfnd_xxx).
 */
export async function createRzpRefund(
  gatewayPaymentId: string,
  amountRupees?: number,
  speed: "normal" | "optimum" = "normal"
): Promise<RzpRefund> {
  if (!razorpayEnabled()) throw new Error("Razorpay is not configured");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${gatewayPaymentId}/refund`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader() },
    body: JSON.stringify({
      ...(amountRupees ? { amount: amountRupees * 100 } : {}),
      speed,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Razorpay refund failed: ${res.status} ${text.slice(0, 300)}`);
  }
  return (await res.json()) as RzpRefund;
}

const safeEqual = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

/** Verifies checkout callback signature: HMAC(order_id|payment_id, secret). */
export function verifyPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string
): boolean {
  if (!razorpayEnabled()) return false;
  const expected = createHmac("sha256", env.RAZORPAY_KEY_SECRET!)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  return safeEqual(expected, signature);
}

/** Verifies webhook signature: HMAC(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string): boolean {
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}
