// Order lifecycle: canonical statuses, allowed transitions, atomic
// numbering and coupon/pricing helpers. Stock reservation lives in
// ./inventory (batch-based, FEFO). Shared by the buyer checkout API and
// every admin management route.
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSettings } from "./settings";
import {promotionRejection,type PromotionContext} from "@/lib/promotion-rules";
import { paise } from "@/lib/money";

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
  shipped: ["out_for_delivery", "delivered", "delivery_failed", "returned_to_origin"],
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

/**
 * Atomic invoice numbering via the Counter table
 * (`UPDATE ... SET n = n + 1 RETURNING n`) — replaces the race-prone
 * count+1 approach. Must run inside the order-creation transaction.
 */
export async function nextInvoiceNo(
  tx: Prisma.TransactionClient
): Promise<string> {
  await tx.$executeRaw`INSERT INTO "Counter" ("key", "n") VALUES ('invoice', 0) ON CONFLICT ("key") DO NOTHING`;
  const rows = await tx.$queryRaw<{ n: number }[]>`UPDATE "Counter" SET "n" = "n" + 1 WHERE "key" = 'invoice' RETURNING "n"`;
  const n = rows[0]?.n ?? 1;
  return `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${b36(n)}`;
}

/* ——— packs ——— */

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

/** Sellable units per pack (live batch inventory, FEFO-eligible). */
export const availablePackQty = (
  availability: Map<string, number>,
  productId: string,
  packId: string
) => availability.get(`${productId}:${packId}`) ?? 0;

export const lowStockPacks = (
  product: { id: string; packs: string },
  availability: Map<string, number>
) =>
  packsOf(product).filter(
    (p) => availablePackQty(availability, product.id, p.id) <= 5
  );

/* ——— coupons ——— */

export type CouponInfo = { code: string; kind: "flat" | "pct"; value: number };

export async function validateCoupon(
  code: string,
  subtotal: number,
  client: Pick<Prisma.TransactionClient,"coupon"> & Partial<Pick<Prisma.TransactionClient,"order">> = db,
  context?:Pick<PromotionContext,"lines"|"customerId">
): Promise<{ ok: boolean; discount: number; error?: string; couponId?: string }> {
  const row = await client.coupon.findUnique({ where: { code: code.toUpperCase() } });
  if (!row || !row.active) return { ok: false, discount: 0, error: "This code is not valid" };
  const now = new Date();
  if (row.validFrom && row.validFrom > now)
    return { ok: false, discount: 0, error: "This code is not active yet" };
  if (row.validTo && row.validTo < now)
    return { ok: false, discount: 0, error: "This code has expired" };
  if (row.maxUses !== null && row.usedCount >= row.maxUses)
    return { ok: false, discount: 0, error: "This code has reached its usage limit" };
  if (subtotal < row.minSubtotal)
    return {
      ok: false,
      discount: 0,
      error: `Add items worth ₹${row.minSubtotal - subtotal} more to use this code`,
    };
  let contextWithHistory:PromotionContext|undefined=context;
  if((row.audience!=="all"||row.perCustomerLimit!==null||row.minDeliveredOrders>0||row.eligibleCustomerIds.length>0)&&context?.customerId&&client.order){
    const userId=context.customerId;
    const [previousOrders,deliveredOrders,previousRedemptions]=await Promise.all([
      row.audience==="first"?client.order.count({where:{userId,status:{not:"cancelled"}}}):Promise.resolve(0),
      (row.audience==="repeat"||row.minDeliveredOrders>0)?client.order.count({where:{userId,deliveredAt:{not:null}}}):Promise.resolve(0),
      row.perCustomerLimit!==null?client.order.count({where:{userId,couponCode:row.code,status:{not:"cancelled"}}}):Promise.resolve(0)
    ]);
    contextWithHistory={...context,previousOrders,deliveredOrders,previousRedemptions};
  }
  const rejection=promotionRejection(row,contextWithHistory);
  if(rejection)return {ok:false,discount:0,error:rejection};
  let discount =
    row.kind === "flat" ? Math.min(row.value, subtotal) : Math.round(paise(subtotal)*row.value/100)/100;
  if (row.maxDiscount) discount = Math.min(discount, row.maxDiscount);
  return { ok: true, discount: Math.max(0,Math.min(discount,subtotal)), couponId: row.id };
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
