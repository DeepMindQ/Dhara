// Order lifecycle: canonical statuses, allowed transitions, numbering,
// stock-aware pack helpers and coupon validation. Shared by the buyer
// checkout API and every admin management route (Section 3).
import { db } from "@/lib/db";
import { getSettings } from "./settings";

/* ——— lifecycle ——— */

export const ORDER_STATUSES = [
  "payment_pending",
  "placed",
  "confirmed",
  "processing",
  "ready",
  "shipped",
  "out_for_delivery",
  "delivered",
  // exceptions
  "payment_failed",
  "cancelled",
  "delivery_failed",
  "returned_to_origin",
  "partially_delivered",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PIPELINE: OrderStatus[] = [
  "placed",
  "confirmed",
  "processing",
  "ready",
  "shipped",
  "out_for_delivery",
  "delivered",
];

/** Admin transition table (buyers get a smaller set — see buyerCancelEligible). */
export const TRANSITIONS: Record<string, OrderStatus[]> = {
  payment_pending: ["placed", "payment_failed", "cancelled"],
  payment_failed: ["payment_pending", "cancelled"],
  placed: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["ready", "cancelled"],
  ready: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivery_failed", "returned_to_origin"],
  out_for_delivery: ["delivered", "delivery_failed", "returned_to_origin", "partially_delivered"],
  delivered: ["returned"],
  partially_delivered: ["delivered", "returned"],
  delivery_failed: ["out_for_delivery", "returned_to_origin", "cancelled"],
  returned_to_origin: ["out_for_delivery", "cancelled"],
  cancelled: [],
  returned: [],
};

export function canTransition(from: string, to: string): boolean {
  return (TRANSITIONS[from] ?? []).includes(to as OrderStatus);
}

/** Buyers may cancel until the parcel ships; returns only after delivery. */
export const buyerCancelEligible = (status: string) =>
  ["placed", "confirmed", "processing", "payment_pending"].includes(status);

export const buyerReturnEligible = (status: string, deliveredAt?: Date | null) => {
  if (status !== "delivered") return false;
  if (!deliveredAt) return true;
  const windowDays = 7; // mirrored from settings.returnWindowDays
  return Date.now() - deliveredAt.getTime() <= windowDays * 86400 * 1000;
};

export const STATUS_LABEL: Record<string, string> = {
  payment_pending: "Payment pending",
  placed: "Placed",
  confirmed: "Confirmed",
  processing: "Processing & packing",
  ready: "Ready for dispatch",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  payment_failed: "Payment failed",
  cancelled: "Cancelled",
  delivery_failed: "Delivery failed",
  returned_to_origin: "Returned to origin",
  partially_delivered: "Partially delivered",
  returned: "Returned",
};

/* ——— numbering ——— */

export function orderNo(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, "0");
  return `DHN-${stamp}${rand}`;
}

const b36 = (n: number) => n.toString(36).toUpperCase().padStart(4, "0");

export async function nextInvoiceNo(): Promise<string> {
  const count = await db.order.count({ where: { invoiceNo: { not: null } } });
  return `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${b36(count + 1)}`;
}

/* ——— packs & stock ——— */

export type PackRow = {
  id: string;
  label: string;
  sub?: string;
  price: number;
  perUnit?: string;
  save?: number;
  sku?: string;
  mrp?: number;
  stock?: number;
};

export const packsOf = (product: { packs: string }): PackRow[] => {
  try {
    return JSON.parse(product.packs) as PackRow[];
  } catch {
    return [];
  }
};

export const lowStockPacks = (product: { packs: string }) =>
  packsOf(product).filter((p) => typeof p.stock === "number" && p.stock <= 5);

/** Decrements pack stock for each line; throws with a readable message when
    stock is insufficient (real-time inventory validation, Section 8). */
export async function reserveStock(
  lines: { productId: string; packId: string; qty: number }[]
): Promise<void> {
  for (const line of lines) {
    const product = await db.product.findFirst({
      where: { OR: [{ id: line.productId }, { slug: line.productId }] },
    });
    if (!product) throw new Error(`Unknown product: ${line.productId}`);
    const packs = packsOf(product);
    const pack = packs.find((p) => p.id === line.packId);
    if (!pack) throw new Error(`Unknown pack for ${product.name}`);
    if (typeof pack.stock === "number") {
      if (pack.stock < line.qty)
        throw new Error(
          `Only ${pack.stock} left of ${product.name} (${pack.label}) — please reduce the quantity`
        );
      pack.stock -= line.qty;
    }
    await db.product.update({
      where: { id: product.id },
      data: { packs: JSON.stringify(packs) },
    });
  }
}

/** Restores stock (cancellations before dispatch). */
export async function releaseStock(
  items: { productId: string | null; packLabel: string; qty: number; qtyCancelled?: number }[]
): Promise<void> {
  for (const item of items) {
    if (!item.productId) continue;
    const product = await db.product.findUnique({ where: { id: item.productId } });
    if (!product) continue;
    const packs = packsOf(product);
    const pack = packs.find((p) => p.label === item.packLabel);
    if (pack && typeof pack.stock === "number") pack.stock += item.qty;
    await db.product.update({
      where: { id: product.id },
      data: { packs: JSON.stringify(packs) },
    });
  }
}

/* ——— coupons ——— */

export type CouponInfo = { code: string; kind: "flat" | "pct"; value: number };

export async function validateCoupon(
  code: string,
  subtotal: number
): Promise<{ ok: boolean; discount: number; error?: string; couponId?: string }> {
  const row = await db.coupon.findUnique({ where: { code: code.toUpperCase() } });
  if (!row || !row.active) return { ok: false, discount: 0, error: "This code is not valid" };
  const now = new Date();
  if (row.validFrom && row.validFrom > now)
    return { ok: false, discount: 0, error: "This code is not active yet" };
  if (row.validTo && row.validTo < now)
    return { ok: false, discount: 0, error: "This code has expired" };
  if (row.maxUses && row.usedCount >= row.maxUses)
    return { ok: false, discount: 0, error: "This code has reached its usage limit" };
  if (subtotal < row.minSubtotal)
    return {
      ok: false,
      discount: 0,
      error: `Add items worth ₹${row.minSubtotal - subtotal} more to use this code`,
    };
  let discount =
    row.kind === "flat" ? Math.min(row.value, subtotal) : Math.round((subtotal * row.value) / 100);
  if (row.maxDiscount) discount = Math.min(discount, row.maxDiscount);
  return { ok: true, discount, couponId: row.id };
}

/* ——— pricing ——— */

export async function shippingFor(subtotal: number): Promise<number> {
  const s = await getSettings();
  return subtotal >= s.freeShippingThreshold || subtotal === 0 ? 0 : s.shippingFee;
}

/** GST included in a tax-inclusive price: amount * r/(100+r) per line. */
export const taxIncluded = (lineTotal: number, taxRate: number) =>
  Math.round((lineTotal * taxRate) / (100 + taxRate));

export async function expectedDelivery(): Promise<Date> {
  const s = await getSettings();
  return new Date(Date.now() + s.deliverySlaDays * 86400 * 1000);
}
