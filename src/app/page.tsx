import { db } from "@/lib/db";
import { CATALOG } from "@/lib/catalog";
import { Storefront } from "@/components/store/storefront";
import type { Pack, Product } from "@/lib/types";

async function getProducts(): Promise<Product[]> {
  try {
    const rows = await db.product.findMany({ orderBy: { sortOrder: "asc" } });
    if (rows.length === 0) throw new Error("empty");
    return rows.map((p) => ({
      ...p,
      packs: JSON.parse(p.packs) as Pack[],
    }));
  } catch {
    // Fallback to the in-code catalog (source: material sheet) if DB is unavailable
    return CATALOG.map((c) => ({
      id: `seed-${c.slug}`,
      slug: c.slug,
      name: c.name,
      tagline: c.tagline,
      description: c.description,
      category: c.category,
      material: c.material,
      source: c.source,
      image: c.image,
      unit: c.unit,
      featured: c.featured,
      sortOrder: c.sortOrder,
      packs: c.packs,
    }));
  }
}

export default async function Home() {
  const products = await getProducts();
  return <Storefront products={products} />;
}
