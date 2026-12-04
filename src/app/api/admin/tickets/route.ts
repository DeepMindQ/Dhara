// Support ticket management (Section 2): assignment, responses, resolution.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("support", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const ticketNo = url.searchParams.get("ticket");
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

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
      ...(status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { ticketNo: { contains: q } },
              { subject: { contains: q } },
              { name: { contains: q } },
              { email: { contains: q } },
              { orderNo: { contains: q } },
            ],
          }
        : {}),
    };

    const [total, tickets] = await Promise.all([
      db.supportTicket.count({ where }),
      db.supportTicket.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return json({ tickets, total, page, pageSize });
  });
}

const patchSchema = z.object({
  ticketNo: z.string().min(3),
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
    const ticket = await db.supportTicket.findFirst({ where: { ticketNo: input.ticketNo } });
    if (!ticket) return json({ error: "Ticket not found" }, 404);

    if (input.action === "reply") {
      if (!input.message) return json({ error: "Message required" }, 400);
      const message=await db.$transaction(async tx=>{
        const updated=await tx.supportTicket.updateMany({where:{id:ticket.id,status:{in:["open","in_progress"]}},data:{status:"in_progress",updatedAt:new Date()}});
        if(updated.count!==1)throw json({error:"Ticket closed; reopen explicitly before replying"},409);
        return tx.ticketMessage.create({data:{ticketId:ticket.id,sender:"admin",authorName:actor.name,body:input.message!}});
      });
      await notify(
        ticket.userId,
        "ticket",
        `Support replied to ${ticket.ticketNo}`,
        input.message.slice(0, 160)
      );
      await audit(actor, "ticket.reply", "ticket", ticket.id);
      return json({ message }, 201);
    }

    if (input.action === "assign") {
      await db.supportTicket.update({
        where: { id: ticket.id },
        data: { assignedTo: actor.id, updatedAt: new Date() },
      });
      await audit(actor, "ticket.assign", "ticket", ticket.id, { after: { to: actor.name } });
      return json({ ok: true });
    }

    if (input.action === "status" && input.status) {
      const transitions:Record<string,string[]>={open:["in_progress","resolved","closed"],in_progress:["open","resolved","closed"],resolved:["open","closed"],closed:[]};
      if(!(transitions[ticket.status]??[]).includes(input.status))return json({error:"Invalid ticket status transition"},409);
      const changed=await db.supportTicket.updateMany({where:{id:ticket.id,status:ticket.status},data:{status:input.status,updatedAt:new Date()}});
      if(changed.count!==1)return json({error:"Ticket changed; refresh"},409);
      if (["resolved", "closed"].includes(input.status)) {
        await notify(ticket.userId, "ticket", `Ticket ${ticket.ticketNo} ${input.status}`, "Your support ticket has been updated. Contact support or raise a new ticket if further help is needed.");
      }
      await audit(actor, "ticket.status", "ticket", ticket.id, {
        before: { status: ticket.status },
        after: { status: input.status },
      });
      return json({ ok: true });
    }

    if (input.action === "priority" && input.priority) {
      await db.supportTicket.update({
        where: { id: ticket.id },
        data: { priority: input.priority, updatedAt: new Date() },
      });
      await audit(actor, "ticket.priority", "ticket", ticket.id, {
        before: { priority: ticket.priority },
        after: { priority: input.priority },
      });
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  });
}
