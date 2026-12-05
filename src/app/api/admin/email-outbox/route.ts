import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {z} from "zod";
export async function GET(){
 return guarded(async()=>{
  await requireRole("settings","manage");
  const [rows,counts]=await Promise.all([db.emailOutbox.findMany({orderBy:{createdAt:"desc"},take:100,select:{id:true,recipient:true,templateKey:true,status:true,attempts:true,lastError:true,providerId:true,createdAt:true,nextAttemptAt:true}}),db.emailOutbox.groupBy({by:["status"],_count:{_all:true}})]);
  return json({rows,counts});
 });
}
export async function PATCH(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("settings","manage");
  const body=z.object({id:z.string().max(250),action:z.enum(["acknowledge","retry"]),note:z.string().trim().min(8).max(300)}).safeParse(await req.json().catch(()=>null));
  if(!body.success)return json({error:"Select a message and record review evidence"},400);
  return db.$transaction(async tx=>{
  const row=await tx.emailOutbox.findUnique({where:{id:body.data.id}});
  if(!row||row.status!=="failed")return json({error:"Only failed messages can be reviewed"},409);
  // No new provider key or retries beyond the original deduplication window.
  if(body.data.action==="retry"&&(!row.firstAttemptAt||Date.now()-+row.firstAttemptAt>=22*3600000))return json({error:"Provider dedupe window expired; inspect provider history and contact customer manually"},409);
  const changed=await tx.emailOutbox.updateMany({where:{id:row.id,status:"failed",attempts:row.attempts},data:body.data.action==="acknowledge"?{status:"reviewed",html:"",subject:"",lastError:"Reviewed by administrator"}:{status:"pending",attempts:Math.min(row.attempts,5),nextAttemptAt:new Date(),lastError:"Administrator approved retry"}});
  if(changed.count!==1)return json({error:"Message changed"},409);
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"email."+body.data.action,entity:"emailOutbox",entityId:row.id,after:JSON.stringify({note:body.data.note})}});
  return json({ok:true});
  });
 });
}
