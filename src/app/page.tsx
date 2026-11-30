import { CATALOG } from "@/lib/catalog";
import { Storefront } from "@/components/store/storefront";
import type { Product } from "@/lib/types";

// The storefront is fully static — the catalog (from the material sheet)
// is bundled at build time, so the site works on any static host
// (GitHub Pages) with zero backend.
const products: Product[] = CATALOG.map((c) => ({
  ...c,
  id: c.slug,
}));

export default function Home() {
  return <Storefront products={products} />;
}
