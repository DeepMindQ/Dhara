// Host-independent scheduled maintenance; see production scheduler runbook.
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
import {claimMaintenance,finishMaintenance,schedulerAuthorized} from "@/lib/server/maintenance";
export const dynamic="force-dynamic";

export async function GET(req: Request) {
  if ((env.isProduction || env.appEnv === "production") && !env.CRON_SECRET) {
    return json({ error: "Maintenance scheduler is not configured" }, 503);
  }
  if (env.CRON_SECRET) {
    const url = new URL(req.url);
    const provided =
      (env.isProduction || env.appEnv === "production" ? null : url.searchParams.get("secret")) ??
      (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!schedulerAuthorized(provided,env.CRON_SECRET)) return json({ error: "Unauthorized" }, 401);
  }

  try{
    const lease=await claimMaintenance();
    if(!lease)return json({ok:true,skipped:"already_running"});
    const failedStages:string[]=[];
    async function stage<T>(name:string,fn:()=>Promise<T>):Promise<T|null>{
      try{return await fn();}catch{failedStages.push(name);console.error("Maintenance stage failed",name);return null;}
    }
    const abandoned=await stage("abandoned_payments",()=>sweepAbandonedPayments(30));
    const expiredBatches=await stage("expired_batches",()=>db.productBatch.updateMany({where:{status:"active",bestBefore:{lt:new Date()}},data:{status:"depleted",note:"auto: past best-before date"}}));
    const expiredOtps=await stage("expired_otps",()=>db.otpCode.deleteMany({where:{expiresAt:{lt:new Date(Date.now()-86400000)}}}));
    const expiredVisits=await stage("expired_visits",()=>db.commerceVisit.deleteMany({where:{startedAt:{lt:new Date(Date.now()-visitRetention)}}}));
    const priceRevisions=await stage("price_revisions",processDuePriceRevisions);
    const websitePublication=await stage("website_publication",processDueWebsitePublication);
    const email=await stage("email_outbox",()=>processEmailOutbox());
    const executiveReports=await stage("executive_reports",()=>processExecutiveSchedules());
    if(email&&email.failed>0)failedStages.push("email_terminal_failures");
    if(executiveReports&&executiveReports.failed>0)failedStages.push("executive_report_failures");
    if(!await finishMaintenance(lease,failedStages))return json({ok:false,error:"Maintenance lease expired"},503);
    return json({ok:!failedStages.length,email,executiveReports,priceRevisions,expiredCommerceVisits:expiredVisits?.count??null,websitePublication,abandonedOrders:abandoned,batchesMarkedDepleted:expiredBatches?.count??null,staleOtpsDeleted:expiredOtps?.count??null,failedStages,ranAt:new Date().toISOString()},failedStages.length?503:200);
  }catch{console.error("Maintenance runner unavailable");return json({ok:false,error:"Maintenance runner unavailable"},503);}
}
