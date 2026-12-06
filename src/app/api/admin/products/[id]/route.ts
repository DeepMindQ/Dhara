// Product update (variants/SKU/MRP/stock/pricing/tax), activation, delete.
import { db } from "@/lib/db";
import {canReadPackCost,publicPacks,savePackCosts} from "@/lib/server/pack-costs";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { snap } from "@/lib/server/audit";
import {catalogueLock,ensureCategory,validateCatalogueMedia,gallerySchema,imagePath} from "@/lib/server/catalogue-management";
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
  costPaise:z.number().int().min(0).max(10000000).nullable().optional(),
  stock: z.number().int().min(0).max(100000).optional(),
});

const patchSchema = z.object({
  expectedUpdatedAt:z.string().datetime().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  category: z.string().trim().min(2).max(40).optional(),
  material: z.string().trim().max(80).optional(),
  source: z.string().trim().max(80).optional(),
  image: imagePath.optional(),
  gallery:gallerySchema.optional(),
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
    const actor=await requireRole("products", "view");
    const { id } = await params;
    const product = await db.product.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if (!product) return json({ error: "Product not found" }, 404);
    const costs=canReadPackCost(actor)?await db.productPackCost.findMany({where:{productId:product.id}}):null;
    return json({ product: { ...product, packs: JSON.parse(product.packs),...(costs?{costByPack:Object.fromEntries(costs.map(c=>[c.packId,c.unitCostPaise]))}:{}) } });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(async () => {
    const actor = await requireRole("products", "manage");
    const { id } = await params;
    return db.$transaction(async tx=>{await catalogueLock(tx);
    const found = await tx.product.findFirst({ where: { OR: [{ id }, { slug: id }] } });
    if(!found)return json({error:"Product not found"},404);
    await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${found.id} FOR UPDATE`;
    const product=await tx.product.findUniqueOrThrow({where:{id:found.id}});
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid product update" }, 400);
    const input = parsed.data;
    if(input.expectedUpdatedAt&&input.expectedUpdatedAt!==product.updatedAt.toISOString())return json({error:"Product changed since this editor opened. Close and reopen it to review the latest prices and details."},409);

    await ensureCategory(tx,input.category??product.category,input.isActive??product.isActive);await validateCatalogueMedia(tx,input.image??product.image,input.gallery??product.gallery);
    if(input.packs){const old=JSON.parse(product.packs) as {id:string}[];const removed=old.filter(pk=>!input.packs!.some(n=>n.id===pk.id)).map(pk=>pk.id);if(removed.length&&(await tx.productBatch.count({where:{productId:product.id,packId:{in:removed}}})||await tx.orderItem.count({where:{productId:product.id}})))return json({error:"Cannot remove a variant with batch or order history"},409);}
    const updated = await tx.product.update({
      where: { id: product.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.tagline !== undefined ? { tagline: input.tagline || null } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.material !== undefined ? { material: input.material || null } : {}),
        ...(input.source !== undefined ? { source: input.source || null } : {}),
        ...(input.image !== undefined ? { image: input.image } : {}),
        ...(input.gallery!==undefined?{gallery:input.gallery}:{}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.featured !== undefined ? { featured: input.featured } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.taxRate !== undefined ? { taxRate: input.taxRate } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.packs !== undefined ? { packs: JSON.stringify(publicPacks(input.packs)) } : {}),
        ...(input.ingredients !== undefined ? { ingredients: input.ingredients || null } : {}),
        ...(input.allergens !== undefined ? { allergens: input.allergens || null } : {}),
        ...(input.storageNote !== undefined ? { storageNote: input.storageNote || null } : {}),
        ...(input.netQty !== undefined ? { netQty: input.netQty || null } : {}),
        ...(input.hsnCode !== undefined ? { hsnCode: input.hsnCode || null } : {}),
        ...(input.fssaiLicence !== undefined ? { fssaiLicence: input.fssaiLicence || null } : {}),
      },
    });

    if(input.packs)await savePackCosts(tx,actor,product.id,input.packs);
    const costs=await tx.productPackCost.findMany({where:{productId:product.id}});
    await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"product.update",entity:"product",entityId:product.id,before:JSON.stringify(snap(product as unknown as Record<string,unknown>)),after:JSON.stringify(snap(updated as unknown as Record<string,unknown>))}});
    return json({ product: { ...updated, packs: JSON.parse(updated.packs),costByPack:Object.fromEntries(costs.map(c=>[c.packId,c.unitCostPaise])) } });
    });
  });
}

export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){return guarded(async()=>{const actor=await requireRole("products","manage"),{id}=await params;return db.$transaction(async tx=>{await catalogueLock(tx);const found=await tx.product.findFirst({where:{OR:[{id},{slug:id}]}});if(!found)return json({error:"Product not found"},404);await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${found.id} FOR UPDATE`;const product=await tx.product.findUniqueOrThrow({where:{id:found.id}});const inOrders=await tx.orderItem.count({where:{productId:product.id}}),hasBatches=await tx.productBatch.count({where:{productId:product.id}});const retain=Boolean(inOrders||hasBatches||await tx.review.count({where:{productId:product.id}})||await tx.wishlistItem.count({where:{productId:product.id}}));if(retain)await tx.product.update({where:{id:product.id},data:{isActive:false}});else await tx.product.delete({where:{id:product.id}});await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:retain?"product.deactivate":"product.delete",entity:"product",entityId:product.id,before:JSON.stringify({name:product.name,slug:product.slug}),after:JSON.stringify({retained:retain})}});return json(retain?{ok:true,deactivated:true}:{ok:true,deleted:true});});});}
