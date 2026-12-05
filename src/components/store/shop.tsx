"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ProductCard } from "./product-card";
import { CATEGORY_LABELS } from "@/lib/catalog";
import type { Product } from "@/lib/types";
import { catalogueMatches, lowestPackPrice, packPurchasable, type CatalogueSort } from "@/lib/catalogue-discovery";
import { Search, X } from "lucide-react";

const FILTERS = [
  { id: "all", label: "Everything", activeClasses: "border-leaf-dark/60 bg-primary text-primary-foreground shadow-[0_8px_18px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.18)]" },
  { id: "oils", label: "Cold-Pressed Oils", activeClasses: "border-gold/60 bg-gold/15 text-gold-dark shadow-[0_8px_18px_-8px_rgba(135,99,42,0.45)]" },
  { id: "ghee", label: "Bilona Ghee", activeClasses: "border-gold/60 bg-gold/15 text-gold-dark shadow-[0_8px_18px_-8px_rgba(135,99,42,0.45)]" },
  { id: "sweeteners", label: "Honey & Sweeteners", activeClasses: "border-coral/60 bg-coral/15 text-coral shadow-[0_8px_18px_-8px_rgba(181,71,31,0.4)]" },
  { id: "pantry", label: "Pantry", activeClasses: "border-leaf/60 bg-leaf/15 text-leaf-dark shadow-[0_8px_18px_-8px_rgba(46,91,60,0.4)]" },
];

export function Shop({ products }: { products: Product[] }) {
  const [active, setActive] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [availableOnly, setAvailableOnly] = React.useState(false);
  const [sort, setSort] = React.useState<CatalogueSort>("recommended");
  const commercial = process.env.NEXT_PUBLIC_BACKEND === "1";
  const present=[...new Map(products.map(p=>[p.category,p])).values()].sort((a,b)=>(a.categoryOrder??50)-(b.categoryOrder??50)||a.category.localeCompare(b.category));
  const filters=[FILTERS[0],...present.map(p=>({id:p.category,label:p.categoryLabel??CATEGORY_LABELS[p.category]??p.category,activeClasses:FILTERS.find(f=>f.id===p.category)?.activeClasses??FILTERS[0].activeClasses}))];
  const visible = products.filter(p => (active === "all" || p.category === active) && catalogueMatches(p,query) && (!availableOnly || p.packs.some(pk=>packPurchasable(pk,commercial))));
  if(sort==="price-asc")visible.sort((a,b)=>lowestPackPrice(a)-lowestPackPrice(b)||a.name.localeCompare(b.name));
  if(sort==="price-desc")visible.sort((a,b)=>lowestPackPrice(b)-lowestPackPrice(a)||a.name.localeCompare(b.name));
  if(sort==="name")visible.sort((a,b)=>a.name.localeCompare(b.name));
  const countFor = (id: string) =>
    id === "all" ? products.length : products.filter((p) => p.category === id).length;

  return (
    <section id="shop" className="scroll-mt-24 border-t border-border bg-background py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-accent px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-leaf-dark">
              The full harvest
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Our kitchen <em className="font-display italic font-medium text-leaf-dark">shelf</em>
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Every bottle carries its source. Pick your pack — the per-litre
              rate drops as the bottle grows.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter products by category"
            className="flex flex-wrap gap-2"
          >
            {filters.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActive(f.id)}
                aria-pressed={active === f.id}
                className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] font-bold transition-all duration-300 ${
                  active === f.id
                    ? f.activeClasses
                    : "border-border bg-card/70 text-forest/70 hover:border-leaf/50 hover:text-leaf-dark"
                }`}
              >
                {f.label}
                <span
                  className={`ml-1.5 tabular-nums ${
                    active === f.id ? "opacity-75" : "text-muted-foreground/70"
                  }`}
                >
                  {countFor(f.id)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 grid gap-3 rounded-2xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
          <label className="relative block min-w-0">
            <span className="sr-only">Search the catalogue</span>
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true"/>
            <input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Find a product, ingredient or source…" className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm"/>
          </label>
          <label className="flex items-center gap-2 whitespace-nowrap text-sm">
            <input type="checkbox" checked={availableOnly} onChange={e=>setAvailableOnly(e.target.checked)} className="accent-primary"/> In stock only
          </label>
          <label className="flex items-center justify-between gap-2 text-sm">
            <span>Sort by</span>
            <select value={sort} onChange={e=>setSort(e.target.value as CatalogueSort)} className="h-10 min-w-0 rounded-xl border border-border bg-background px-2">
              <option value="recommended">Recommended</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name A–Z</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <p role="status">{visible.length} of {products.length} products</p>
          {(query||availableOnly||active!=="all"||sort!=="recommended")&&<button type="button" onClick={()=>{setQuery("");setAvailableOnly(false);setActive("all");setSort("recommended");}} className="inline-flex items-center gap-1 font-semibold text-leaf-dark"><X className="h-4 w-4" aria-hidden="true"/>Clear filters</button>}
        </div>
        {!visible.length && <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center"><p className="font-semibold text-forest">{products.length?"No products match these filters":"Our catalogue is currently unavailable"}</p><p className="mt-2 text-sm text-muted-foreground">{products.length?"Try another search or clear your filters.":"Please check again later."}</p></div>}
        <motion.div
          layout
          className="mt-5 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
        >
          <AnimatePresence mode="popLayout">
            {visible.map((p, i) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.28, delay: Math.min(i * 0.03, 0.3) }}
              >
                <ProductCard product={p} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
}
