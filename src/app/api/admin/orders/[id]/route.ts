// Order detail + status transitions, tracking, admin cancellation (Section 2/3).
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { canTransition, TRANSITIONS, releaseStock, nextInvoiceNo } from "@/lib/server/orders";
import { notify } from "@/lib/server/notify";
import { z } from "zod";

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

    if (input.action === "cancel") {
      if (["delivered", "cancelled", "returned"].includes(order.status))
        return json({ error: `Cannot cancel an order that is ${order.status}` }, 409);
      const reason = input.cancelReason ?? "cancelled by store";
      await releaseStock(
        order.items.map((i) => ({ productId: i.productId, packLabel: i.packLabel, qty: i.qty - i.qtyCancelled }))
      );
      await db.order.update({
        where: { id: order.id },
        data: { status: "cancelled", cancelledAt: new Date(), cancelReason: reason },
      });
      await db.payment.updateMany({
        where: { orderId: order.id, status: { in: ["created", "pending"] } },
        data: { status: "failed", failureReason: reason },
      });
      await notify(order.userId, "cancellation", `Order ${order.orderNo} cancelled`, `Cancelled by the store (${reason}). Any paid amount will be refunded.`);
      await audit(actor, "order.admin_cancel", "order", order.id, {
        before: { status: order.status },
        after: { status: "cancelled", reason },
      });
      return json({ ok: true, status: "cancelled" });
    }

    if (input.status && input.status !== order.status) {
      if (!canTransition(order.status, input.status))
        return json(
          { error: `Cannot move from ${order.status} to ${input.status}` },
          409
        );
      // generate the invoice when the order becomes a firm sale
      let invoiceNo = order.invoiceNo;
      if (!invoiceNo && ["placed", "confirmed", "processing", "ready", "shipped", "out_for_delivery", "delivered"].includes(input.status)) {
        invoiceNo = await nextInvoiceNo();
      }
      await db.order.update({
        where: { id: order.id },
        data: {
          status: input.status,
          ...(invoiceNo && !order.invoiceNo ? { invoiceNo, invoiceAt: new Date() } : {}),
        },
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

    if (input.trackingNumber !== undefined || input.courier !== undefined || input.expectedDelivery !== undefined || input.notes !== undefined) {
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
