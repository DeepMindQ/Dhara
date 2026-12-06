// Support ticket management (Section 2): assignment, responses, resolution.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const ticketNo = url.searchParams.get("ticket");
    const actor=await requireRole("support","view");
    const filters=z.object({page:z.coerce.number().int().min(1).max(100000),pageSize:z.coerce.number().int().min(5).max(100),priority:z.enum(["all","low","normal","high"]),assignment:z.enum(["all","mine","unassigned"])}).safeParse({page:url.searchParams.get("page")??1,pageSize:url.searchParams.get("pageSize")??20,priority:url.searchParams.get("priority")??"all",assignment:url.searchParams.get("assignment")??"all"});
    if(!filters.success||q.length>120||!["","all","open_queue","open","in_progress","resolved","closed"].includes(status))return json({error:"Invalid support queue filters"},400);
    const {page,pageSize,priority,assignment}=filters.data;

    if (ticketNo) {
      const ticket = await db.supportTicket.findFirst({
        where: { ticketNo },
        include: {
          messages: { orderBy: { createdAt: "asc" } },
          user: { select: { name: true, email: true, phone: true } },
        },
      });
      if (!ticket) return json({ error: "Ticket not found" }, 404);
      return json({ ticket });
    }

    const where: Prisma.SupportTicketWhereInput = {
      ...(priority!=="all"?{priority}:{}),...(assignment==="mine"?{assignedTo:actor.id}:assignment==="unassigned"?{assignedTo:null}:{}),
      ...(status==="open_queue"?{status:{in:["open","in_progress"]}}:status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { ticketNo: { contains: q,mode:"insensitive" } },
              { subject: { contains: q,mode:"insensitive" } },
              { name: { contains: q,mode:"insensitive" } },
              { email: { contains: q,mode:"insensitive" } },
              { orderNo: { contains: q,mode:"insensitive" } },
            ],
          }
        : {}),
    };

    const result=await db.$transaction(async tx=>{
    const [total, tickets,open,high,unassigned,mine] = await Promise.all([
      tx.supportTicket.count({ where }),
      tx.supportTicket.findMany({
        where,
        orderBy: [{updatedAt:"desc"},{id:"asc"}],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      tx.supportTicket.count({where:{status:{in:["open","in_progress"]}}}),tx.supportTicket.count({where:{status:{in:["open","in_progress"]},priority:"high"}}),tx.supportTicket.count({where:{status:{in:["open","in_progress"]},assignedTo:null}}),tx.supportTicket.count({where:{status:{in:["open","in_progress"]},assignedTo:actor.id}}),
    ]);
    return {tickets,total,page,pageSize,queue:{open,high,unassigned,mine}};
    },{isolationLevel:"RepeatableRead",timeout:15000,maxWait:10000});
    return json(result);
  });
}

const patchSchema = z.object({
  ticketNo: z.string().min(3),
  expectedUpdatedAt:z.string().datetime().optional(),
  action: z.enum(["reply", "assign", "status", "priority"]),
  message: z.string().trim().min(1).max(2000).optional(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("support", "manage");
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid ticket action" }, 400);
    const input = parsed.data;
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "SupportTicket" WHERE "ticketNo" = ${input.ticketNo} FOR UPDATE`;
      const ticket=await tx.supportTicket.findUnique({where:{ticketNo:input.ticketNo}});
      if(!ticket)throw json({error:"Ticket not found"},404);
      if(input.expectedUpdatedAt&&+new Date(input.expectedUpdatedAt)!==+ticket.updatedAt)throw json({error:"Ticket changed; refresh before submitting"},409);
      const record=async(action:string,before:unknown,after:unknown)=>tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"ticket."+action,entity:"ticket",entityId:ticket.id,before:JSON.stringify(before),after:JSON.stringify(after)}});
      // Ensure revision timestamps change even for consecutive updates within one millisecond.
      const stamp=new Date(Math.max(Date.now(),+ticket.updatedAt+1));
      if(input.action==="reply"){
        if(!input.message)throw json({error:"Message required"},400);
        if(!["open","in_progress"].includes(ticket.status))throw json({error:"Ticket closed; reopen explicitly before replying"},409);
        await tx.supportTicket.update({where:{id:ticket.id},data:{status:"in_progress",updatedAt:stamp}});
        const message=await tx.ticketMessage.create({data:{ticketId:ticket.id,sender:"admin",authorName:actor.name,body:input.message}});
        await record("reply",{status:ticket.status},{messageId:message.id,status:"in_progress"});
        if(ticket.userId)await tx.notification.create({data:{userId:ticket.userId,type:"ticket",title:"Support replied to "+ticket.ticketNo,body:input.message.slice(0,160)}});
        return {message};
      }
      if(input.action==="assign"){
        if(!["open","in_progress"].includes(ticket.status))throw json({error:"Only active tickets can be assigned"},409);
        await tx.supportTicket.update({where:{id:ticket.id},data:{assignedTo:actor.id,updatedAt:stamp}});
        await record("assign",{assignedTo:ticket.assignedTo},{assignedTo:actor.id});return {ok:true};
      }
      if(input.action==="status"&&input.status){
        const transitions:Record<string,string[]>={open:["in_progress","resolved","closed"],in_progress:["open","resolved","closed"],resolved:["open","closed"],closed:[]};
        if(!(transitions[ticket.status]??[]).includes(input.status))throw json({error:"Invalid ticket status transition"},409);
        await tx.supportTicket.update({where:{id:ticket.id},data:{status:input.status,updatedAt:stamp}});
        await record("status",{status:ticket.status},{status:input.status});
        if(ticket.userId&&["resolved","closed"].includes(input.status))await tx.notification.create({data:{userId:ticket.userId,type:"ticket",title:"Ticket "+ticket.ticketNo+" "+input.status,body:"Your support ticket has been updated. Contact support or raise a new ticket if further help is needed."}});
        return {ok:true};
      }
      if(input.action==="priority"&&input.priority){
        if(!["open","in_progress"].includes(ticket.status))throw json({error:"Only active tickets can change priority"},409);
        await tx.supportTicket.update({where:{id:ticket.id},data:{priority:input.priority,updatedAt:stamp}});
        await record("priority",{priority:ticket.priority},{priority:input.priority});return {ok:true};
      }
      throw json({error:"Unknown action"},400);
    },{timeout:15000,maxWait:10000});
    return json(result,input.action==="reply"?201:200);
  });
}
