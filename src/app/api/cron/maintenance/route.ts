// Scheduled maintenance (Vercel Cron — see vercel.json):
//   • abandons stale payment_pending/payment_failed orders (30 min) and
//     releases their batch stock
//   • marks batches past their best-before date as depleted so they can
//     never be allocated (belt-and-braces; the FEFO query already excludes them)
//   • expires stale OTP codes (housekeeping)
// Auth: ?secret= or Authorization: Bearer <CRON_SECRET> when configured.
import { db } from "@/lib/db";
import { sweepAbandonedPayments } from "@/lib/server/payments";
import { env } from "@/lib/env";
import { json } from "@/lib/server/auth";

export async function GET(req: Request) {
  if (env.CRON_SECRET) {
    const url = new URL(req.url);
    const provided =
      url.searchParams.get("secret") ??
      (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (provided !== env.CRON_SECRET) return json({ error: "Unauthorized" }, 401);
  }

  const abandoned = await sweepAbandonedPayments(30);

  const expiredBatches = await db.productBatch.updateMany({
    where: { status: "active", bestBefore: { lt: new Date() } },
    data: { status: "depleted", note: "auto: past best-before date" },
  });

  const expiredOtps = await db.otpCode.deleteMany({
    where: { expiresAt: { lt: new Date(Date.now() - 86400 * 1000) } },
  });

  return json({
    ok: true,
    abandonedOrders: abandoned,
    batchesMarkedDepleted: expiredBatches.count,
    staleOtpsDeleted: expiredOtps.count,
    ranAt: new Date().toISOString(),
  });
}
