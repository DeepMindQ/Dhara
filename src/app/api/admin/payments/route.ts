// Payment management + reconciliation: transaction ledger with gateway
// references, charges, GST on charges, net settlement, settlement
// date/reference and reconciliation status. `action=sync` pulls fees, GST
// and settlement data straight from the Razorpay API; `action=reconcile`
// records manual settlement entries (COD / bank transfers).
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import type { SessionUser } from "@/lib/server/auth";
import { fetchRzpPayment, razorpayEnabled, captureMatches, rupeesToPaise } from "@/lib/server/razorpay";
import { z } from "zod";
import {cashLock} from "@/lib/server/cash-journal";
import { adjustedBankCredit } from "@/lib/server/settlement";
import { gatewayFeeBreakdown,parseRupees } from "@/lib/server/payment-money";
import type { Prisma } from "@prisma/client";

// Financial changes and their audit evidence must commit or roll back together.
async function paymentAudit(tx: Prisma.TransactionClient, actor: SessionUser, action: string, id: string, before: unknown, after: unknown) {
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action,entity:"payment",entityId:id,before:JSON.stringify(before),after:JSON.stringify(after)}});
}

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("payments", "view");
    const url = new URL(req.url);
    const status = url.searchParams.get("status") ?? "";
    const method = url.searchParams.get("method") ?? "";
    const q = url.searchParams.get("q")?.trim() ?? "";
    const page = Number(url.searchParams.get("page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? 20);
    if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(pageSize)||pageSize<5||pageSize>100)return json({error:"Invalid pagination"},400);

    const where: Prisma.PaymentWhereInput = {
      ...(status==="unreconciled"?{reconciled:false,status:{in:["success","partially_refunded","refunded"]}}:status && status !== "all" ? { status } : {}),
      ...(method && method !== "all" ? { method } : {}),
      ...(q
        ? {
            OR: [
              { gatewayPaymentId: { contains: q } },
              { gatewayOrderId: { contains: q } },
              { order: { orderNo: { contains: q } } },
              { order: { customerName: { contains: q } } },
            ],
          }
        : {}),
    };

    const [total, payments] = await Promise.all([
      db.payment.count({ where }),
      db.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { order: { select: { orderNo: true, customerName: true, status: true } },adjustments:true },
      }),
    ]);

    return json({ payments, total, page, pageSize });
  });
}

const reconcileSchema = z.object({
  action: z.literal("reconcile"),
  charges: z.string(),
  chargesGst: z.string(),
  netSettlement: z.string(),
  settlementDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  settlementRef: z.string().trim().min(3).max(60),
});

