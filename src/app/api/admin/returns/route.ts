// Returns management (Section 2): review, approve or reject return and
// replacement requests. Approval triggers refund creation.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import {validAwb} from "@/lib/tracking";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import {paise,sumPaise} from "@/lib/money";
import {packUnitCost} from "@/lib/server/pack-costs";
import { planAndReserveBatches, InsufficientStockError, StockConflictError } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import { queueBusinessEmail } from "@/lib/server/outbox";
import {fullyReturned} from "@/lib/return-policy";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("returns", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(pageSize)||pageSize<5||pageSize>100)return json({error:"Invalid pagination"},400);

    const where: Prisma.ReturnRequestWhereInput = {
      ...(status && status !== "all" ? { status } : {}),
      ...(q
        ? {
            OR: [
              { returnNo: { contains: q,mode:"insensitive" } },
              { order: { orderNo: { contains: q,mode:"insensitive" } } },
              { user: { name: { contains: q,mode:"insensitive" } } },
              { user: { email: { contains: q,mode:"insensitive" } } },
            ],
          }
        : {}),
    };

    const [total, requests] = await db.$transaction(async tx=>Promise.all([
      tx.returnRequest.count({ where }),
      tx.returnRequest.findMany({
        where,
        orderBy: [{ createdAt: "desc" },{id:"asc"}],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderNo: true, total: true, customerName: true, city: true } },
          user: { select: { name: true, email: true, phone: true } },
          refunds: true,
        },
      }),
    ]),{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});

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
  status: z.enum(["approved", "rejected", "picked_up", "replacement_shipped", "completed", "cancelled"]),
  courier:z.string().trim().min(2).max(60).optional(),
  trackingNumber:z.string().trim().refine(validAwb,"Invalid courier AWB").optional(),
  expectedStatus:z.string().optional(),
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

    const settings=await getSettings();
    const refund=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${request.orderId} FOR UPDATE`;
      const current=await tx.returnRequest.findUniqueOrThrow({where:{id},include:{refunds:true,order:{include:{items:true}}}});
      if(input.expectedStatus&&current.status!==input.expectedStatus)throw json({error:"Return changed; refresh before submitting"},409);
      const transitions:Record<string,string[]>={requested:["approved","rejected","cancelled"],approved:["picked_up","cancelled"],picked_up:current.type==="replacement"?["replacement_shipped"]:["completed"],replacement_shipped:["completed"]};
      if(!(transitions[current.status]??[]).includes(input.status))throw json({error:"Return status changed or transition unavailable"},409);
      if(["rejected","cancelled"].includes(input.status)){
        if(current.refunds.length||!current.allocationSnapshot)throw json({error:"Legacy or financial exception; review manually"},409);
        const allocations=JSON.parse(current.allocationSnapshot) as {id:string;qty:number}[];
        for(const item of allocations){
          const changed=await tx.orderItem.updateMany({where:{id:item.id,orderId:current.orderId,qtyReturned:{gte:item.qty}},data:{qtyReturned:{decrement:item.qty}}});
          if(changed.count!==1)throw json({error:"Return quantity reconciliation required"},409);
        }
      }
      let shipment:string|undefined;
      if(input.status==="replacement_shipped"){
        if(!input.courier||!input.trackingNumber||!current.allocationSnapshot||current.replacementShipment)throw json({error:"Replacement requires tracking and valid original allocations"},400);
        const requested=JSON.parse(current.allocationSnapshot) as {id:string;qty:number}[];
        const grouped=new Map<string,{productId:string;packId:string;qty:number}>();
        for(const line of requested){
          const original=current.order.items.find(i=>i.id===line.id);
          if(!original?.batchId||!original.productId)throw json({error:"Original batch not available; manual traceability review required"},409);
          const batch=await tx.productBatch.findUnique({where:{id:original.batchId}});
          if(!batch)throw json({error:"Original batch missing"},409);
          const key=original.productId+":"+batch.packId;
          const old=grouped.get(key);grouped.set(key,{productId:original.productId,packId:batch.packId,qty:(old?.qty??0)+line.qty});
        }
        try{
          await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${current.returnNo},true)`;
          for(const pid of [...new Set([...grouped.values()].map(v=>v.productId))].sort()){
            await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${pid} FOR SHARE`;
            if(!await tx.product.findFirst({where:{id:pid,isActive:true}}))throw json({error:"Replacement product unavailable; resolve with customer support"},409);
          }
          const allocations=await planAndReserveBatches(tx,[...grouped.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,v])=>v),settings.minShelfLifeDays);
          for(const allocation of allocations)for(const slice of allocation.slices){
            const cost=await packUnitCost(tx,allocation.productId,allocation.packId);
            await tx.replacementCost.create({data:{returnId:current.id,orderId:current.orderId,batchId:slice.batchId,qty:slice.qty,unitCostPaise:cost}});
          }
          shipment=JSON.stringify({courier:input.courier,trackingNumber:input.trackingNumber,dispatchedAt:new Date(),allocations});
        }catch(e){if(e instanceof InsufficientStockError||e instanceof StockConflictError)throw json({error:"Replacement stock unavailable; refresh inventory"},409);throw e;}
      }
      let refund:{refundNo:string}|null=null;
      // No refund execution before the returned goods are received and accepted.
      if(input.status==="completed"&&current.type==="return"&&current.refundable>0){
        if(current.refunds.length)throw json({error:"Refund already exists; review before completion"},409);
        const payment=await tx.payment.findFirst({where:{orderId:current.orderId,status:{in:["success","partially_refunded"]}}});
        if(!payment)throw json({error:"Finance must record the original payment before issuing a refund"},409);
        const prior=await tx.refund.findMany({where:{paymentId:payment.id,status:{not:"failed"}},select:{amount:true}});
        if(sumPaise(prior.map(r=>r.amount))+paise(current.refundable)>paise(payment.amount))throw json({error:"Refund exceeds remaining payment"},409);
        refund=await tx.refund.create({data:{refundNo:"RFD-"+randomUUID(),paymentId:payment.id,returnId:current.id,orderId:current.orderId,amount:current.refundable,status:"pending",method:payment.gateway==="razorpay"?"original":"bank"}});
      }
      await tx.returnRequest.update({where:{id},data:{status:input.status,adminNote:input.adminNote??current.adminNote,processedAt:new Date(),...(shipment?{replacementShipment:shipment}:{}),...(current.type==="replacement"&&input.status==="completed"?{replacementDeliveredAt:new Date()}: {})}});
      if(input.status==="completed"&&current.type==="return"){
        const completed=await tx.returnRequest.findMany({where:{orderId:current.orderId,status:"completed"},select:{type:true,allocationSnapshot:true}});
        if(fullyReturned(current.order.items,completed))await tx.order.update({where:{id:current.orderId},data:{status:"returned"}});
      }
      await queueBusinessEmail(tx,"return:"+id+":"+input.status,current.order.email,"return_update",{name:current.order.customerName,type:current.type,returnNo:current.returnNo,status:input.status,note:shipment?`Courier ${input.courier}; tracking ${input.trackingNumber}`:input.adminNote??""});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"return."+input.status,entity:"return",entityId:current.id,before:JSON.stringify({status:current.status}),after:JSON.stringify({status:input.status,note:input.adminNote})}});
      if(current.userId)await tx.notification.create({data:{userId:current.userId,type:"return",title:`Return ${current.returnNo} — ${input.status}`,body:input.adminNote||`Your ${current.type} request is now ${input.status}.`}});
      return refund;
    });

    return json({ ok: true, refund });
  });
}
