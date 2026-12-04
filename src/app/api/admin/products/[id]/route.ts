// Product update (variants/SKU/MRP/stock/pricing/tax), activation, delete.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { z } from "zod";
import {validPacks} from "@/lib/catalogue-admin";
import {validMoney} from "@/lib/money";

const packSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(40),
  sub: z.string().trim().max(20).optional(),
  price: z.number().min(0.01).max(100000).refine(validMoney,"Use at most two decimal places"),
  perUnit: z.string().trim().max(40).optional(),
  sku: z.string().trim().max(40).optional(),
  mrp: z.number().min(1).max(100000).refine(validMoney,"Use at most two decimal places").optional(),
  stock: z.number().int().min(0).max(100000).optional(),
});

const patchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().min(2).max(40).optional(),
  material: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  image: z.string().trim().max(200).optional(),
  unit: z.string().trim().max(10).optional(),
  featured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  taxRate: z.number().int().min(0).max(28).optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  packs: z.array(packSchema).min(1).max(8).refine(validPacks,"Duplicate pack IDs or MRP below selling price").optional(),
  // Food-label compliance (FSSAI 2011 labelling rules) — optional.
  ingredients: z.string().trim().max(500).optional(),
  allergens: z.string().trim().max(500).optional(),
  storageNote: z.string().trim().max(500).optional(),
  netQty: z.string().trim().max(500).optional(),
  hsnCode: z.string().trim().max(500).optional(),
  fssaiLicence: z.string().trim().max(500).optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    await requireRole("products", "view");
    const { id } = await params;
    const product = await db.product.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if (!product) return json({ error: "Product not found" }, 404);
    return json({ product: { ...product, packs: JSON.parse(product.packs) } });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const actor = await requireRole("products", "manage");
    const { id } = await params;
    const product = await db.product.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if (!product) return json({ error: "Product not found" }, 404);
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid product update" }, 400);
    const input = parsed.data;

    if(input.packs){const old=JSON.parse(product.packs) as {id:string}[];const removed=old.filter(pk=>!input.packs!.some(n=>n.id===pk.id)).map(pk=>pk.id);if(removed.length&&await db.productBatch.count({where:{productId:product.id,packId:{in:removed}}}))return json({error:"Cannot remove a variant with batch history"},409);}
    const updated = await db.product.update({
      where: { id: product.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.tagline !== undefined ? { tagline: input.tagline || null } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.material !== undefined ? { material: input.material || null } : {}),
        ...(input.source !== undefined ? { source: input.source || null } : {}),
        ...(input.image !== undefined ? { image: input.image } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.packs !== undefined ? { packs: JSON.stringify(input.packs) } : {}),
        ...(input.ingredients !== undefined ? { ingredients: input.ingredients || null } : {}),
        ...(input.allergens !== undefined ? { allergens: input.allergens || null } : {}),
        ...(input.storageNote !== undefined ? { storageNote: input.storageNote || null } : {}),
        ...(input.netQty !== undefined ? { netQty: input.netQty || null } : {}),
        ...(input.hsnCode !== undefined ? { hsnCode: input.hsnCode || null } : {}),
        ...(input.fssaiLicence !== undefined ? { fssaiLicence: input.fssaiLicence || null } : {}),
      },
    });

    await audit(actor, "product.update", "product", product.id, {
      before: snap(product as unknown as Record<string, unknown>),
      after: snap(updated as unknown as Record<string, unknown>),
    });
    if (input.isActive !== undefined) {
      await audit(actor, input.isActive ? "product.activate" : "product.deactivate", "product", product.id);
    }
    return json({ product: { ...updated, packs: JSON.parse(updated.packs) } });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const actor = await requireRole("products", "manage");
    const { id } = await params;
    const product = await db.product.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if (!product) return json({ error: "Product not found" }, 404);
    const inOrders = await db.orderItem.count({ where: { productId: product.id } });
    const hasBatches=await db.productBatch.count({where:{productId:product.id}});
    if (inOrders > 0 || hasBatches>0) {
      // keep order history intact — deactivate instead of hard delete
      await db.product.update({ where: { id: product.id }, data: { isActive: false } });
      await audit(actor, "product.deactivate", "product", product.id, {
        after: { reason: "has order history; deactivated instead of deleted" },
      });
      return json({ ok: true, deactivated: true });
    }
    await db.product.delete({ where: { id: product.id } });
    await audit(actor, "product.delete", "product", product.id, {
      before: { name: product.name, slug: product.slug },
    });
    return json({ ok: true, deleted: true });
  });
}
