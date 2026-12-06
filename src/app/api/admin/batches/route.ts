// Batch (lot) management for the inventory module: create batches, adjust
// stock, quarantine and recall — including recall blast-radius queries and
// customer notifications. RBAC: `inventory` module.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit } from "@/lib/server/audit";
import { packsOf } from "@/lib/server/orders";
import { batchAffectedOrders, recallBatch } from "@/lib/server/inventory";
import { notify } from "@/lib/server/notify";
import { z } from "zod";
import { env } from "@/lib/env";
import { getSettings } from "@/lib/server/settings";
import type { Prisma } from "@prisma/client";
import { catalogueLock } from "@/lib/server/catalogue-management";
import {parseBatchDate} from "@/lib/batch-dates";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("inventory", "view");
    const url = new URL(req.url);
    const productId = url.searchParams.get("productId");

    if (productId) {
      const product = await db.product.findFirst({
        where: { OR: [{ id: productId }, { slug: productId }] },
      });
      if (!product) return json({ error: "Product not found" }, 404);
      const batches = await db.productBatch.findMany({
        where: { productId: product.id },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      });
      return json({
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          packs: packsOf(product).map(({ id, label, sku }) => ({ id, label, sku })),
        },
        batches,
      });
    }

    // Complete searchable register: pagination is explicit, never a silent truncation.
    const filters=z.object({page:z.coerce.number().int().min(1).max(100000),pageSize:z.coerce.number().int().min(1).max(500),q:z.string().trim().max(120),status:z.enum(["all","active","depleted","quarantined","recalled"])}).safeParse({page:url.searchParams.get("page")??1,pageSize:url.searchParams.get("pageSize")??500,q:url.searchParams.get("q")??"",status:url.searchParams.get("status")??"all"});
    if(!filters.success)return json({error:"Invalid batch register filters"},400);
    const {page,pageSize,q,status}=filters.data,now=Date.now();
    const result=await db.$transaction(async tx=>{
      const settings=await getSettings(tx),cutoff=now+settings.minShelfLifeDays*86400000;
      const products=await tx.product.findMany({select:{id:true,name:true,slug:true,packs:true,isActive:true}});
      const productMap=new Map(products.map(p=>[p.id,p]));
      const matches=products.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())||p.slug.toLowerCase().includes(q.toLowerCase())).map(p=>p.id);
      const where:Prisma.ProductBatchWhereInput={...(status!=="all"?{status}:{}),...(q?{OR:[{productId:{in:matches}},{batchCode:{contains:q,mode:"insensitive"}},{sku:{contains:q,mode:"insensitive"}}]}:{})};
      const [total,batches]=await Promise.all([tx.productBatch.count({where}),tx.productBatch.findMany({where,orderBy:[{status:"asc"},{bestBefore:{sort:"asc",nulls:"last"}},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize})]);
      return {total,minShelfLifeDays:settings.minShelfLifeDays,batches:batches.map(b=>{
        const product=productMap.get(b.productId),pack=product&&packsOf(product).some(pk=>pk.id===b.packId);
        const reason=b.qty<=0?"Empty":b.status!=="active"?b.status:!product?.isActive||!pack?"Product or pack unavailable":!b.bestBefore&&env.isProduction?"Missing best-before":b.bestBefore&&+b.bestBefore<=now?"Expired":b.bestBefore&&+b.bestBefore<=cutoff?"Insufficient shelf life":null;
        return {...b,productName:product?.name??"—",productSlug:product?.slug??"",sellableQty:reason?0:b.qty,eligibilityReason:reason};
      })};
    },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
    return json({...result,page,pageSize,asOf:new Date(now).toISOString()});
  });
}

