import { CATALOG } from "@/lib/catalog";
import { Storefront } from "@/components/store/storefront";
import { StructuredData } from "@/components/seo/structured-data";
import type { Product } from "@/lib/types";

// Two operating modes:
// - Static export (optional dev artifact): the bundled catalog is used.
// - Server mode (Vercel production): the catalog lives in the database, so
//   admin edits go live; pack stock is the real FEFO-eligible batch
//   inventory, and food-label fields (ingredients/allergens) are included.
const isPagesExport = process.env.PAGES_EXPORT === "1";

const fallback: Product[] = CATALOG.map((c) => ({ ...c, id: c.slug }));

async function getProducts(): Promise<Product[]> {
  if (isPagesExport) return fallback;
  try {
    const [{ db }, { packAvailability }, { getSettings }] = await Promise.all([
      import("@/lib/db"),
      import("@/lib/server/inventory"),
      import("@/lib/server/settings"),
    ]);
    const rows = await db.product.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    if (rows.length === 0) return fallback;
    const settings = await getSettings();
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
  } catch {
    // DB unavailable (e.g. not migrated yet) — keep the store open.
    return fallback;
  }
}

export const revalidate = 60; // ISR: storefront refreshes every minute.

export default async function Home() {
  const products = await getProducts();
  return (
    <>
      <StructuredData />
      <Storefront products={products} />
    </>
  );
}
