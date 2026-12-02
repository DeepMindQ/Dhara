"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ProductCard } from "./product-card";
import { CATEGORY_LABELS } from "@/lib/catalog";
import type { Product } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "Everything", activeClasses: "border-gold/70 bg-gradient-to-r from-gold-dark to-gold text-espresso-deep shadow-[0_8px_18px_-8px_rgba(217,161,59,0.6)]" },
  { id: "oils", label: "Cold-Pressed Oils", activeClasses: "border-gold/70 bg-gold/20 text-gold-light shadow-[0_8px_18px_-8px_rgba(217,161,59,0.5)]" },
  { id: "ghee", label: "Bilona Ghee", activeClasses: "border-gold/70 bg-gradient-to-r from-gold-dark to-gold text-espresso-deep shadow-[0_8px_18px_-8px_rgba(169,111,20,0.55)]" },
  { id: "sweeteners", label: "Honey & Sweeteners", activeClasses: "border-coral/60 bg-coral/20 text-coral shadow-[0_8px_18px_-8px_rgba(208,90,43,0.5)]" },
  { id: "pantry", label: "Pantry", activeClasses: "border-leaf/50 bg-leaf/20 text-leaf shadow-[0_8px_18px_-8px_rgba(46,106,58,0.5)]" },
];

export function Shop({ products }: { products: Product[] }) {
  const [active, setActive] = React.useState("all");
  const visible =
    active === "all" ? products : products.filter((p) => p.category === active);
  const countFor = (id: string) =>
    id === "all" ? products.length : products.filter((p) => p.category === id).length;

  return (
    <section id="shop" className="scroll-mt-24 border-t border-gold/15 bg-background py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-gold">
              The full harvest
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Our kitchen <span className="gold-text">shelf</span>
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
                className={`rounded-full border px-3.5 py-1.5 text-[0.78rem] font-bold transition-all duration-300 ${
                  active === f.id
                    ? f.activeClasses
                    : "border-gold/20 bg-card/70 text-cream/70 hover:border-gold/45 hover:text-gold-light"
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

        <motion.div
          layout
          className="mt-9 grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4"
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
