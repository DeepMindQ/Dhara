// Inventory engine: SKU-level batch tracking with FEFO allocation
// (first-expiry-first-out), atomic reservations and recall support.
//
// Stock lives exclusively in ProductBatch rows — never in the Product.packs
// JSON. A unit is sellable only when its batch is `active` AND its
// best-before date is at least `minShelfLifeDays` in the future, so expired
// or nearly-expired stock can never be sold or shipped.
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import {queueBusinessEmail} from "./outbox";
import {getSettings} from "./settings";

export type Tx = Prisma.TransactionClient;

/** Batches that may be allocated to new orders (FEFO order applied by caller). */
export function sellableBatchWhere(productId: string, packId: string, minShelfDays: number) {
  const cutoff = new Date(Date.now() + minShelfDays * 86400 * 1000);
  return Prisma.validator<Prisma.ProductBatchWhereInput>()({
    productId,
    packId,
    status: "active",
    qty: { gt: 0 },
    OR: [...(env.isProduction ? [] : [{ bestBefore: null }]), { bestBefore: { gt: cutoff } }],
  });
}

const FEFO_ORDER: Prisma.ProductBatchOrderByWithRelationInput[] = [
  { bestBefore: { sort: "asc", nulls: "last" } },
  { mfgDate: { sort: "asc", nulls: "last" } },
  { createdAt: "asc" },
  { id: "asc" },
];

export class InsufficientStockError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InsufficientStockError";
  }
}
export class StockConflictError extends Error {
  constructor(message = "Stock just changed — please review your basket and retry") {
    super(message);
    this.name = "StockConflictError";
  }
}

export type BatchSlice = {
  batchId: string;
  batchCode: string;
  bestBefore: Date | null;
  qty: number;
};

export type LineAllocation = {
  productId: string;
  packId: string;
  slices: BatchSlice[];
  totalQty: number;
};

/**
 * Plans a FEFO allocation for every line and atomically reserves the units
 * with conditional decrements (`UPDATE ... WHERE qty >= n`), so concurrent
 * checkouts can never oversell. Must run INSIDE the order-creation
 * transaction: any conflict rolls the whole order back.
 */
export async function planAndReserveBatches(
  tx: Tx,
  lines: { productId: string; packId: string; qty: number }[],
  minShelfDays: number
): Promise<LineAllocation[]> {
  await tx.$queryRaw`SELECT set_config('dhara.stock_kind','allocated',true)`;
  const allocations: LineAllocation[] = [];
  for (const line of lines) {
    // Resolve id-or-slug to the product's database id (matches checkout input).
    let pid = line.productId;
    const product = await tx.product.findFirst({
      where: { OR: [{ id: line.productId }, { slug: line.productId }] },
      select: { id: true },
    });
    if (product) pid = product.id;
    const batches = await tx.productBatch.findMany({
      where: sellableBatchWhere(pid, line.packId, minShelfDays),
      orderBy: FEFO_ORDER,
    });
    const available = batches.reduce((n, b) => n + b.qty, 0);
    if (available < line.qty) {
      throw new InsufficientStockError(
        available === 0
          ? "This item is currently out of stock — please remove it from your basket"
          : `Only ${available} left of this item — please reduce the quantity`
      );
    }
    const slices: BatchSlice[] = [];
    let remaining = line.qty;
    for (const batch of batches) {
      if (remaining <= 0) break;
      const take = Math.min(batch.qty, remaining);
      // Atomic conditional decrement — fails when a concurrent transaction
      // took the same units between our SELECT and UPDATE.
      const res = await tx.productBatch.updateMany({
        where: { ...sellableBatchWhere(pid,line.packId,minShelfDays), id: batch.id, qty: { gte: take } },
        data: { qty: { decrement: take } },
      });
      if (res.count !== 1) throw new StockConflictError();
      slices.push({
        batchId: batch.id,
        batchCode: batch.batchCode,
        bestBefore: batch.bestBefore,
        qty: take,
      });
      remaining -= take;
    }
    if (remaining > 0) throw new StockConflictError();
    // Return the RESOLVED database id (input may be an id or a slug) so
    // callers can join allocations back to their pricing lines.
    allocations.push({ productId: pid, packId: line.packId, slices, totalQty: line.qty });
  }
  return allocations;
}

