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

    // Overview: every batch joined with product/pack context.
    const batches = await db.productBatch.findMany({
      orderBy: [{ status: "asc" }, { bestBefore: { sort: "asc", nulls: "last" } }],
      take: 500,
    });
    const products = await db.product.findMany({
      select: { id: true, name: true, slug: true, packs: true },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));
    return json({
      batches: batches.map((b) => ({
        ...b,
        productName: productMap.get(b.productId)?.name ?? "—",
        productSlug: productMap.get(b.productId)?.slug ?? "",
      })),
    });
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

    const bestBefore = input.bestBefore ? new Date(input.bestBefore) : null;
    const mfgDate = input.mfgDate ? new Date(input.mfgDate) : null;
    if ((bestBefore && !Number.isFinite(+bestBefore)) || (mfgDate && !Number.isFinite(+mfgDate)) || (mfgDate && +mfgDate>Date.now()) || (bestBefore && mfgDate && bestBefore<=mfgDate) || (env.isProduction && (!bestBefore || !mfgDate))) return json({error:"Enter valid manufacturing and best-before dates in chronological order"},400);
    if (bestBefore && bestBefore.getTime() < Date.now())
      return json({ error: "Best-before date is already in the past — this batch cannot be sold" }, 400);

    if(input.receipt&&input.qty<=0)return json({error:"Receipt requires positive received quantity"},400);
    const batch = await db.$transaction(async tx=>{
      if(input.receipt&&!await tx.supplier.findFirst({where:{id:input.receipt.supplierId,active:true}}))throw json({error:"Active supplier required"},400);
      await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${input.receipt?.reference??actor.id},true)`;
      const created=await tx.productBatch.create({
      data: {
        productId: product.id,
        packId: pack.id,
        packLabel: pack.label,
        sku: pack.sku ?? `${product.slug}-${pack.id}`,
        batchCode: input.batchCode,
        mfgDate,
        bestBefore,
        qty: input.qty,
        note: input.note ?? null,
      },
    });
      if(input.receipt)await tx.stockReceipt.create({data:{batchId:created.id,supplierId:input.receipt.supplierId,reference:input.receipt.reference,unitCostPaise:input.receipt.unitCostPaise,receivedQty:input.qty,receivedAt:new Date(),createdBy:actor.id}});
      return created;
    });
    await audit(actor, "batch.create", "productBatch", batch.id, {
      after: { batchCode: batch.batchCode, qty: batch.qty, bestBefore: batch.bestBefore },
    });
    return json({ ok: true, batch }, 201);
  });
}

const patchSchema = z.object({
  batchId: z.string().min(1),
  action: z.enum(["adjust", "recall", "quarantine", "reactivate"]),
  delta: z.number().int().min(-100000).max(100000).optional(),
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
      const newQty = batch.qty + input.delta;
      if (newQty < 0)
        return json({ error: `Adjustment would make stock negative (current ${batch.qty})` }, 400);
      const changed = await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT set_config('dhara.stock_kind',${input.reason!},true),set_config('dhara.stock_reference',${actor.id},true)`;
        return tx.productBatch.updateMany({
        where: { id: batch.id, qty: batch.qty, status: batch.status },
        data: {
          qty: { increment: input.delta },
          ...(["recalled","quarantined"].includes(batch.status)?{}:newQty === 0 ? { status: "depleted" } : batch.status === "depleted" && newQty > 0 ? { status: "active" } : {}),
          note: input.note ?? batch.note,
        },
      });
      });
      if (changed.count !== 1) return json({error:"Stock changed; refresh and retry adjustment"},409);
      const updated = await db.productBatch.findUniqueOrThrow({where:{id:batch.id}});
      await audit(actor, "batch.adjust", "productBatch", batch.id, {
        before: { qty: batch.qty },
        after: { qty: newQty, note: input.note },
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
