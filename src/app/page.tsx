import { CATALOG } from "@/lib/catalog";
import { Storefront } from "@/components/store/storefront";
import { StructuredData } from "@/components/seo/structured-data";
import type { Product } from "@/lib/types";

// Two operating modes:
// - Static export (GitHub Pages): the catalog from the material sheet is
//   bundled at build time — the site works on any static host.
// - Server mode (dev / node deploys): the catalog lives in the database
//   (seeded from the same sheet) so the admin panel's edits go live.
const isPagesExport = process.env.PAGES_EXPORT === "1";

const fallback: Product[] = CATALOG.map((c) => ({ ...c, id: c.slug }));

async function getProducts(): Promise<Product[]> {
  if (isPagesExport) return fallback;
  try {
    const { db } = await import("@/lib/db");
    const rows = await db.product.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    if (rows.length === 0) return fallback;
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
      packs: JSON.parse(r.packs),
      ...(r.specs ? { specs: JSON.parse(r.specs) } : {}),
    }));
  } catch {
    // DB unavailable (e.g. not migrated yet) — keep the store open.
    return fallback;
  }
}

export default async function Home() {
  const products = await getProducts();
  return (
    <>
      <StructuredData />
      <Storefront products={products} />
    </>
  );
}
