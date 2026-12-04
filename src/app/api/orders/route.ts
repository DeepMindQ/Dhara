// Checkout (Section 1 + 3 + 8): server-computed pricing with real-time
// stock validation and reservation, address selection, coupon validation,
// GST computation, payment ledger rows and lifecycle notifications.
import { db } from "@/lib/db";
import { getSessionUser, json, guarded } from "@/lib/server/auth";
import {
  orderNo,
  packsOf,
  reserveStock,
  shippingFor,
  validateCoupon,
  taxIncluded,
  expectedDelivery,
  nextInvoiceNo,
} from "@/lib/server/orders";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { razorpayEnabled } from "@/lib/server/razorpay";
import { z } from "zod";

const itemSchema = z.object({
  productId: z.string().min(1),
  packId: z.string().min(1),
  qty: z.number().int().min(1).max(20),
});

const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/),
  email: z.string().trim().email().optional().or(z.literal("")),
  address: z.string().trim().min(10).max(300),
  city: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^\d{6}$/),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paymentMethod: z.enum(["cod", "upi", "razorpay"]),
  couponCode: z.string().trim().uppercase().optional().or(z.literal("")),
  items: z.array(itemSchema).min(1).max(30),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const parsed = orderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Please check the delivery details and try again" }, 400);
    const input = parsed.data;
    if (input.paymentMethod === "razorpay" && !razorpayEnabled())
      return json({ error: "Online payments are not enabled yet — please choose COD or UPI on delivery" }, 400);

    // Resolve every line against the live catalog so prices are computed
    // server-side (never trust client totals).
    let subtotal = 0;
    let taxTotal = 0;
    const lines: {
      productId: string;
      name: string;
      packLabel: string;
      sku: string | null;
      mrp: number | null;
      taxRate: number;
      unitPrice: number;
      qty: number;
      lineTotal: number;
    }[] = [];

    for (const it of input.items) {
      const product = await db.product.findFirst({
        where: { OR: [{ id: it.productId }, { slug: it.productId }] },
      });
      if (!product || !product.isActive)
        return json({ error: `Not available: ${it.productId}` }, 400);
      const packs = packsOf(product);
      const pack = packs.find((p) => p.id === it.packId);
      if (!pack) return json({ error: `Unknown pack for ${product.name}` }, 400);
      if (typeof pack.stock === "number" && pack.stock < it.qty)
        return json(
          {
            error: `Only ${pack.stock} left of ${product.name} (${pack.label}) — please reduce the quantity`,
          },
          409
        );
      const lineTotal = pack.price * it.qty;
      const tax = taxIncluded(lineTotal, product.taxRate);
      subtotal += lineTotal;
      taxTotal += tax;
      lines.push({
        productId: product.id,
        name: product.name,
        packLabel: pack.label,
        sku: pack.sku ?? null,
        mrp: typeof pack.mrp === "number" ? pack.mrp : null,
        taxRate: product.taxRate,
        unitPrice: pack.price,
        qty: it.qty,
        lineTotal,
      });
    }

    const shipping = await shippingFor(subtotal);

    let discount = 0;
    let couponCode: string | null = null;
    let couponId: string | undefined;
    if (input.couponCode) {
      const c = await validateCoupon(input.couponCode, subtotal);
      if (c.ok) {
        couponCode = input.couponCode;
        discount = c.discount;
        couponId = c.couponId;
      } else {
        return json({ error: c.error ?? "Coupon not valid" }, 400);
      }
    }

    const user = await getSessionUser();
    const total = subtotal + shipping - discount;
    const status = input.paymentMethod === "razorpay" ? "payment_pending" : "placed";

    // Reserve stock (real-time inventory, Section 8).
    try {
      await reserveStock(input.items);
    } catch (e) {
      return json({ error: (e as Error).message }, 409);
    }

    const invoiceNo = status === "placed" ? await nextInvoiceNo() : null;
    const eta = await expectedDelivery();

    const order = await (async () => {
      for (let i = 0; i < 3; i++) {
        try {
          return await db.order.create({
            data: {
              orderNo: orderNo(),
              userId: user?.id ?? null,
              customerName: input.customerName,
              phone: input.phone,
              email: input.email || user?.email || null,
              address: input.address,
              city: input.city,
              pincode: input.pincode,
              notes: input.notes || null,
              paymentMethod: input.paymentMethod,
              couponCode,
              subtotal,
              shipping,
              discount,
              taxTotal,
              total,
              status,
              expectedDelivery: eta,
              ...(invoiceNo ? { invoiceNo, invoiceAt: new Date() } : {}),
              items: {
                create: lines.map((l) => ({
                  productId: l.productId,
                  name: l.name,
                  packLabel: l.packLabel,
                  sku: l.sku,
                  mrp: l.mrp,
                  taxRate: l.taxRate,
                  unitPrice: l.unitPrice,
                  qty: l.qty,
                  lineTotal: l.lineTotal,
                })),
              },
              payments: {
                create: {
                  method: input.paymentMethod,
                  gateway: input.paymentMethod === "razorpay" ? "razorpay" : null,
                  amount: total,
                  status: input.paymentMethod === "razorpay" ? "created" : input.paymentMethod === "cod" ? "pending" : "pending",
                },
              },
            },
            include: { items: true, payments: true },
          });
        } catch (e) {
          if (i === 2) throw e;
        }
      }
      throw new Error("unreachable");
    })();

    if (couponId) {
      await db.coupon.update({
        where: { id: couponId },
        data: { usedCount: { increment: 1 } },
      });
    }

    await notify(
      user?.id,
      status === "placed" ? "order" : "system",
      status === "placed" ? `Order ${order.orderNo} placed` : `Complete payment for ${order.orderNo}`,
      status === "placed"
        ? `Thank you! Your order of ₹${total} is confirmed and will reach you by ${eta.toDateString()}.`
        : `Your order of ₹${total} is awaiting payment.`
    );
    await audit(null, "order.create", "order", order.id, {
      after: { orderNo: order.orderNo, total, paymentMethod: input.paymentMethod },
    });

    return json(
      {
        ok: true,
        orderId: order.id,
        orderNo: order.orderNo,
        subtotal,
        shipping,
        discount,
        taxTotal,
        total: order.total,
        itemCount: lines.reduce((n, l) => n + l.qty, 0),
        status: order.status,
        expectedDelivery: eta,
      },
      201
    );
  });
}

export async function GET() {
  return guarded(async () => {
    const user = await getSessionUser();
    if (!user) return json({ error: "Please log in to view your orders" }, 401);
    const orders = await db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
        returnRequests: { select: { id: true, returnNo: true, status: true, type: true } },
      },
    });
    return json({ orders });
  });
}
