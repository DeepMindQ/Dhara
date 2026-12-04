// Returns management (Section 2): review, approve or reject return and
// replacement requests. Approval triggers refund creation.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { queueBusinessEmail } from "@/lib/server/outbox";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("returns", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 20)));

    const where: Prisma.ReturnRequestWhereInput = {
      ...(status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { returnNo: { contains: q } },
              { order: { orderNo: { contains: q } } },
              { user: { name: { contains: q } } },
              { user: { email: { contains: q } } },
            ],
          }
        : {}),
    };

    const [total, requests] = await Promise.all([
      db.returnRequest.count({ where }),
      db.returnRequest.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderNo: true, total: true, customerName: true, city: true } },
          user: { select: { name: true, email: true, phone: true } },
          refunds: true,
        },
      }),
    ]);

    return json({
      requests: requests.map((r) => ({
        ...r,
        photos: r.photos ? JSON.parse(r.photos) : [],
        items: JSON.parse(r.items),
      })),
      total,
      page,
      pageSize,
    });
  });
}

const patchSchema = z.object({
  status: z.enum(["approved", "rejected", "picked_up", "completed", "cancelled"]),
  adminNote: z.string().trim().max(500).optional(),
  createRefund: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("returns", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Return id required" }, 400);
    const request = await db.returnRequest.findUnique({
      where: { id },
      include: { order: true, refunds: true },
    });
    if (!request) return json({ error: "Return not found" }, 404);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;

    const refund=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${request.orderId} FOR UPDATE`;
      const current=await tx.returnRequest.findUniqueOrThrow({where:{id},include:{refunds:true,order:{include:{items:true}}}});
      const transitions:Record<string,string[]>={requested:["approved","rejected","cancelled"],approved:["picked_up","cancelled"],picked_up:["completed"]};
      if(!(transitions[current.status]??[]).includes(input.status))throw json({error:"Return status changed or transition unavailable"},409);
      if(["rejected","cancelled"].includes(input.status)){
        if(current.refunds.length||!current.allocationSnapshot)throw json({error:"Legacy or financial exception; review manually"},409);
        const allocations=JSON.parse(current.allocationSnapshot) as {id:string;qty:number}[];
        for(const item of allocations){
          const changed=await tx.orderItem.updateMany({where:{id:item.id,orderId:current.orderId,qtyReturned:{gte:item.qty}},data:{qtyReturned:{decrement:item.qty}}});
          if(changed.count!==1)throw json({error:"Return quantity reconciliation required"},409);
        }
      }
      let refund:{refundNo:string}|null=null;
      // No refund execution before the returned goods are received and accepted.
      if(input.status==="completed"&&current.type==="return"&&current.refundable>0){
        if(current.refunds.length)throw json({error:"Refund already exists; review before completion"},409);
        const payment=await tx.payment.findFirst({where:{orderId:current.orderId,status:{in:["success","partially_refunded"]}}});
        if(!payment)throw json({error:"Finance must record the original payment before issuing a refund"},409);
        const prior=await tx.refund.aggregate({where:{paymentId:payment.id,status:{not:"failed"}},_sum:{amount:true}});
        if((prior._sum.amount??0)+current.refundable>payment.amount)throw json({error:"Refund exceeds remaining payment"},409);
        refund=await tx.refund.create({data:{refundNo:"RFD-"+randomUUID(),paymentId:payment.id,returnId:current.id,orderId:current.orderId,amount:current.refundable,status:"pending",method:payment.gateway==="razorpay"?"original":"bank"}});
      }
      await tx.returnRequest.update({where:{id},data:{status:input.status,adminNote:input.adminNote??current.adminNote,processedAt:new Date()}});
      if(input.status==="completed"&&current.type==="return"&&current.order.items.every(i=>i.qtyReturned+i.qtyCancelled>=i.qty)){
        // All remaining units have been returned; partial returns keep delivered status.
        await tx.order.update({where:{id:current.orderId},data:{status:"returned"}});
      }
      await queueBusinessEmail(tx,"return:"+id+":"+input.status,current.order.email,"return_update",{name:current.order.customerName,type:current.type,returnNo:current.returnNo,status:input.status,note:input.adminNote??""});
      return refund;
    });

    await notify(
      request.userId,
      "return",
      `Return ${request.returnNo} — ${input.status}`,
      input.adminNote || `Your ${request.type} request is now ${input.status}.`
    );
    await audit(actor, `return.${input.status}`, "return", request.id, {
      before: { status: request.status },
      after: { status: input.status, note: input.adminNote },
    });

    return json({ ok: true, refund });
  });
}
