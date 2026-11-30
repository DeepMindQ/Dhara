import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE } from "@/lib/format";

const orderSchema = z.object({
  customerName: z.string().trim().min(2, "Please enter your full name"),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .optional()
    .or(z.literal("")),
  address: z.string().trim().min(10, "Please enter your full address"),
  city: z.string().trim().min(2, "Please enter your city"),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a valid 6-digit pincode"),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
  paymentMethod: z.enum(["cod", "upi"]),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        name: z.string().min(1),
        packLabel: z.string().min(1),
        unitPrice: z.number().int().positive(),
        qty: z.number().int().min(1).max(20),
      })
    )
    .min(1, "Your cart is empty"),
});

const newOrderNo = () => {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i++)
    suffix += chars[Math.floor(Math.random() * chars.length)];
  return `DHN-${suffix}`;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = orderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid order details" },
        { status: 400 }
      );
    }
    const data = parsed.data;

    // Resolve product IDs against the catalog; stale cart items (deleted
    // products) are kept as snapshots with a null product reference.
    const productIds = [...new Set(data.items.map((i) => i.productId))];
    const existing = await db.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((p) => p.id));

    // Recompute totals server-side from item unit prices (never trust client totals)
    const subtotal = data.items.reduce(
      (s, i) => s + i.unitPrice * i.qty,
      0
    );
    const shipping =
      subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const total = subtotal + shipping;

    const order = await db.order.create({
      data: {
        orderNo: newOrderNo(),
        customerName: data.customerName,
        phone: data.phone,
        email: data.email || null,
        address: data.address,
        city: data.city,
        pincode: data.pincode,
        notes: data.notes || null,
        paymentMethod: data.paymentMethod,
        subtotal,
        shipping,
        total,
        status: "placed",
        items: {
          create: data.items.map((i) => ({
            productId: existingIds.has(i.productId) ? i.productId : null,
            name: i.name,
            packLabel: i.packLabel,
            unitPrice: i.unitPrice,
            qty: i.qty,
            lineTotal: i.unitPrice * i.qty,
          })),
        },
      },
      include: { items: true },
    });

    return NextResponse.json({
      orderNo: order.orderNo,
      total: order.total,
      subtotal: order.subtotal,
      shipping: order.shipping,
      itemCount: order.items.reduce((s, i) => s + i.qty, 0),
    });
  } catch (error) {
    console.error("POST /api/orders", error);
    return NextResponse.json(
      { error: "Could not place the order. Please try again." },
      { status: 500 }
    );
  }
}