const createSchema = z.object({
  productId: z.string().min(1),
  packId: z.string().min(1),
  batchCode: z.string().trim().min(2).max(40),
  mfgDate: z.string().optional().or(z.literal("")),
  bestBefore: z.string().optional().or(z.literal("")),
  qty: z.number().int().min(0).max(100000),
  note: z.string().trim().max(200).optional(),
  receipt:z.object({supplierId:z.string().min(1),reference:z.string().trim().min(2).max(100),unitCostPaise:z.number().int().min(0).max(2147483647)}).optional(),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("inventory", "manage");
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Check the batch details" }, 400);
    const input = parsed.data;

    const product = await db.product.findUnique({ where: { id: input.productId } });
    if (!product) return json({ error: "Product not found" }, 404);
    const pack = packsOf(product).find((p) => p.id === input.packId);
    if (!pack) return json({ error: "Pack not found for this product" }, 400);

    const dupe = await db.productBatch.findUnique({ where: { batchCode: input.batchCode } });
    if (dupe) return json({ error: `Batch code ${input.batchCode} already exists` }, 409);

    const bestBefore = input.bestBefore ? parseBatchDate(input.bestBefore) : null;
    const mfgDate = input.mfgDate ? parseBatchDate(input.mfgDate) : null;
    if ((input.bestBefore && !bestBefore) || (input.mfgDate && !mfgDate) || (mfgDate && +mfgDate>Date.now()) || (bestBefore && mfgDate && bestBefore<=mfgDate) || (env.isProduction && (!bestBefore || !mfgDate))) return json({error:"Enter valid manufacturing and best-before dates in chronological order"},400);
    if (bestBefore && bestBefore.getTime() < Date.now())
      return json({ error: "Best-before date is already in the past — this batch cannot be sold" }, 400);

    if(input.receipt)return json({error:"Supplier receipts are outside the online store scope. Add online stock directly."},403);
    const batch = await db.$transaction(async tx=>{
      await catalogueLock(tx);
      const current=await tx.product.findUnique({where:{id:input.productId}});
      const currentPack=current&&packsOf(current).find(pk=>pk.id===input.packId);
      if(!current||!currentPack)throw json({error:"Product or pack changed; refresh"},409);
      if(await tx.productBatch.findUnique({where:{batchCode:input.batchCode}}))throw json({error:"Batch code already exists"},409);
      await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${actor.id},true)`;
      const created=await tx.productBatch.create({
      data: {
        productId: product.id,
        packId: pack.id,
        packLabel: currentPack.label,
        sku: currentPack.sku ?? `${current.slug}-${currentPack.id}`,
        batchCode: input.batchCode,
        mfgDate,
        bestBefore,
        qty: input.qty,
        note: input.note ?? null,
      },
    });
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"batch.create",entity:"productBatch",entityId:created.id,after:JSON.stringify({batchCode:created.batchCode,qty:created.qty,bestBefore:created.bestBefore})}});
      return created;
    });
    return json({ ok: true, batch }, 201);
  });
}

const patchSchema = z.object({
  batchId: z.string().min(1),
  action: z.enum(["adjust", "recall", "quarantine", "reactivate"]),
  delta: z.number().int().min(-100000).max(100000).optional(),
  expectedQty:z.number().int().min(0).optional(),
  expectedStatus:z.enum(["active","depleted","quarantined","recalled"]).optional(),
  reason:z.enum(["count_correction","damage","write_off"]).optional(), // adjust: signed quantity correction
  note: z.string().trim().max(300).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("inventory", "manage");
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;

    const batch = await db.productBatch.findUnique({ where: { id: input.batchId } });
    if (!batch) return json({ error: "Batch not found" }, 404);

    if (input.action === "adjust") {
      if (typeof input.delta !== "number" || input.delta === 0)
        return json({ error: "Provide a non-zero quantity adjustment" }, 400);
      if(!input.reason||!input.note||input.note.length<3)return json({error:"Adjustment reason and evidence are required"},400);
      if(input.delta>0&&input.reason!=="count_correction")return json({error:"Damage and write-off must reduce stock"},400);
      if((input.expectedQty!==undefined&&input.expectedQty!==batch.qty)||(input.expectedStatus!==undefined&&input.expectedStatus!==batch.status))return json({error:"Stock changed since the form opened. Close, refresh and review the current quantity."},409);
      const newQty = batch.qty + input.delta;
      if(newQty>100000)return json({error:"Batch quantity cannot exceed 100,000 units"},400);
      if (newQty < 0)
        return json({ error: `Adjustment would make stock negative (current ${batch.qty})` }, 400);
      const updated = await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT set_config('dhara.stock_kind',${input.reason!},true),set_config('dhara.stock_reference',${actor.id},true)`;
        const changed=await tx.productBatch.updateMany({
        where: { id: batch.id, qty: batch.qty, status: batch.status },
        data: {
          qty: { increment: input.delta },
          ...(["recalled","quarantined"].includes(batch.status)?{}:newQty === 0 ? { status: "depleted" } : batch.status === "depleted" && newQty > 0 ? { status: "active" } : {}),
          note: input.note ?? batch.note,
        },
      });
      if(changed.count!==1)throw json({error:"Stock changed; refresh and retry adjustment"},409);
      const row=await tx.productBatch.findUniqueOrThrow({where:{id:batch.id}});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"batch.adjust",entity:"productBatch",entityId:batch.id,before:JSON.stringify({qty:batch.qty,status:batch.status}),after:JSON.stringify({qty:row.qty,status:row.status,reason:input.reason,note:input.note})}});
      return row;
      });
      return json({ ok: true, batch: updated });
    }

    if (input.action === "quarantine") {
      if (batch.status === "recalled") return json({error:"A recalled batch cannot be reclassified"},409);
      const changed = await db.productBatch.updateMany({where:{id:batch.id,status:batch.status},data:{status:"quarantined",note:input.note ?? "Quarantined"}});
      if (changed.count !== 1) return json({error:"Batch changed; refresh"},409);
      await audit(actor,"batch.quarantine","productBatch",batch.id);
      return json({ok:true,batch:await db.productBatch.findUnique({where:{id:batch.id}})});
    }
    if (input.action === "recall") {
      const status = "recalled";
      const { batch: updated, affected } = await recallBatch(
        batch.id,
        input.note ?? "Recalled by the store"
      );
      const product = await db.product.findUnique({ where: { id: batch.productId } });
      // Notify every customer whose order contains this batch (recall notice).
      const notified = new Map<string, { orderNo: string; userId: string | null; email: string | null }>();
      for (const item of affected) {
        if (item.order.userId && !notified.has(item.order.userId)) {
          notified.set(item.order.userId, {
            orderNo: item.order.orderNo,
            userId: item.order.userId,
            email: null,
          });
        }
      }
      for (const [, info] of notified) {
        await notify(
          info.userId,
          "recall",
          `Recall notice: ${product?.name ?? "a product you ordered"}`,
          `Batch ${batch.batchCode} of ${product?.name ?? "a product"} has been recalled. Please stop using it and contact support for a free replacement.`
        );
      }
      await audit(actor, `batch.${input.action}`, "productBatch", batch.id, {
        before: { status: batch.status },
        after: { status, note: input.note, affectedOrders: affected.length },
      });
      return json({ ok: true, batch: updated, affectedOrders: affected.length });
    }

    if (input.action === "reactivate") {
      if (batch.status === "recalled") return json({error:"Recalled batches cannot be reactivated"},409);
      if(batch.qty<=0|| (env.isProduction&&!batch.bestBefore))return json({error:"No eligible stock or best-before date"},409);
      if (batch.bestBefore && batch.bestBefore.getTime() < Date.now())
        return json({ error: "This batch is past its best-before date and cannot be reactivated" }, 400);
      const changed = await db.productBatch.updateMany({where:{id:batch.id,status:batch.status},data:{status:"active",note:input.note??null}});
      if(changed.count!==1) return json({error:"Batch changed; refresh"},409);
      const updated=await db.productBatch.findUniqueOrThrow({where:{id:batch.id}});
      await audit(actor, "batch.reactivate", "productBatch", batch.id, {
        before: { status: batch.status },
        after: { status: "active" },
      });
      return json({ ok: true, batch: updated });
    }

    return json({ error: "Unknown action" }, 400);
  });
}

/** Recall blast radius: orders (with customers) that received this batch. */
export async function PUT(req: Request) {
  return guarded(async () => {
    await requireRole("inventory", "view");
    const body = z
      .object({ batchId: z.string().min(1) })
      .safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: "batchId required" }, 400);
    const affected = await batchAffectedOrders(body.data.batchId);
    return json({ affected });
  });
}
