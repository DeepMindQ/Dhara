// Customer support tickets (Section 1): raise, view, reply, track status.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import {randomUUID} from "node:crypto";

const createSchema = z.object({
  subject: z.string().trim().min(5).max(120),
  category: z.enum(["order", "payment", "delivery", "return", "product", "other"]),
  orderNo: z.string().trim().max(20).optional().or(z.literal("")),
  message: z.string().trim().min(10).max(2000),
});

const replySchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export async function GET(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const ticketNo = url.searchParams.get("ticket");

    if (ticketNo) {
      const ticket = await db.supportTicket.findFirst({
        where: { ticketNo, userId: user.id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
      if (!ticket) return json({ error: "Ticket not found" }, 404);
      return json({ ticket });
    }

    const tickets = await db.supportTicket.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      include: { messages: { select: { createdAt: true } } },
    });
    return json({ tickets });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const url = new URL(req.url);
    const ticketNo = url.searchParams.get("ticket");

    if (ticketNo) {
      // reply to an existing ticket
      const parsed = replySchema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return json({ error: "Write a message first" }, 400);
      const ticket = await db.supportTicket.findFirst({
        where: { ticketNo, userId: user.id },
      });
      if (!ticket) return json({ error: "Ticket not found" }, 404);
      if (["resolved", "closed"].includes(ticket.status))
        return json({ error: "This ticket is closed — raise a new one" }, 409);
      const message=await db.$transaction(async tx=>{
        const updated=await tx.supportTicket.updateMany({where:{id:ticket.id,userId:user.id,status:{in:["open","in_progress"]}},data:{status:"open",updatedAt:new Date()}});
        if(updated.count!==1)throw json({error:"Ticket closed or changed"},409);
        return tx.ticketMessage.create({data:{ticketId:ticket.id,sender:"customer",authorName:user.name,body:parsed.data.message}});
      });
      return json({ message }, 201);
    }

    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the ticket form" }, 400);
    const input = parsed.data;

    if(input.orderNo&&!await db.order.findFirst({where:{orderNo:input.orderNo,userId:user.id}}))return json({error:"Order not found in your account"},404);
    const newTicketNo = "TKT-"+randomUUID();
    const ticket = await db.supportTicket.create({
      data: {
        ticketNo: newTicketNo,
        userId: user.id,
        name: user.name,
        email: user.email,
        category: input.category,
        subject: input.subject,
        orderNo: input.orderNo || null,
        messages: {
          create: { sender: "customer", authorName: user.name, body: input.message },
        },
      },
      include: { messages: true },
    });
    return json({ ticket }, 201);
  });
}

export async function PATCH(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const body = z
      .object({ ticketNo: z.string().min(3), action: z.enum(["close"]) })
      .safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "Invalid request" }, 400);
    const ticket = await db.supportTicket.findFirst({
      where: { ticketNo: body.data.ticketNo, userId: user.id },
    });
    if (!ticket) return json({ error: "Ticket not found" }, 404);
    await db.supportTicket.update({
      where: { id: ticket.id },
      data: { status: "closed", updatedAt: new Date() },
    });
    await notify(user.id, "ticket", `Ticket ${ticket.ticketNo} closed`, "You can raise a new ticket anytime.");
    return json({ ok: true });
  });
}
