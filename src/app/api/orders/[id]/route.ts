// Order detail + buyer cancellation (Section 1: order cancellation with
// reason; full orders eligible until dispatch).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { buyerCancelEligible, releaseStock } from "@/lib/server/orders";
import { notify } from "@/lib/server/notify";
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

    // release reserved stock back to inventory
    await releaseStock(
      order.items.map((i) => ({
        productId: i.productId,
        packLabel: i.packLabel,
        qty: i.qty - i.qtyCancelled,
      }))
    );

    await db.order.update({
      where: { id: order.id },
      data: { status: "cancelled", cancelledAt: new Date(), cancelReason: parsed.data.reason },
    });
    await db.payment.updateMany({
      where: { orderId: order.id, status: { in: ["created", "pending"] } },
      data: { status: "failed", failureReason: "order cancelled by customer" },
    });

    await notify(
      user.id,
      "cancellation",
      `Order ${order.orderNo} cancelled`,
      `Your order has been cancelled (${parsed.data.reason}). Any paid amount is refunded within 5 working days.`
    );
    await audit(user, "order.cancel", "order", order.id, {
      before: { status: order.status },
      after: { status: "cancelled", reason: parsed.data.reason },
    });

    return json({ ok: true, status: "cancelled" });
  });
}
