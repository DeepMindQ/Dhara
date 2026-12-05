import {db} from "@/lib/db";
import {json,type SessionUser} from "./auth";
import {can} from "./roles";
import {marketingEligible} from "@/lib/crm-intelligence";
import {z} from "zod";
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const crmUserSelect={id:true,name:true,email:true,phone:true,createdAt:true,isActive:true,isVerified:true,marketingOptIn:true,marketingConsentAt:true,deleteRequestAt:true,lastLoginAt:true} as const;
export const crmOrderSelect={id:true,userId:true,orderNo:true,status:true,createdAt:true,deliveredAt:true,total:true,couponCode:true,source:true,payments:{select:{status:true,amount:true}},refunds:{select:{status:true,amount:true}},items:{select:{productId:true,name:true,qty:true,qtyCancelled:true,packLabel:true}}} as const;
export const crmCaseSelect={id:true,userId:true,ticketNo:true,subject:true,status:true,priority:true,createdAt:true,updatedAt:true,assignedTo:true} as const;
export const taskCommand=z.discriminatedUnion("action",[
 z.object({action:z.literal("create"),customerId:z.string().min(1).max(120),assigneeId:z.string().min(1).max(120),kind:z.enum(["service","retention"]),dueDay:day,note:z.string().trim().min(8).max(500)}),
 z.object({action:z.literal("finish"),id:z.string().min(1).max(120),revision:z.number().int().positive(),status:z.enum(["completed","cancelled"]),outcome:z.string().trim().min(8).max(500)})
]);
export async function taskAction(actor:SessionUser,input:z.infer<typeof taskCommand>){
 return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${"crm-followup"}))`;
 const staff=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true,staffAccess:true}});if(!staff?.isActive||!can(staff.role,"support","manage",staff.staffAccess))throw json({error:"Service management access required"},403);
 if(input.action==="create"){
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${input.customerId} FOR UPDATE`;
  const customer=await tx.user.findFirst({where:{id:input.customerId,role:"CUSTOMER"},select:crmUserSelect});if(!customer||customer.deleteRequestAt)throw json({error:"Customer unavailable or deletion requested"},409);
  if(input.kind==="retention"&&!marketingEligible(customer))throw json({error:"Retention outreach requires active recorded marketing consent"},409);
  if(input.kind==="retention"&&await tx.supportTicket.count({where:{userId:customer.id,status:{in:["open","in_progress"]}}}))throw json({error:"Resolve open service cases before retention follow-up"},409);
  const assigned=await tx.user.findFirst({where:{id:input.assigneeId,isActive:true,role:{in:["SUPER_ADMIN","OPERATIONS","SUPPORT"]}}});if(!assigned||!can(assigned.role,"support","manage",assigned.staffAccess))throw json({error:"Select active service staff"},400);
  const dueAt=new Date(input.dueDay+"T23:59:59.999+05:30"),now=new Date();if(!Number.isFinite(+dueAt)||new Date(+dueAt+19800000).toISOString().slice(0,10)!==input.dueDay||dueAt<now||+dueAt>+now+366*86400000)throw json({error:"Choose a valid due date within one year"},400);
  if(await tx.customerFollowUp.count({where:{customerId:customer.id,kind:input.kind,status:"open"}}))throw json({error:"An open follow-up of this type already exists"},409);
  const task=await tx.customerFollowUp.create({data:{customerId:customer.id,assigneeId:assigned.id,kind:input.kind,dueAt,note:input.note,createdBy:actor.id}});
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"crm.followup_create",entity:"customer_followup",entityId:task.id,after:JSON.stringify({customerId:customer.id,assigneeId:assigned.id,kind:task.kind,dueAt})}});return {task};
 }
 const existing=await tx.customerFollowUp.findUnique({where:{id:input.id}});if(!existing||existing.status!=="open"||existing.revision!==input.revision)throw json({error:"Task missing or changed; reload"},409);
 if(staff.role==="SUPPORT"&&existing.assigneeId!==actor.id)throw json({error:"Only assigned support staff may finish this task"},403);
 if(input.status==="completed"&&existing.kind==="retention"){await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${existing.customerId} FOR UPDATE`;const customer=await tx.user.findFirst({where:{id:existing.customerId,role:"CUSTOMER"},select:crmUserSelect});if(!customer||!marketingEligible(customer)||await tx.supportTicket.count({where:{userId:existing.customerId,status:{in:["open","in_progress"]}}}))throw json({error:"Retention eligibility changed; cancel the task"},409);}
 const task=await tx.customerFollowUp.update({where:{id:existing.id},data:{status:input.status,outcome:input.outcome,completedAt:new Date(),revision:{increment:1}}});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"crm.followup_"+input.status,entity:"customer_followup",entityId:task.id,after:JSON.stringify({status:task.status,revision:task.revision})}});return {task};
 },{timeout:15000,maxWait:10000});
}
