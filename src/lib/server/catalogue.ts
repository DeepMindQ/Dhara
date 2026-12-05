import {cache} from "react";
import {connection} from "next/server";
import { CATALOG } from "@/lib/catalog";
import type { Product } from "@/lib/types";

// Two operating modes:
// - Static export (optional dev artifact): the bundled catalog is used.
// - Server mode (GoDaddy production): the catalog lives in the database, so
//   admin edits go live; pack stock is the real FEFO-eligible batch
//   inventory, and food-label fields (ingredients/allergens) are included.
const isPagesExport = process.env.PAGES_EXPORT === "1";

const fallback: Product[] = CATALOG.map((c) => ({ ...c, id: c.slug }));

// React cache is request-scoped for server rendering, not a cross-request stock cache.
export const getProducts=cache(async function getProducts(strict = false): Promise<Product[]> {
  if (isPagesExport) return fallback;
  // Commercial catalogue must never be generated against the build database.
  // Keep the dynamic-render signal outside the DB error handler.
  await connection();
  try {
    const [{ db }, { packAvailability }, { getSettings }] = await Promise.all([
      import("@/lib/db"),
      import("@/lib/server/inventory"),
      import("@/lib/server/settings"),
    ]);
    const rows = await db.product.findMany({
      where:{isActive:true},
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    if (rows.length === 0) return [];
    const [categoryRows,settings]=await Promise.all([db.productCategory.findMany(),getSettings()]);const categoryMap=new Map(categoryRows.map(c=>[c.key,c]));
    const availability = await packAvailability(
      rows.map((r) => r.id),
      settings.minShelfLifeDays
    );
    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      tagline: r.tagline,
      description: r.description,
      category: r.category as Product["category"],
      material: r.material,
      source: r.source,
      image: r.image,
      gallery:r.gallery,
      categoryLabel:categoryMap.get(r.category)?.label??undefined,
      categoryOrder:categoryMap.get(r.category)?.sortOrder??50,
      unit: r.unit,
      featured: r.featured,
      sortOrder: r.sortOrder,
      packs: (JSON.parse(r.packs) as Product["packs"]).map((pk) => ({
        ...pk,
        // Live sellable stock from batch inventory (FEFO-eligible only).
        stock: availability.get(`${r.id}:${pk.id}`) ?? 0,
      })),
      ...(r.specs ? { specs: JSON.parse(r.specs) } : {}),
      ...(r.ingredients ? { ingredients: r.ingredients } : {}),
      ...(r.allergens ? { allergens: r.allergens } : {}),
      ...(r.storageNote ? { storageNote: r.storageNote } : {}),
      ...(r.netQty ? { netQty: r.netQty } : {}),
      ...(r.hsnCode ? { hsnCode: r.hsnCode } : {}),
      ...(r.fssaiLicence ? { fssaiLicence: r.fssaiLicence } : {}),
    }));
  } catch (error) {
    if(strict)throw error;
    // Fail closed: no unverified catalogue on commercial server.
    return [];
  }
});