const syncSchema = z.object({ action: z.literal("sync") });

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("payments", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Payment id required" }, 400);
    const payment = await db.payment.findUnique({ where: { id }, include: { order: true } });
    if (!payment) return json({ error: "Payment not found" }, 404);
    const raw = await req.json().catch(() => null);
    const collect=z.object({action:z.literal("collect"),reference:z.string().trim().min(3).max(60)}).safeParse(raw);
    if(collect.success){
      if(payment.gateway==="razorpay"||!["cod","upi"].includes(payment.method))return json({error:"Only manual delivery payments can be recorded"},400);
      const updated=await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
        const order=await tx.order.findUniqueOrThrow({where:{id:payment.orderId}});
        if(order.status!=="delivered")throw json({error:"Delivery must be confirmed before collection"},409);
        const change=await tx.payment.updateMany({where:{id,status:"pending",amount:order.total},data:{status:"success",collectedAt:new Date(),settlementRef:collect.data.reference,reconciled:false}});
        if(change.count!==1)throw json({error:"Payment already recorded or amount changed"},409);
        const saved=await tx.payment.findUniqueOrThrow({where:{id}});
        await paymentAudit(tx,actor,"payment.manual_collection",id,{status:"pending"},{status:saved.status,reference:collect.data.reference});
        return saved;
      });
      return json({payment:updated});
    }
    const adjustment=z.object({action:z.literal("adjustment"),kind:z.enum(["refund","debit","credit"]),amount:z.string(),reference:z.string().trim().min(3).max(100),evidence:z.string().trim().min(8).max(500),refundId:z.string().optional()}).safeParse(raw);
    if(adjustment.success){
      const input=adjustment.data;let amountPaise;
      try{amountPaise=parseRupees(input.amount);if(!amountPaise)throw Error("zero");}catch{return json({error:"Invalid adjustment amount"},400);}
      const entry=await db.$transaction(async tx=>{
        await cashLock(tx);
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
        const fresh=await tx.payment.findUniqueOrThrow({where:{id}});
        if(fresh.reconciled||!["success","partially_refunded","refunded"].includes(fresh.status))throw json({error:"Settlement is closed or not captured"},409);
        if(input.kind==="refund"){
          const refund=input.refundId?await tx.refund.findFirst({where:{id:input.refundId,paymentId:id,status:"completed"}}):null;
          if(refund&&await tx.cashJournalEntry.count({where:{kind:"refund",sourceId:refund.id,reversedAt:null}}))throw json({error:"Refund already recorded as a separate bank debit; reverse cash evidence first if incorrect"},409);
          if(!refund||rupeesToPaise(refund.amount)!==amountPaise)throw json({error:"Select a matching completed refund"},409);
        }else if(input.refundId)throw json({error:"Refund link is only valid for a refund deduction"},400);
        if(await tx.settlementAdjustment.findFirst({where:{OR:[{paymentId:id,reference:input.reference},...(input.refundId?[{refundId:input.refundId}]:[])]}}))throw json({error:"Adjustment already recorded"},409);
        const saved=await tx.settlementAdjustment.create({data:{paymentId:id,kind:input.kind,amountPaise,reference:input.reference,evidence:input.evidence,refundId:input.refundId,createdBy:actor.id}});
        await paymentAudit(tx,actor,"payment.adjustment",id,null,{id:saved.id,amountPaise,kind:saved.kind,reference:saved.reference});
        return saved;
      });
      return json({adjustment:entry},201);
    }
    if (!["success","partially_refunded","refunded"].includes(payment.status)) return json({ error: "Only captured payments can be reconciled" }, 409);
    const sync = syncSchema.safeParse(raw);

    // Gateway-driven reconciliation: pull fee, GST and settlement from Razorpay.
    if (sync.success) {
      if (payment.gateway !== "razorpay" || !payment.gatewayPaymentId)
        return json({ error: "This payment has no gateway reference to sync" }, 400);
      if (payment.gatewayPaymentId.startsWith("sim_"))
        return json({ error: "Simulated payment — nothing to sync from the gateway" }, 400);
      if (!razorpayEnabled())
        return json({ error: "Razorpay is not configured" }, 503);
      let entity;
      try {
        entity = await fetchRzpPayment(payment.gatewayPaymentId);
      } catch (e) {
        return json({ error: (e as Error).message }, 502);
      }
      if (!payment.gatewayOrderId || !captureMatches(entity,{paymentId:payment.gatewayPaymentId,orderId:payment.gatewayOrderId,amountPaise:rupeesToPaise(payment.amount)})) return json({error:"Provider payment does not match captured record"},409);
      let fees;
      try { fees=gatewayFeeBreakdown(rupeesToPaise(payment.amount),entity.fee,entity.tax); } catch { return json({error:"Fee details unavailable or invalid; retry after capture"},409); }
      const updated = await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
        const fresh=await tx.payment.findUniqueOrThrow({where:{id}});
        if(fresh.reconciled||!["success","partially_refunded","refunded"].includes(fresh.status)||fresh.gatewayPaymentId!==payment.gatewayPaymentId||fresh.gatewayOrderId!==payment.gatewayOrderId||fresh.amount!==payment.amount||fresh.feePaise!==payment.feePaise||fresh.feeTaxPaise!==payment.feeTaxPaise)throw json({error:"Payment changed or already reconciled"},409);
        const saved=await tx.payment.update({where:{id},data:{...fees,feeSyncedAt:new Date()}});
        await paymentAudit(tx,actor,"payment.fee_sync",id,{feePaise:fresh.feePaise,feeTaxPaise:fresh.feeTaxPaise},{...fees,source:"razorpay-api"});
        return saved;
      });

      return json({ payment: updated });
    }

    const parsed = reconcileSchema.safeParse(raw);
    if (!parsed.success) return json({ error: "Check the reconciliation fields" }, 400);
    const input = parsed.data;

    let fees, bankNetPaise:number;
    try{
      const feeExTax=parseRupees(input.charges),tax=parseRupees(input.chargesGst);
      bankNetPaise=parseRupees(input.netSettlement);
      fees=gatewayFeeBreakdown(rupeesToPaise(payment.amount),feeExTax+tax,tax);
    }catch{return json({error:"Invalid reconciliation amounts"},400);}
    const date=new Date(input.settlementDate+"T00:00:00+05:30");
    if(!Number.isFinite(+date)||new Date(+date+19800000).toISOString().slice(0,10)!==input.settlementDate||date.getTime()>Date.now()) return json({error:"Bank credit must match gross less fee and GST; reconcile adjustments separately"},409);
    if(payment.gateway==="razorpay" && (payment.feePaise!==fees.feePaise || payment.feeTaxPaise!==fees.feeTaxPaise)) return json({error:"Sync provider fees before confirming bank credit"},409);
    const updated=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${payment.orderId} FOR UPDATE`;
      const fresh=await tx.payment.findUniqueOrThrow({where:{id}});
      if(!["success","partially_refunded","refunded"].includes(fresh.status)||fresh.reconciled||fresh.feePaise!==payment.feePaise||fresh.feeTaxPaise!==payment.feeTaxPaise) throw json({error:"Payment changed or already reconciled"},409);
      if(await tx.refund.count({where:{paymentId:id,status:"processing"}})) throw json({error:"In-flight refunds require separate settlement review"},409);
      const adjustments=await tx.settlementAdjustment.findMany({where:{paymentId:id}});
      let expected;try{expected=adjustedBankCredit(rupeesToPaise(fresh.amount),fees.feePaise,adjustments);}catch{throw json({error:"Settlement requires batch-level review"},409);}
      if(expected!==bankNetPaise)throw json({error:"Bank credit does not match gross, inclusive fees and recorded adjustments"},409);
      const saved=await tx.payment.update({where:{id},data:{...fees,bankNetPaise,settlementDate:date,settlementRef:input.settlementRef,reconciled:true}});
      await paymentAudit(tx,actor,"payment.bank_reconcile",id,{reconciled:false,feePaise:fresh.feePaise,feeTaxPaise:fresh.feeTaxPaise},{...fees,bankNetPaise,settlementRef:input.settlementRef,reconciled:true});
      return saved;
    });

    return json({ payment: updated });
  });
}
