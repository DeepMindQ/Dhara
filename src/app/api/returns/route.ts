// Returns & replacement requests (Section 1): buyer raises request with
// reason, selected items and optional photographs.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { z } from "zod";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";

const returnSchema = z.object({
  orderId: z.string().min(1),
  type: z.enum(["return", "replacement"]),
  reason: z.enum([
    "damaged",
    "wrong_item",
    "quality",
    "expired",
    "delivery_too_late",
    "changed_mind",
    "other",
  ]),
  comment: z.string().trim().max(500).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        name: z.string(),
        packLabel: z.string(),
        qty: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(30),
  photos: z.array(z.string().max(160)).max(8).default([]), // upload paths
});

const REASON_LABEL: Record<string, string> = {
  damaged: "Item arrived damaged",
  wrong_item: "Wrong item delivered",
  quality: "Quality not as expected",
  expired: "Product expired / near expiry",
  delivery_too_late: "Delivery took too long",
  changed_mind: "Changed my mind",
  other: "Other reason",
};

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const requests = await db.returnRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        order: { select: { orderNo: true, status: true, total: true, createdAt: true } },
        refunds: true,
      },
    });
    return json({ requests });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = returnSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the return form" }, 400);
    const input = parsed.data;

    const order = await db.order.findFirst({
      where: { id: input.orderId, userId: user.id },
      include: { items: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    if (order.status !== "delivered")
      return json({ error: "Returns can be raised after delivery" }, 409);

    const existing = await db.returnRequest.findFirst({
      where: { orderId: order.id, userId: user.id, status: { in: ["requested", "approved", "picked_up"] } },
    });
    if (existing)
      return json({ error: "A request for this order is already open" }, 409);

    // refundable estimate: line totals of selected items (+ share of discount)
    let refundable = 0;
    for (const line of input.items) {
      const item = order.items.find((i) => i.name === line.name && i.packLabel === line.packLabel);
      if (!item) return json({ error: `Item not in this order: ${line.name}` }, 400);
      refundable += item.unitPrice * Math.min(line.qty, item.qty - item.qtyReturned);
    }
    if (order.discount) {
      refundable = Math.max(0, refundable - Math.round((refundable / order.subtotal) * order.discount));
    }

    // store uploaded photos (photo upload happens via ?upload first)
    const photos = await savePhotoRefs(user.id, input.photos);

    const returnNo = `RET-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const request = await db.returnRequest.create({
      data: {
        returnNo,
        orderId: order.id,
        userId: user.id,
        type: input.type,
        reason: REASON_LABEL[input.reason] ?? input.reason,
        comment: input.comment || null,
        photos: photos.length ? JSON.stringify(photos) : null,
        items: JSON.stringify(input.items),
        status: "requested",
        refundable,
      },
    });

    // mark item return quantities (partial returns supported)
    for (const line of input.items) {
      await db.orderItem.updateMany({
        where: { orderId: order.id, name: line.name, packLabel: line.packLabel },
        data: { qtyReturned: { increment: Math.min(line.qty, 20) } },
      });
    }

    await notify(
      user.id,
      "return",
      `Request ${returnNo} raised`,
      `Your ${input.type} request for order ${order.orderNo} has been received. We review it within 24 hours.`
    );
    await audit(user, "return.create", "return", request.id, {
      after: { returnNo, orderId: order.id, type: input.type, reason: input.reason },
    });

    return json({ request: { ...request, photos } }, 201);
  });
}

/** Receives base64 photos ahead of the request (field `photo`, data URL). */
export async function PUT(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const body = z
      .object({ photo: z.string().startsWith("data:image/").max(6_000_000) })
      .safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "Send a photo under 4 MB" }, 400);
    const match = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(body.data.photo);
    if (!match) return json({ error: "Unsupported image" }, 400);
    const [, mime, b64] = match;
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    const dir = path.join(process.cwd(), "public", "uploads", "returns");
    await mkdir(dir, { recursive: true });
    const name = `${user.id.slice(-6)}-${randomBytes(6).toString("hex")}.${ext}`;
    await writeFile(path.join(dir, name), Buffer.from(b64, "base64"));
    return json({ url: `/uploads/returns/${name}` }, 201);
  });
}

async function savePhotoRefs(userId: string, urls: string[]): Promise<string[]> {
  const safe: string[] = [];
  for (const u of urls) {
    if (/^\/uploads\/returns\/[a-z0-9-]+\.[a-z]+$/.test(u) && u.includes(userId.slice(-6)))
      safe.push(u);
  }
  return safe.slice(0, 8);
}
