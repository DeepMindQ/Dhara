import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {liveExecutiveReport,type ExecutiveReport} from "@/lib/server/executive-report";
import {executiveWorkbook} from "@/lib/server/xlsx";
import {istDate,DAY,salesRange} from "@/lib/sales-intelligence";
import {audit} from "@/lib/server/audit";
import {z} from "zod";
const schema=z.discriminatedUnion("action",[z.object({action:z.literal("create"),name:z.string().trim().min(3).max(80),cadence:z.enum(["daily","weekly","monthly"])}),z.object({action:z.literal("toggle"),id:z.string().min(1).max(120),revision:z.number().int().positive(),active:z.boolean(),reason:z.string().trim().min(8).max(250)})]);
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("users","manage"),q=new URL(req.url).searchParams,format=q.get("format")??"json",run=q.get("run")??"",now=new Date(),from=q.get("from")??istDate(new Date(+now-29*DAY)),to=q.get("to")??istDate(now);
 if(!["json","xlsx","schedules"].includes(format)||run.length>120)return json({error:"Invalid executive report request"},400);
 if(format==="schedules"){const [schedules,runs]=await Promise.all([db.executiveReportSchedule.findMany({where:{ownerId:actor.id},orderBy:{createdAt:"desc"},take:101}),db.executiveReportRun.findMany({where:{schedule:{ownerId:actor.id}},select:{id:true,fromDay:true,toDay:true,createdAt:true,schedule:{select:{name:true,cadence:true}}},orderBy:{createdAt:"desc"},take:101})]);return json({schedules:schedules.slice(0,100),runs:runs.slice(0,100),moreRuns:runs.length>100});}
 let report:ExecutiveReport;
 if(run){const row=await db.executiveReportRun.findFirst({where:{id:run,schedule:{ownerId:actor.id}}});if(!row)return json({error:"Report snapshot not found"},404);report=JSON.parse(row.snapshot) as ExecutiveReport;const excluded=new Set(["openPurchaseOrders","remainingCommitmentPaise","receivedUnpaidPaise","excessAdvancePaise"]);report={...report,snapshot:Object.fromEntries(Object.entries(report.snapshot).filter(([key])=>!excluded.has(key))) as ExecutiveReport["snapshot"]};}
 else{try{if(salesRange(from,to).days>31||to>istDate(now))throw Error("Select up to 31 calendar days through today");}catch(e){return json({error:(e as Error).message},400);}report=await liveExecutiveReport(from,to,now);}
 if(format==="xlsx"){const file=executiveWorkbook(report);await audit(actor,"executive.export","report",run||"live",{after:report.scope});return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="executive-'+report.scope.from+'-'+report.scope.to+'.xlsx"',"Cache-Control":"no-store"}});}
 return json(report);
 });}
export async function POST(req:Request){return guarded(async()=>{
 const actor=await requireRole("users","manage"),p=schema.safeParse(await req.json().catch(()=>null));if(!p.success)return json({error:"Invalid schedule command"},400);const i=p.data;
 return db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"executive-schedule-admin"}))`;
 const owner=await tx.user.findUnique({where:{id:actor.id},select:{isActive:true,role:true}});if(!owner?.isActive||owner.role!=="SUPER_ADMIN")throw json({error:"Owner access required"},403);
 let schedule;if(i.action==="create"){if(await tx.executiveReportSchedule.count({where:{active:true}})>=20||await tx.executiveReportSchedule.count({where:{ownerId:actor.id}})>=100)throw json({error:"Schedule limit reached"},409);schedule=await tx.executiveReportSchedule.create({data:{ownerId:actor.id,name:i.name,cadence:i.cadence}});}
 else{const old=await tx.executiveReportSchedule.findFirst({where:{id:i.id,ownerId:actor.id}});if(!old||old.revision!==i.revision)throw json({error:"Schedule missing or changed"},409);if(i.active&&!old.active&&await tx.executiveReportSchedule.count({where:{active:true}})>=20)throw json({error:"Active schedule limit reached"},409);const change=await tx.executiveReportSchedule.updateMany({where:{id:i.id,revision:i.revision},data:{active:i.active,revision:{increment:1}}});if(change.count!==1)throw json({error:"Schedule changed"},409);schedule=await tx.executiveReportSchedule.findUniqueOrThrow({where:{id:i.id}});}
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"executive.schedule_"+i.action,entity:"executive_schedule",entityId:schedule.id,after:JSON.stringify({name:schedule.name,cadence:schedule.cadence,active:schedule.active,...(i.action==="toggle"?{reason:i.reason}:{})})}});return json({schedule},i.action==="create"?201:200);
 });});}
