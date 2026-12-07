import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole,ADMIN_ROLES,MODULES,can,type Module} from "@/lib/server/roles";
import {DEPARTMENTS,parseRestrictions,taskPerformance} from "@/lib/staff-governance";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
import {z} from "zod";
const roles=[...ADMIN_ROLES],select={id:true,name:true,email:true,role:true,isActive:true,totpEnabled:true,lockedUntil:true,lastLoginAt:true,createdAt:true,department:true,jobTitle:true,staffAccess:true,staffRevision:true} as const;
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("users","manage"),q=new URL(req.url).searchParams,days=Number(q.get("days")??30),format=q.get("format")??"json",now=new Date();if(![7,30,90].includes(days)||!["json","xlsx"].includes(format))return json({error:"Invalid staff report scope"},400);
 const start=new Date(+now-days*86400000);
 const report=await db.$transaction(async tx=>{
 const staff=await tx.user.findMany({where:{role:{in:roles}},select,orderBy:{name:"asc"},take:501});if(staff.length>500)throw json({error:"Staff register limit exceeded"},422);
 const ids=staff.map(s=>s.id),[events,tasks,tickets]=await Promise.all([
 tx.auditLog.groupBy({by:["actorId","action"],where:{actorId:{in:ids},createdAt:{gte:start,lte:now}},_count:{_all:true},_max:{createdAt:true}}),
 tx.customerFollowUp.findMany({where:{assigneeId:{in:ids},OR:[{status:"open"},{completedAt:{gte:start,lte:now}}]},select:{assigneeId:true,status:true,dueAt:true,completedAt:true},take:20001}),
 tx.supportTicket.groupBy({by:["assignedTo","status"],where:{assignedTo:{in:ids}},_count:{_all:true}})
 ]);if(tasks.length>20000)throw json({error:"Staff activity volume exceeded"},422);
 const rows=staff.map(s=>{const actions=events.filter(e=>e.actorId===s.id),counts=Object.fromEntries(actions.map(e=>[e.action,e._count._all])),own=tickets.filter(t=>t.assignedTo===s.id),last=actions.reduce<Date|null>((a,e)=>e._max.createdAt&&(!a||e._max.createdAt>a)?e._max.createdAt:a,null);return {...s,restrictions:parseRestrictions(s.staffAccess),permissions:MODULES.map(module=>({module,base:can(s.role,module,"manage")?"manage":can(s.role,module)?"view":"none",effective:can(s.role,module,"manage",s.staffAccess)?"manage":can(s.role,module,"view",s.staffAccess)?"view":"none"})),activity:{actions:actions.reduce((n,e)=>n+e._count._all,0),lastActionAt:last,actionCounts:counts,assignedOpenTickets:own.filter(t=>["open","in_progress"].includes(t.status)).reduce((n,t)=>n+t._count._all,0),assignedResolvedTickets:own.filter(t=>["resolved","closed"].includes(t.status)).reduce((n,t)=>n+t._count._all,0),...taskPerformance(tasks.filter(t=>t.assigneeId===s.id),start,now)}};});
 return {staff:rows,departments:DEPARTMENTS,days,asOf:now.toISOString(),actorId:actor.id,summary:{total:rows.length,active:rows.filter(s=>s.isActive).length,mfaOutstanding:rows.filter(s=>s.isActive&&!s.totpEnabled).length,restricted:rows.filter(s=>s.role!=="SUPER_ADMIN"&&Object.keys(s.restrictions??{}).length>0).length,openTasks:rows.reduce((n,s)=>n+s.activity.open,0),overdueTasks:rows.reduce((n,s)=>n+s.activity.overdue,0)}};
 },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
 if(format==="xlsx"){const cols=["name","role","department","jobTitle","active","mfa","actions","openFollowups","overdueFollowups","completedFollowups","onTimePercent","assignedOpenTickets","assignedResolvedTickets"];const rows=report.staff.map(s=>({name:s.name,role:s.role,department:s.department,jobTitle:s.jobTitle,active:String(s.isActive),mfa:String(s.totpEnabled),actions:s.activity.actions,openFollowups:s.activity.open,overdueFollowups:s.activity.overdue,completedFollowups:s.activity.completed,onTimePercent:s.activity.onTimePercent,assignedOpenTickets:s.activity.assignedOpenTickets,assignedResolvedTickets:s.activity.assignedResolvedTickets}));const wb=reportWorkbook(cols,rows,[["As of",report.asOf],["Activity days",days],["Scope","Recorded audit actions and assigned tasks only. Not productivity, hours worked or employee ranking. Ticket counts current all-time assignment."]]);await audit(actor,"staff.performance_export","report","staff-governance",{after:{days}});return new Response(new Uint8Array(wb),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="employee-accountability.xlsx"',"Cache-Control":"no-store"}});}
 return json(report);
 });}
const patch=z.object({id:z.string().min(1).max(120),revision:z.number().int().positive(),department:z.enum(DEPARTMENTS).or(z.literal("")),jobTitle:z.string().trim().max(80),restrictions:z.record(z.string(),z.enum(["none","view"])),reason:z.string().trim().min(8).max(300)});
export async function PATCH(req:Request){return guarded(async()=>{const actor=await requireRole("users","manage"),parsed=patch.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid staff profile or reason"},400);const input=parsed.data;
 return db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"staff-access-management"}))`;
 const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});if(!current?.isActive||current.role!=="SUPER_ADMIN")throw json({error:"Owner access no longer valid"},403);
 const user=await tx.user.findFirst({where:{id:input.id,role:{in:roles}},select});if(!user)throw json({error:"Staff member not found"},404);
 if(user.staffRevision!==input.revision)throw json({error:"Staff record changed; refresh"},409);
 if(Object.keys(input.restrictions).some(k=>!(MODULES as readonly string[]).includes(k)||k==="dashboard"||!can(user.role,k as Module)||(input.restrictions[k]==="view"&&!can(user.role,k as Module,"manage"))))throw json({error:"Restrict only existing non-dashboard role permissions"},400);
 if(user.role==="SUPER_ADMIN"&&Object.keys(input.restrictions).length)throw json({error:"Owner permissions cannot be restricted"},400);
 const sorted=JSON.stringify(Object.fromEntries(Object.entries(input.restrictions).sort(([a],[b])=>a.localeCompare(b)))),old=JSON.stringify(Object.fromEntries(Object.entries(parseRestrictions(user.staffAccess)??{}).sort(([a],[b])=>a.localeCompare(b)))),security=sorted!==old||parseRestrictions(user.staffAccess)===null;
 const updated=await tx.user.update({where:{id:user.id},data:{department:input.department,jobTitle:input.jobTitle,staffAccess:sorted,staffRevision:{increment:1},...(security?{sessionEpoch:{increment:1}}:{})},select});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"staff.governance_update",entity:"user",entityId:user.id,before:JSON.stringify({department:user.department,jobTitle:user.jobTitle,restrictions:parseRestrictions(user.staffAccess)}),after:JSON.stringify({department:updated.department,jobTitle:updated.jobTitle,restrictions:input.restrictions,reason:input.reason,sessionRevoked:security})}});return json({ok:true,revision:updated.staffRevision,sessionRevoked:security});
 });});}
