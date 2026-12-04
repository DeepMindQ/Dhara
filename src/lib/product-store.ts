"use client";
// Client-side product registry. The storefront hydrates it with whatever
// page.tsx served (bundled catalog in static mode, live database rows in
// server mode), and every dialog/drawer resolves products through it so
// admin edits are reflected everywhere.
import { create } from "zustand";
import { CATALOG, type CatalogItem } from "./catalog";
import type { Product } from "./types";

type State = {
  items: Product[];
  hydrate: (items: Product[]) => void;
};

export const useProductStore = create<State>((set) => ({
  items: [],
  hydrate: (items) =>
    set({
      items: items.length
        ? items
        : CATALOG.map((c) => ({ ...c, id: c.slug }) as Product),
    }),
}));

/** Resolve a product by slug from the hydrated list (falls back to the
    bundled catalog before hydration). */
export const productIn = (items: Product[], slug: string): Product | undefined =>
  items.find((p) => p.slug === slug) ?? itemFor(slug);

const itemFor = (slug: string): Product | undefined => {
  const c = CATALOG.find((x) => x.slug === slug);
  return c ? ({ ...c, id: c.slug } as Product) : undefined;
};
void (0 as unknown as CatalogItem);
