// Order detail + buyer cancellation: full orders eligible until dispatch.
// Cancellation releases the reserved batch stock atomically and sends the
// transactional cancellation email.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { buyerCancelEligible } from "@/lib/server/orders";
import { releaseBatches } from "@/lib/server/inventory";
import { notify } from "@/lib/server/notify";
import { sendTemplateEmail } from "@/lib/server/email";
import { audit } from "@/lib/server/audit";
import { z } from "zod";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const user = await requireUser();
    const { id } = await params;
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }], userId: user.id },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" } },
        returnRequests: {
          include: { refunds: true },
          orderBy: { createdAt: "desc" },
        },
        refunds: true,
      },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    return json({
      order: {
        ...order,
        canCancel: buyerCancelEligible(order.status),
        canReturn: order.status === "delivered",
      },
    });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const user = await requireUser();
    const { id } = await params;
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }], userId: user.id },
      include: { items: true, payments: true },
    });
    if (!order) return json({ error: "Order not found" }, 404);

    const parsed = z
      .object({ action: z.literal("cancel"), reason: z.string().trim().min(3).max(300) })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Tell us why you're cancelling" }, 400);

    if (!buyerCancelEligible(order.status))
      return json(
        { error: "This order has already been dispatched and cannot be cancelled here — contact support" },
        409
      );

    // Atomic: release batch stock + cancel order + fail pending payments.
    await db.$transaction(async (tx) => {
      await releaseBatches(
        tx,
        order.items.map((i) => ({ batchId: i.batchId, qty: i.qty - i.qtyCancelled }))
      );
      await tx.order.update({
        where: { id: order.id },
        data: { status: "cancelled", cancelledAt: new Date(), cancelReason: parsed.data.reason },
      });
      await tx.payment.updateMany({
        where: { orderId: order.id, status: { in: ["created", "pending"] } },
        data: { status: "failed", failureReason: "order cancelled by customer" },
      });
    });

    await notify(
      user.id,
      "cancellation",
      `Order ${order.orderNo} cancelled`,
      `Your order has been cancelled (${parsed.data.reason}). Any paid amount is refunded within 5 working days.`
    );
    void sendTemplateEmail(order.email ?? user.email, "cancelled", {
      name: order.customerName,
      orderNo: order.orderNo,
      reason: ` — reason: ${parsed.data.reason}`,
      refundNote: "Any prepaid amount is refunded to your original payment method within 3–5 business days.",
    }).catch(() => undefined);
    await audit(user, "order.cancel", "order", order.id, {
      before: { status: order.status },
      after: { status: "cancelled", reason: parsed.data.reason },
    });

    return json({ ok: true, status: "cancelled" });
  });
}
