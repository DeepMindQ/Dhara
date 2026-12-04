// Razorpay integration. Server-side order creation, payment verification
// (HMAC), webhook signature checks, real refunds and payment fee/GST
// settlement sync — all via the Razorpay REST API (no SDK dependency).
// Explicit activation mode required; credentials alone never enable payments.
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
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      amount: rupeesToPaise(amountRupees),
      currency: "INR",
      receipt,
    }),
  });
  if (!res.ok) {
    throw new Error(`Razorpay order failed: ${res.status}`);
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
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}`, {
    headers: { authorization: authHeader() },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    throw new Error(`Razorpay payment fetch failed: ${res.status}`);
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
  speed: "normal" | "optimum" = "normal",
  idempotencyKey?: string
): Promise<RzpRefund> {
  if (!razorpayEnabled()) throw new Error("Razorpay is not configured");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: authHeader(), ...(idempotencyKey ? {"X-Refund-Idempotency":idempotencyKey} : {}) },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      ...(amountRupees ? { amount: rupeesToPaise(amountRupees) } : {}),
      speed,
      ...(idempotencyKey ? {receipt:idempotencyKey} : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`Razorpay refund failed: ${res.status}`);
  }
  return (await res.json()) as RzpRefund;
}

const safeEqual = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
};

/** Pure signature primitive — explicit key for deterministic offline fixtures. */
export function verifyHmac(message:string,signature:string,secret:string|undefined):boolean {
  if (!secret || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEqual(createHmac("sha256",secret).update(message).digest("hex"),signature);
}
export function verifyPaymentSignature(orderId:string,paymentId:string,signature:string):boolean {
  return razorpayEnabled() && verifyHmac(orderId+"|"+paymentId,signature,env.RAZORPAY_KEY_SECRET);
}
export function verifyWebhookSignature(raw:string,signature:string):boolean {
  return verifyHmac(raw,signature,env.RAZORPAY_WEBHOOK_SECRET);
}
export function rupeesToPaise(amount:number):number {
  if (!Number.isSafeInteger(amount) || amount<=0 || !Number.isSafeInteger(amount*100)) throw new Error("Invalid whole-rupee gateway amount");
  return amount*100;
}
export function captureMatches(entity:unknown,expected:{paymentId:string;orderId:string;amountPaise:number}):entity is RzpPaymentEntity {
  if (!entity || typeof entity!=="object") return false;
  const p=entity as Partial<RzpPaymentEntity>;
  return p.id===expected.paymentId && p.order_id===expected.orderId && p.status==="captured" &&
    p.currency==="INR" && Number.isSafeInteger(p.amount) && p.amount===expected.amountPaise && expected.amountPaise>0;
}
