import { db } from "@/lib/db";
import { getSessionUser, json, guarded } from "@/lib/server/auth";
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
  paymentMethod: z.enum(["cod", "upi"]),
  couponCode: z.string().trim().uppercase().optional().or(z.literal("")),
  items: z.array(itemSchema).min(1).max(30),
});

const FREE_SHIPPING_THRESHOLD = 999;
const SHIPPING_FEE = 59;

const COUPONS: Record<string, { minSubtotal: number; kind: "flat" | "pct"; value: number }> = {
  WELCOME50: { minSubtotal: 499, kind: "flat", value: 50 },
  FESTIVE10: { minSubtotal: 1999, kind: "pct", value: 10 },
};

function orderNo(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, "0");
  return `DHN-${stamp}${rand}`;
}

export async function POST(req: Request) {
  return guarded(async () => {
    const parsed = orderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Please check the delivery details and try again" }, 400);
    const input = parsed.data;

    // Resolve every line against the live catalog so prices are computed
    // server-side (never trust client totals).
    let subtotal = 0;
    const lines: {
      productId: string;
      name: string;
      packLabel: string;
      unitPrice: number;
      qty: number;
      lineTotal: number;
    }[] = [];

    for (const it of input.items) {
      const product = await db.product.findFirst({
        where: { OR: [{ id: it.productId }, { slug: it.productId }] },
      });
      if (!product) return json({ error: `Unknown product: ${it.productId}` }, 400);
      const packs = JSON.parse(product.packs) as {
        id: string;
        label: string;
        price: number;
      }[];
      const pack = packs.find((p) => p.id === it.packId);
      if (!pack) return json({ error: `Unknown pack for ${product.name}` }, 400);
      const lineTotal = pack.price * it.qty;
      subtotal += lineTotal;
      lines.push({
        productId: product.id,
        name: product.name,
        packLabel: pack.label,
        unitPrice: pack.price,
        qty: it.qty,
        lineTotal,
      });
    }

    const shipping =
      subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : SHIPPING_FEE;

    let discount = 0;
    let couponCode: string | null = null;
    if (input.couponCode) {
      const c = COUPONS[input.couponCode];
      if (c && subtotal >= c.minSubtotal) {
        couponCode = input.couponCode;
        discount =
          c.kind === "flat"
            ? Math.min(c.value, subtotal)
            : Math.round((subtotal * c.value) / 100);
      }
    }

    const user = await getSessionUser();
    const total = subtotal + shipping - discount;

    // orderNo is unique in theory; retry on collision
    const order = await (async () => {
      for (let i = 0; i < 3; i++) {
        try {
          return await db.order.create({
            data: {
              orderNo: orderNo(),
              userId: user?.id ?? null,
              customerName: input.customerName,
              phone: input.phone,
              email: input.email || null,
              address: input.address,
              city: input.city,
              pincode: input.pincode,
              notes: input.notes || null,
              paymentMethod: input.paymentMethod,
              couponCode,
              subtotal,
              shipping,
              discount,
              total,
              status: "placed",
              items: {
                create: lines.map((l) => ({
                  productId: l.productId,
                  name: l.name,
                  packLabel: l.packLabel,
                  unitPrice: l.unitPrice,
                  qty: l.qty,
                  lineTotal: l.lineTotal,
                })),
              },
            },
            include: { items: true },
          });
        } catch (e) {
          if (i === 2) throw e;
        }
      }
      throw new Error("unreachable");
    })();

    return json(
      {
        orderNo: order.orderNo,
        subtotal,
        shipping,
        discount,
        total: order.total,
        itemCount: lines.reduce((n, l) => n + l.qty, 0),
        status: order.status,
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
      include: { items: true },
    });
    return json({ orders });
  });
}
