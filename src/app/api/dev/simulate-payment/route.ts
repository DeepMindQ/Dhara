// DEV-ONLY payment simulation endpoint. Available exclusively when the app
// runs WITHOUT Razorpay keys in a development build
// (env.paymentSimulation) — hard 404 otherwise, including every production
// deployment. It drives the REAL payment state machine, so E2E tests
// exercise the exact production code paths.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { markPaymentCaptured, markPaymentFailed, paymentSimulationActive } from "@/lib/server/payments";
import { randomBytes } from "node:crypto";
import { z } from "zod";

const schema = z.object({
  gatewayOrderId: z.string().min(4),
  outcome: z.enum(["success", "failure"]),
});

export async function POST(req: Request) {
  return guarded(async () => {
    if (!paymentSimulationActive()) return json({ error: "Not found" }, 404);
    const user = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid simulation request" }, 400);

    const payment = await db.payment.findFirst({
      where: { gatewayOrderId: parsed.data.gatewayOrderId },
      include: { order: true },
    });
    if (!payment) return json({ error: "Unknown gateway order" }, 404);
    if (payment.order.userId !== user.id) return json({ error: "Not your payment" }, 403);
    if (payment.status === "success") return json({ ok: true, already: true });

    if (parsed.data.outcome === "success") {
      const simPaymentId = `sim_pay_${randomBytes(6).toString("hex")}`;
      const result = await markPaymentCaptured({
        gatewayPaymentId: simPaymentId,
        gatewayOrderId: parsed.data.gatewayOrderId,
        evidence:{id:simPaymentId,order_id:parsed.data.gatewayOrderId,amount:Math.round(payment.amount*100),currency:"INR",status:"captured"},
        method: "razorpay",
        rawPayload: { simulated: true, outcome: "success", at: new Date().toISOString() },
      });
      return json({ ok: result.ok, already: result.ok ? result.already : undefined });
    }
    const result = await markPaymentFailed({
      gatewayPaymentId: `sim_pay_${randomBytes(6).toString("hex")}`,
      gatewayOrderId: parsed.data.gatewayOrderId,
      reason: "Simulated payment failure",
      rawPayload: { simulated: true, outcome: "failure", at: new Date().toISOString() },
    });
    return json({ ok: result.ok });
  });
}
