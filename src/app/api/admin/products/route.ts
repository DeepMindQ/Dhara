// Product management (Section 2): list with pagination/search + create.
import { db } from "@/lib/db";
import {canReadPackCost,publicPacks,savePackCosts} from "@/lib/server/pack-costs";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { z } from "zod";
import {validPacks} from "@/lib/catalogue-admin";
import {validMoney} from "@/lib/money";
import type { Prisma } from "@prisma/client";
import { packAvailability } from "@/lib/server/inventory";
import { getSettings } from "@/lib/server/settings";
import type {Pack} from "@/lib/types";
import {catalogueLock,ensureCategory,validateCatalogueMedia,gallerySchema,imagePath} from "@/lib/server/catalogue-management";

export async function GET(req: Request) {
  return guarded(async () => {
    const actor=await requireRole("products", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const category = url.searchParams.get("category") ?? "";
    const active = url.searchParams.get("active") ?? "";
    const pagination=z.object({page:z.coerce.number().int().min(1).max(100000),pageSize:z.coerce.number().int().min(5).max(100)}).safeParse({page:url.searchParams.get("page")??1,pageSize:url.searchParams.get("pageSize")??50});
    if(!pagination.success||q.length>120||category.length>80||!["","all","active","inactive"].includes(active))return json({error:"Invalid catalogue filters"},400);
    const {page,pageSize}=pagination.data;

    const where: Prisma.ProductWhereInput = {
      ...(q ? { OR: [{name:{contains:q,mode:"insensitive"}},{slug:{contains:q,mode:"insensitive"}},{source:{contains:q,mode:"insensitive"}},{tagline:{contains:q,mode:"insensitive"}}] } : {}),
      ...(category && category !== "all" ? { category } : {}),
      ...(active === "active" ? { isActive: true } : active === "inactive" ? { isActive: false } : {}),
    };

    const [total, products, categories] = await Promise.all([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.product.groupBy({ by: ["category"], _count: { category: true } }),
    ]);

    const settings=await getSettings();
    const availability=await packAvailability(products.map(p=>p.id),settings.minShelfLifeDays);
    const costs=canReadPackCost(actor)?await db.productPackCost.findMany({where:{productId:{in:products.map(p=>p.id)}}}):null;
    return json({
      products: products.map((p) => ({ ...p, packs: JSON.parse(p.packs), ...(costs?{costByPack:Object.fromEntries(costs.filter(c=>c.productId===p.id).map(c=>[c.packId,c.unitCostPaise]))}:{}), stockByPack:Object.fromEntries((JSON.parse(p.packs) as Pack[]).map(pk=>[pk.id,p.isActive?(availability.get(p.id+":"+pk.id)??0):0])) })),
      total,
      page,
      pageSize,
      categories: categories.map((c) => ({ name: c.category, count: c._count.category })),
    });
  });
}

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

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/).optional(),
  tagline: z.string().trim().max(120).optional().or(z.literal("")),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  category: z.string().trim().min(2).max(40),
  material: z.string().trim().max(80).optional().or(z.literal("")),
  source: z.string().trim().max(80).optional().or(z.literal("")),
  image: imagePath.default("/products/groundnut-oil.png"),
  gallery:gallerySchema.default([]),
  unit: z.string().trim().max(10).default("L"),
  featured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  taxRate: z.number().int().min(0).max(28).default(5),
  sortOrder: z.number().int().min(0).max(999).default(50),
  packs: z.array(packSchema).min(1).max(8).refine(validPacks,"Duplicate pack IDs or MRP below selling price"),
  // Food-label compliance (FSSAI 2011 labelling rules) — optional.
  ingredients: z.string().trim().max(500).optional().or(z.literal("")),
  allergens: z.string().trim().max(500).optional().or(z.literal("")),
  storageNote: z.string().trim().max(500).optional().or(z.literal("")),
  netQty: z.string().trim().max(500).optional().or(z.literal("")),
  hsnCode: z.string().trim().max(500).optional().or(z.literal("")),
  fssaiLicence: z.string().trim().max(500).optional().or(z.literal("")),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("products", "manage");
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the product fields" }, 400);
    const input = parsed.data;
    const slug = input.slug ?? input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return db.$transaction(async tx=>{await catalogueLock(tx);if(!slug)throw json({error:"A valid slug is required"},400);await ensureCategory(tx,input.category,input.isActive);await validateCatalogueMedia(tx,input.image,input.gallery);
    const exists = await tx.product.findUnique({ where: { slug } });
    if (exists) return json({ error: `Slug already used: ${slug}` }, 409);
    const product = await tx.product.create({
      data: {
        slug,
        name: input.name,
        tagline: input.tagline || null,
        description: input.description || null,
        category: input.category,
        material: input.material || null,
        source: input.source || null,
        image: input.image,
        gallery:input.gallery,
        unit: input.unit,
        featured: input.featured,
        isActive: input.isActive,
        taxRate: input.taxRate,
        sortOrder: input.sortOrder,
        packs: JSON.stringify(publicPacks(input.packs)),
        ingredients: input.ingredients || null,
        allergens: input.allergens || null,
        storageNote: input.storageNote || null,
        netQty: input.netQty || null,
        hsnCode: input.hsnCode || null,
        fssaiLicence: input.fssaiLicence || null,
      },
    });
    await savePackCosts(tx,actor,product.id,input.packs);
    await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"product.create",entity:"product",entityId:product.id,after:JSON.stringify({name:input.name,slug})}});
    return json({ product: { ...product, packs: publicPacks(input.packs),costByPack:Object.fromEntries(input.packs.filter(pk=>pk.costPaise!==undefined).map(pk=>[pk.id,pk.costPaise])) } }, 201);
    });
  });
}