/**
 * Releases reserved units back to their batches (used for cancellations
 * before dispatch). Units from recalled batches return to the batch but stay
 * unsellable while `status = recalled`.
 */
export async function releaseBatches(
  tx: Tx,
  items: { batchId: string | null; qty: number }[]
): Promise<void> {
  await tx.$queryRaw`SELECT set_config('dhara.stock_kind','released',true)`;
  for (const item of items) {
    if (!item.batchId || item.qty <= 0) continue;
    await tx.productBatch.update({
      where: { id: item.batchId },
      data: { qty: { increment: item.qty } },
    }); // Fail and roll back if the referenced batch no longer exists.
  }
}

/** Availability per pack for a set of products (storefront display). */
export async function packAvailability(
  productIds: string[],
  minShelfDays = 0,
  client:Pick<Tx,"productBatch">=db
): Promise<Map<string, number>> {
  if (productIds.length === 0) return new Map();
  const cutoff = new Date(Date.now() + minShelfDays * 86400 * 1000);
  const groups = await client.productBatch.groupBy({
    by: ["productId", "packId"],
    where: {
      productId: { in: productIds },
      status: "active",
      OR: [...(env.isProduction ? [] : [{ bestBefore: null }]), { bestBefore: { gt: cutoff } }],
    },
    _sum: { qty: true },
  });
  const map = new Map<string, number>();
  for (const g of groups) map.set(`${g.productId}:${g.packId}`, g._sum.qty ?? 0);
  return map;
}

/** Orders that received units of a batch — the recall blast radius. */
export async function batchAffectedOrders(batchId: string) {
  return db.orderItem.findMany({
    where: { batchId },
    select: {
      qty: true,
      lineTotal: true,
      order: {
        select: {
          id: true,
          orderNo: true,
          status: true,
          createdAt: true,
          userId: true,
          customerName: true,
          phone: true,
          email: true,
        },
      },
    },
    orderBy: { order: { createdAt: "desc" } },
  });
}

/** Marks a batch recalled and returns affected orders for notification. */
export async function recallBatch(batchId: string, note: string) {
  const settings=await getSettings();
  const [batch, affected] = await db.$transaction(async (tx) => {
    const batch = await tx.productBatch.update({
      where: { id: batchId },
      data: { status: "recalled", note },
    });
    const affected = await tx.orderItem.findMany({
      where: { batchId },
      select: {
        qty: true,
        order: { select: { id: true, orderNo: true, status: true, userId: true } },
      },
    });
    const product=await tx.product.findUnique({where:{id:batch.productId}});
    const orders=await tx.order.findMany({where:{items:{some:{batchId}}},select:{id:true,orderNo:true,email:true,customerName:true}});
    const replacements=await tx.returnRequest.findMany({where:{replacementShipment:{contains:batchId}},include:{order:{select:{id:true,orderNo:true,email:true,customerName:true}}}});
    for(const row of replacements)orders.push(row.order);
    for(const order of orders)await queueBusinessEmail(tx,"recall:"+batch.id+":"+order.id,order.email,"recall_notice",{name:order.customerName,productName:product?.name??"product",batchCode:batch.batchCode,reason:note,supportEmail:settings.supportEmail,orderNo:order.orderNo});
    return [batch, affected] as const;
  });
  return { batch, affected };
}

// Lock allocated batches before dispatch, including already depleted batches
// whose remaining available quantity is zero. Quarantine/recall always blocks.
export async function dispatchBatchesEligible(tx:Tx,orderId:string,minShelfDays:number) {
  const items=await tx.orderItem.findMany({where:{orderId},select:{batchId:true,qty:true,qtyCancelled:true}});
  const live=items.filter(i=>i.qty>i.qtyCancelled);
  if (!live.length || live.some(i=>!i.batchId)) return false;
  const ids=[...new Set(live.map(i=>i.batchId!))].sort();
  const cutoff=new Date(Date.now()+Math.max(0,minShelfDays)*86400000);
  for(const id of ids) {
    const rows=await tx.$queryRaw<{status:string;bestBefore:Date|null}[]>`SELECT "status","bestBefore" FROM "ProductBatch" WHERE "id" = ${id} FOR UPDATE`;
    const row=rows[0];
    if (!row || !["active","depleted"].includes(row.status) || !row.bestBefore || row.bestBefore<=cutoff) return false;
  }
  return true;
}
