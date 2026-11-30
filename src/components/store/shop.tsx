"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ProductCard } from "./product-card";
import { Badge } from "@/components/ui/badge";
import { CATEGORY_LABELS } from "@/lib/catalog";
import type { Product } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "Everything" },
  ...Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
];

export function Shop({ products }: { products: Product[] }) {
  const [active, setActive] = React.useState("all");
  const visible =
    active === "all" ? products : products.filter((p) => p.category === active);
  const countFor = (id: string) =>
    id === "all" ? products.length : products.filter((p) => p.category === id).length;

  return (
    <section id="shop" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge
              variant="outline"
              className="gap-1.5 rounded-full border-leaf/40 bg-secondary px-3 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.16em] text-leaf-dark"
            >
              The full harvest
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Our kitchen shelf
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
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActive(f.id)}
                aria-pressed={active === f.id}
                className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] font-semibold transition-all ${
                  active === f.id
                    ? "border-forest bg-forest text-cream shadow-sm"
                    : "border-border bg-card text-muted-foreground hover:border-leaf/50 hover:text-leaf-dark"
                }`}
              >
                {f.label}
                <span
                  className={`ml-1.5 tabular-nums ${
                    active === f.id ? "text-cream/70" : "text-muted-foreground/70"
                  }`}
                >
                  {countFor(f.id)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <motion.div
          layout
          className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
        >
          <AnimatePresence mode="popLayout">
            {visible.map((p, i) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.25, delay: i * 0.03 }}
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
