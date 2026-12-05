// Order detail + buyer cancellation: full orders eligible until dispatch.
// Cancellation releases the reserved batch stock atomically and sends the
// transactional cancellation email.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { buyerCancelEligible, BUYER_CANCEL_STATUSES } from "@/lib/checkout-policy";
import { cancelUnpaidOrder } from "@/lib/server/cancellation";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { z } from "zod";
import {getSettings} from "@/lib/server/settings";
import {env} from "@/lib/env";
import {canRequestReturn} from "@/lib/return-policy";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const user = await requireUser();
    const { id } = await params;
    const order = await db.order.findFirst({
      where: { OR: [{ id }, { orderNo: id }], userId: user.id },
      include: {
        items: true,
        payments: { orderBy: { createdAt: "desc" },select:{id:true,method:true,status:true,gatewayPaymentId:true,amount:true} },
        returnRequests: {
          include: { refunds: true },
          orderBy: { createdAt: "desc" },
        },
        refunds: true,
        events:{where:{kind:{in:["created","status","payment"]}},select:{kind:true,status:true,createdAt:true},orderBy:{createdAt:"asc"},take:100},
      },
    });
    if (!order) return json({ error: "Order not found" }, 404);
    const {packingEvidence,handoverReference,deliveryReference,offlineKey,checkoutHash,checkoutKey,...publicOrder}=order;
    void packingEvidence;void handoverReference;void deliveryReference;void offlineKey;void checkoutHash;void checkoutKey;
    return json({
      order: {
        ...publicOrder,
        canCancel: buyerCancelEligible(order.status)&&!order.payments.some(p=>["success","refunded","partially_refunded"].includes(p.status)),
        canReturn: canRequestReturn(order,(await getSettings()).returnWindowDays,env.isProduction),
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

    if (!await cancelUnpaidOrder(order.id,parsed.data.reason,BUYER_CANCEL_STATUSES)) return json({error:"Order changed or payment requires support-assisted cancellation"},409);

    await notify(
      user.id,
      "cancellation",
      `Order ${order.orderNo} cancelled`,
      `Your order has been cancelled (${parsed.data.reason}). No payment refund was initiated by this cancellation.`
    );
    await audit(user, "order.cancel", "order", order.id, {
      before: { status: order.status },
      after: { status: "cancelled", reason: parsed.data.reason },
    });

    return json({ ok: true, status: "cancelled" });
  });
}
