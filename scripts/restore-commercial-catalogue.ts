// First installation only: restore the previously presented product catalogue
// and bundled image references. Never create stock, reviews, orders, coupons,
// users or unverified tax/food-label values. The merchant reviews all product
// content, prices and tax classifications before entering stock or going live.
import { PrismaClient } from "@prisma/client";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import { CATALOG, CATEGORY_LABELS } from "../src/lib/catalog";

async function validateCatalogue() {
  if (CATALOG.length !== 13 || new Set(CATALOG.map(p => p.slug)).size !== CATALOG.length) {
    throw new Error("Unexpected bundled catalogue size or duplicate slugs");
  }
  for (const p of CATALOG) {
    if (!/^\/products\/[a-zA-Z0-9_.-]+\.(?:png|webp|jpe?g)$/.test(p.image)) throw new Error("Invalid bundled image path");
    await access(resolve(process.cwd(), "public", p.image.slice(1)));
    if (!p.packs.length || new Set(p.packs.map(pk => pk.id)).size !== p.packs.length ||
        p.packs.some(pk => !Number.isFinite(pk.price) || pk.price <= 0)) throw new Error("Invalid bundled product packs");
  }
}

async function main() {
  await validateCatalogue();
  if (process.argv.includes("--check-assets")) {
    console.log("All 13 bundled product records and primary image files verified.");
    return;
  }
  if (!process.argv.includes("--restore-empty-catalogue") ||
      process.env.APP_ENV !== "production" ||
      process.env.ALLOW_DEMO_SEED !== "false") throw new Error("Explicit commercial catalogue restoration required.");
  const raw = process.env.DATABASE_URL;
  if (!raw || !new URL(raw).hostname.endsWith(".neon.tech")) throw new Error("Expected dedicated Neon migration connection.");
  const db = new PrismaClient();
  try {
    const result = await db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('catalogue-management'))`;
      const existing = await tx.product.count();
      if (existing) return { imported: 0, existing };
      for (const [index, [key, label]] of Object.entries(CATEGORY_LABELS).entries()) {
        const category = await tx.productCategory.upsert({
          where: { key }, update: {}, create: { key, label, sortOrder: (index + 1) * 10 },
        });
        if (!category.active) throw new Error("Cannot restore into an archived category");
      }
      for (const p of CATALOG) {
        await tx.product.create({ data: {
          slug: p.slug, name: p.name, tagline: p.tagline, description: p.description,
          category: p.category, material: p.material, source: p.source, image: p.image,
          unit: p.unit, featured: false, sortOrder: p.sortOrder, isActive: true,
          packs: JSON.stringify(p.packs.map(pk => ({ ...pk }))),
          specs: p.specs ? JSON.stringify(p.specs) : null,
          // taxRate is the schema default until the merchant reviews it.
          // No ProductBatch entries: all restored products remain unavailable.
        }});
      }
      return { imported: CATALOG.length, existing: 0 };
    }, { maxWait: 15000, timeout: 60000 });
    console.log("Catalogue restoration:", JSON.stringify(result));
    console.log("No stock, demo orders or users created. Owner approval required before commercial release.");
  } finally { await db.$disconnect(); }
}

main().catch(() => { console.error("Catalogue restoration failed; transaction rolled back or installation precondition failed."); process.exitCode = 1; });
