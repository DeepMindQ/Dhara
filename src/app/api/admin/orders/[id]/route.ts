// Order detail + status transitions, tracking, admin cancellation.
// Stock release, invoice generation and status changes run atomically;
// dispatch/delivery/cancellation trigger transactional emails.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { canTransition, TRANSITIONS, nextInvoiceNo } from "@/lib/server/orders";
import { releaseBatches } from "@/lib/server/inventory";
import { notify } from "@/lib/server/notify";
import { sendTemplateEmail } from "@/lib/server/email";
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
      await db.$transaction(async (tx) => {
        await releaseBatches(
          tx,
          order.items.map((i) => ({ batchId: i.batchId, qty: i.qty - i.qtyCancelled }))
        );
        await tx.order.update({
          where: { id: order.id },
          data: { status: "cancelled", cancelledAt: new Date(), cancelReason: reason },
        });
        await tx.payment.updateMany({
          where: { orderId: order.id, status: { in: ["created", "pending"] } },
          data: { status: "failed", failureReason: reason },
        });
      });
      await notify(order.userId, "cancellation", `Order ${order.orderNo} cancelled`, `Cancelled by the store (${reason}). Any paid amount will be refunded.`);
      void sendTemplateEmail(order.email, "cancelled", {
        name: order.customerName,
        orderNo: order.orderNo,
        reason: ` — reason: ${reason}`,
        refundNote: order.paymentMethod === "razorpay"
          ? "The prepaid amount will be refunded to your original payment method within 3–5 business days."
          : "",
      }).catch(() => undefined);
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
      // generate the invoice when the order becomes a firm sale (atomically)
      const needsInvoice =
        !order.invoiceNo &&
        ["placed", "confirmed", "processing", "ready", "shipped", "out_for_delivery", "delivered"].includes(input.status);
      await db.$transaction(async (tx) => {
        const invoiceNo = needsInvoice ? await nextInvoiceNo(tx) : undefined;
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: input.status!,
            ...(invoiceNo ? { invoiceNo, invoiceAt: new Date() } : {}),
          },
        });
      });
      await notify(
        order.userId,
        input.status === "delivered" ? "delivery" : input.status === "shipped" || input.status === "out_for_delivery" ? "shipment" : "order",
        `Order ${order.orderNo} — ${input.status.replace(/_/g, " ")}`,
        `Your order status is now: ${input.status.replace(/_/g, " ")}.`
      );
      // Transactional emails for dispatch and delivery.
      if (input.status === "shipped" || input.status === "out_for_delivery") {
        const fresh = await db.order.findUnique({ where: { id: order.id } });
        void sendTemplateEmail(order.email, "dispatched", {
          name: order.customerName,
          orderNo: order.orderNo,
          courier: fresh?.courier ?? "our courier partner",
          tracking: fresh?.trackingNumber ?? "—",
          eta: fresh?.expectedDelivery?.toDateString() ?? "3–5 business days",
        }).catch(() => undefined);
      } else if (input.status === "delivered") {
        void sendTemplateEmail(order.email, "delivered", {
          name: order.customerName,
          orderNo: order.orderNo,
          window: "7",
        }).catch(() => undefined);
      }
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
        void sendTemplateEmail(order.email, "dispatched", {
          name: order.customerName,
          orderNo: order.orderNo,
          courier: input.courier ?? updated.courier ?? "our courier partner",
          tracking: input.trackingNumber,
          eta: updated.expectedDelivery?.toDateString() ?? "3–5 business days",
        }).catch(() => undefined);
      }
      await audit(actor, "order.update", "order", order.id, {
        before: snap(order as unknown as Record<string, unknown>),
        after: { trackingNumber: input.trackingNumber, courier: input.courier },
      });
    }

    return json({ ok: true });
  });
}
