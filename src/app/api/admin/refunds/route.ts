// Refund management: approve, process (REAL Razorpay refund execution for
// gateway payments; manual UTR flow for COD/bank refunds), complete.
// Gateway refunds require verified refund.processed webhook evidence.
// Manual completion is restricted to non-gateway refunds. Finance-role gated.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { queueBusinessEmail } from "@/lib/server/outbox";
import { createRzpRefund, razorpayEnabled, rupeesToPaise } from "@/lib/server/razorpay";
import { z } from "zod";
import {paise,sumPaise,validMoney} from "@/lib/money";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("refunds", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim().slice(0,100) ?? "";
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(pageSize)||pageSize<5||pageSize>100)return json({error:"Invalid pagination"},400);

    const where: Prisma.RefundWhereInput = {
      ...(status==="open_queue"?{status:{in:["pending","approved","processing"]}}:status && status !== "all" ? { status } : {}),
      ...(q?{OR:[{refundNo:{contains:q,mode:"insensitive"}},{order:{orderNo:{contains:q,mode:"insensitive"}}},{order:{customerName:{contains:q,mode:"insensitive"}}}]}:{}),
    };

    const [total, refunds] = await Promise.all([
      db.refund.count({ where }),
      db.refund.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderNo: true, customerName: true, paymentMethod: true, email: true, userId: true } },
          returnReq: { select: { returnNo: true, type: true } },
        },
      }),
    ]);

    return json({ refunds, total, page, pageSize });
  });
}

const patchSchema = z.object({
  status: z.enum(["approved", "processing", "completed", "failed"]),
  reference: z.string().trim().max(60).optional(),
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("refunds", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Refund id required" }, 400);
    const refund = await db.refund.findUnique({
      where: { id },
      include: { order: true, payment: true },
    });
    if (!refund) return json({ error: "Refund not found" }, 404);
    if (refund.status === "completed")
      return json({ error: "Refund already completed" }, 409);

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid refund update" }, 400);
    const input = parsed.data;

    const realGateway = refund.order.paymentMethod === "razorpay" && !refund.payment?.gatewayPaymentId?.startsWith("sim_");
    if (realGateway && input.status === "completed") return json({error:"Gateway refund completion requires verified provider evidence"},409);
    if (realGateway && input.status === "processing" && (!razorpayEnabled() || !refund.payment?.gatewayPaymentId)) return json({error:"Gateway refund is unavailable"},503);
    const updated = await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${refund.orderId} FOR UPDATE`;
      const current=await tx.refund.findUniqueOrThrow({where:{id},include:{payment:true}});
      const allowed:Record<string,string[]>={pending:["approved","failed"],approved:["processing","failed"],processing:realGateway?[]:["completed"],failed:[]};
      if (!(allowed[current.status]??[]).includes(input.status)) throw json({error:"Refund transition unavailable; reconcile uncertain gateway outcomes before retrying"},409);
      if(input.status==="completed"&&((input.reference??current.reference)?.trim().length??0)<4&&!current.payment?.gatewayPaymentId?.startsWith("sim_"))throw json({error:"Manual payout reference required (at least four characters)"},400);
      if (input.status==="processing" || input.status==="completed") {
        const payment=current.payment;
        if (!payment || payment.orderId!==current.orderId || !["success","partially_refunded"].includes(payment.status) || !validMoney(current.amount) || current.amount<=0) throw json({error:"Captured payment required"},409);
        const other=await tx.refund.findMany({where:{paymentId:payment.id,id:{not:id},status:{in:["processing","completed"]}},select:{amount:true}});
        if (sumPaise(other.map(r=>r.amount))+paise(current.amount)>paise(payment.amount)) throw json({error:"Refund exceeds remaining captured amount"},409);
      }
      const changed=await tx.refund.update({where:{id},data:{status:input.status,reference:input.reference??current.reference,note:input.note??current.note,...(input.status==="completed"||input.status==="failed"?{processedAt:new Date()}:{}),...(realGateway && input.status==="processing"?{gateway:"razorpay"}:{})}});
      if(input.status==="completed" && current.payment){
        const sum=await tx.refund.findMany({where:{paymentId:current.payment.id,status:"completed"},select:{amount:true}});
        await tx.payment.update({where:{id:current.payment.id},data:{status:sumPaise(sum.map(r=>r.amount))===paise(current.payment.amount)?"refunded":"partially_refunded"}});
      }
      if(input.status==="completed") await queueBusinessEmail(tx,"refund:"+id,refund.order.email,"refund_processed",{name:refund.order.customerName,amount:`₹${refund.amount}`,orderNo:refund.order.orderNo,status:"processed",reference:changed.reference??"—"});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"refund."+input.status,entity:"refund",entityId:id,before:JSON.stringify({status:current.status}),after:JSON.stringify({status:changed.status,reference:changed.reference,amount:changed.amount,gatewayRefundId:changed.gatewayRefundId})}});
      if(refund.order.userId)await tx.notification.create({data:{userId:refund.order.userId,type:"refund",title:"Refund "+refund.refundNo+" — "+input.status,body:input.status==="completed"?"₹"+refund.amount+" has been recorded as refunded (ref "+(changed.reference??"—")+").":"Your refund of ₹"+refund.amount+" is now "+input.status+"."}});
      return changed;
    });
    // A durable processing claim precedes the external call. On unknown outcome,
    // do not release the balance or retry blindly; reconcile via provider first.
    let final=updated;
    if(realGateway && input.status==="processing"){
      try{
        const remote=await createRzpRefund(refund.payment!.gatewayPaymentId!,refund.amount,"normal",refund.id);
        if(!remote.id || remote.payment_id!==refund.payment!.gatewayPaymentId || remote.amount!==rupeesToPaise(refund.amount) || remote.currency!=="INR" || !["pending","processed"].includes(remote.status)) throw Error("Unmatched refund response");
        await db.$transaction(async tx=>{
          await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${refund.orderId} FOR UPDATE`;
          const current=await tx.refund.findUniqueOrThrow({where:{id}});
          if(current.status==="completed"&&current.gatewayRefundId===remote.id)return;
          if(current.status!=="processing"||(current.gatewayRefundId&&current.gatewayRefundId!==remote.id))throw Error("Refund state changed");
          await tx.refund.update({where:{id},data:{gatewayRefundId:remote.id,reference:remote.id,note:"Awaiting verified refund webhook"}});
          await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"refund.gateway_linked",entity:"refund",entityId:id,after:JSON.stringify({gatewayRefundId:remote.id})}});
        });
        final=await db.refund.findUniqueOrThrow({where:{id}});
      }catch{
        await db.refund.updateMany({where:{id,status:"processing"},data:{note:"Gateway outcome uncertain — finance reconciliation required. Do not issue another refund."}});
        return json({error:"Refund outcome uncertain; check Razorpay dashboard before further action"},502);
      }
    }

    return json({ refund: final });
  });
}
