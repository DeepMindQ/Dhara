// Scheduled maintenance (Vercel Cron — see vercel.json):
//   • abandons stale payment_pending/payment_failed orders (30 min) and
//     releases their batch stock
//   • marks batches past their best-before date as depleted so they can
//     never be allocated (belt-and-braces; the FEFO query already excludes them)
//   • expires stale OTP codes (housekeeping)
// Production requires Authorization: Bearer <CRON_SECRET>. Query secrets are development-only.
import {processExecutiveSchedules} from "@/lib/server/executive-schedules";
import {visitRetention} from "@/lib/server/commerce-visits";
import { db } from "@/lib/db";
import { sweepAbandonedPayments } from "@/lib/server/payments";
import { env } from "@/lib/env";
import { json } from "@/lib/server/auth";
import {processDueWebsitePublication} from "@/lib/server/website-cms";
import {processDuePriceRevisions} from "@/lib/server/price-revisions";
import { processEmailOutbox } from "@/lib/server/outbox";

export async function GET(req: Request) {
  if ((env.isProduction || env.appEnv === "production") && !env.CRON_SECRET) {
    return json({ error: "Maintenance scheduler is not configured" }, 503);
  }
  if (env.CRON_SECRET) {
    const url = new URL(req.url);
    const provided =
      (env.isProduction || env.appEnv === "production" ? null : url.searchParams.get("secret")) ??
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

  const expiredVisits=await db.commerceVisit.deleteMany({where:{startedAt:{lt:new Date(Date.now()-visitRetention)}}});
  const priceRevisions=await processDuePriceRevisions();
  const websitePublication=await processDueWebsitePublication();
  const email=await processEmailOutbox();
  const executiveReports=await processExecutiveSchedules();
  return json({
    ok: true,
    email,
    executiveReports,
    priceRevisions,
    expiredCommerceVisits:expiredVisits.count,
    websitePublication,
    abandonedOrders: abandoned,
    batchesMarkedDepleted: expiredBatches.count,
    staleOtpsDeleted: expiredOtps.count,
    ranAt: new Date().toISOString(),
  });
}
