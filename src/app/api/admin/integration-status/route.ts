import {db} from "@/lib/db";
import {env} from "@/lib/env";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {readMaintenance} from "@/lib/server/maintenance";
export const dynamic="force-dynamic";
export async function GET(){return guarded(async()=>{
 const actor=await requireRole("settings","view");if(actor.role!=="SUPER_ADMIN")return json({error:"Owner access required"},403);
 const [last,pending,failed,sending]=await Promise.all([readMaintenance(),db.emailOutbox.count({where:{status:"pending"}}),db.emailOutbox.count({where:{status:"failed"}}),db.emailOutbox.count({where:{status:"sending"}})]);
 const age=last?.lastSuccessAt?Math.max(0,Math.floor((Date.now()-Date.parse(last.lastSuccessAt))/60000)):null;
 return json({database:"reachable",commercialSecurity:env.isProduction,previewConfigured:Boolean(env.previewOrigin),email:{configured:env.emailEnabled,pending,failed,sending},payment:{mode:env.RAZORPAY_MODE,configured:env.razorpayEnabled,webhookConfigured:env.razorpayWebhookConfigured},maintenance:{configured:Boolean(env.CRON_SECRET),status:last?.status??"never_run",startedAt:last?.startedAt??null,finishedAt:last?.finishedAt??null,lastSuccessAt:last?.lastSuccessAt??null,ageMinutes:age,stale:age===null||age>45,failedStages:last?.failedStages??[]},asOf:new Date().toISOString()});
 });}
