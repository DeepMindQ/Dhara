// Order detail + status transitions, tracking, admin cancellation.
// Stock release, invoice generation and status changes run atomically;
// dispatch/delivery/cancellation trigger transactional emails.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { canTransition, TRANSITIONS, nextInvoiceNo } from "@/lib/server/orders";
import { cancelUnpaidOrder } from "@/lib/server/cancellation";
import { dispatchBatchesEligible } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import { notify } from "@/lib/server/notify";
import { queueBusinessEmail } from "@/lib/server/outbox";
import { z } from "zod";
import {validAwb} from "@/lib/tracking";

const patchSchema = z.object({
  status: z.string().min(3).optional(),
  trackingNumber: z.string().trim().max(40).optional(),
  courier: z.string().trim().max(40).optional(),
  expectedDelivery: z.string().datetime().optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional(),
  action: z.enum(["cancel"]).optional(),
  cancelReason: z.string().trim().min(3).max(300).optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    await requireRole("orders", "view");
    const { id } = await params;
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }] },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
        returnRequests: { include: { refunds: true }, orderBy: { createdAt: "desc" } },
        refunds: true,
      },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    return json({
      order: {
        ...order,
        user: order.userId
          ? (await db.user.findUnique({ where: { id: order.userId }, select: { name: true, email: true, phone: true, isActive: true, createdAt: true } }))
          : null,
      },
      transitions: TRANSITIONS[order.status] ?? [],
    });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const actor = await requireRole("orders", "manage");
    const { id } = await params;
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }] },
      include: { items: true, payments: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;
    if(input.trackingNumber!==undefined&&!validAwb(input.trackingNumber))return json({error:"Enter a valid courier AWB (3–40 letters, digits or hyphens)"},400);
    if(input.expectedDelivery&&(!Number.isFinite(+new Date(input.expectedDelivery))))return json({error:"Invalid expected delivery date"},400);

    if (input.action === "cancel" || input.status === "cancelled") {
      if (["delivered", "cancelled", "returned"].includes(order.status))
        return json({ error: `Cannot cancel an order that is ${order.status}` }, 409);
      const reason = input.cancelReason ?? "cancelled by store";
      if (!await cancelUnpaidOrder(order.id,reason)) return json({error:"Cannot cancel paid or dispatched orders through this route; contact finance"},409);

      await notify(order.userId, "cancellation", `Order ${order.orderNo} cancelled`, `Cancelled by the store (${reason}). No payment refund was initiated.`);
      await audit(actor, "order.admin_cancel", "order", order.id, {
        before: { status: order.status },
        after: { status: "cancelled", reason },
      });
      return json({ ok: true, status: "cancelled" });
    }

    if (input.status && input.status !== order.status) {
      if(input.status==="returned") return json({error:"Use the return workflow to record accepted returned goods"},409);
      if(input.status==="shipped"&&(!(input.trackingNumber??order.trackingNumber)||!(input.courier??order.courier)))return json({error:"Courier and tracking number required before dispatch"},400);
      if (!canTransition(order.status, input.status))
        return json(
          { error: `Cannot move from ${order.status} to ${input.status}` },
          409
        );
      // generate the invoice when the order becomes a firm sale (atomically)
      if (order.paymentMethod === "razorpay" && ["payment_pending","payment_failed"].includes(order.status) && input.status === "placed") return json({error:"Only verified payment capture can confirm online orders"},409);
      const needsInvoice =
        !order.invoiceNo &&
        ["placed", "confirmed", "processing", "ready", "shipped", "out_for_delivery", "delivered"].includes(input.status);
      const settings = await getSettings();
      await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
        if (input.status === "shipped" && !await dispatchBatchesEligible(tx,order.id,settings.minShelfLifeDays)) throw json({error:"Allocated stock is expired, recalled, missing or too close to expiry; resolve before dispatch"},409);
        const invoiceNo = needsInvoice ? await nextInvoiceNo(tx) : undefined;
        const updated = await tx.order.updateMany({
          where: { id: order.id, status: order.status },
          data: {
            status: input.status!,
            ...(input.status==="delivered"?{deliveredAt:new Date()}:{}),
            ...(input.status==="shipped"?{dispatchedAt:new Date()}:{}),
            ...(input.expectedDelivery!==undefined?{expectedDelivery:input.expectedDelivery?new Date(input.expectedDelivery):null}:{}),
            ...(input.notes!==undefined?{notes:input.notes||null}:{}),
            ...(input.trackingNumber!==undefined?{trackingNumber:input.trackingNumber||null}:{}),
            ...(input.courier!==undefined?{courier:input.courier||null}:{}),
            ...(invoiceNo ? { invoiceNo, invoiceAt: new Date() } : {}),
          },
        });
        if (updated.count !== 1) throw json({error:"Order status changed; refresh and retry"},409);
        if(input.status==="shipped") await queueBusinessEmail(tx,"dispatch:"+order.id,order.email,"dispatched",{name:order.customerName,orderNo:order.orderNo,courier:input.courier??order.courier??"",tracking:input.trackingNumber??order.trackingNumber??"",eta:input.expectedDelivery?new Date(input.expectedDelivery).toDateString():order.expectedDelivery?.toDateString()??"Delivery date to be confirmed"});
        if(input.status==="delivered") await queueBusinessEmail(tx,"delivery:"+order.id,order.email,"delivered",{name:order.customerName,orderNo:order.orderNo,window:String(settings.returnWindowDays)});
      });
      await notify(
        order.userId,
        input.status === "delivered" ? "delivery" : input.status === "shipped" || input.status === "out_for_delivery" ? "shipment" : "order",
        `Order ${order.orderNo} — ${input.status.replace(/_/g, " ")}`,
        `Your order status is now: ${input.status.replace(/_/g, " ")}.`
      );
      await audit(actor, "order.status", "order", order.id, {
        before: { status: order.status },
        after: { status: input.status },
      });
    }

    if ((!input.status || input.status===order.status) && (input.trackingNumber !== undefined || input.courier !== undefined || input.expectedDelivery !== undefined || input.notes !== undefined)) {
      const updated = await db.order.update({
        where: { id: order.id },
        data: {
          ...(input.trackingNumber !== undefined ? { trackingNumber: input.trackingNumber || null } : {}),
          ...(input.courier !== undefined ? { courier: input.courier || null } : {}),
          ...(input.expectedDelivery !== undefined
            ? { expectedDelivery: input.expectedDelivery ? new Date(input.expectedDelivery) : null }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes || null } : {}),
        },
      });
      if (input.trackingNumber) {
        await notify(
          order.userId,
          "shipment",
          `Tracking for ${order.orderNo}`,
          `Courier ${input.courier ?? updated.courier ?? ""} · AWB ${input.trackingNumber}`
        );

      }
      await audit(actor, "order.update", "order", order.id, {
        before: snap(order as unknown as Record<string, unknown>),
        after: { trackingNumber: input.trackingNumber, courier: input.courier },
      });
    }

    return json({ ok: true });
  });
}
