"use client";

import { motion } from "framer-motion";
import { Check, X, Leaf, Factory, Info } from "lucide-react";

/* Wood-pressed vs refined — the honest, generic comparison.
   Describes standard industrial refining practice, never a named brand. */

const ROWS = [
  {
    label: "Pressing temperature",
    ours: "Below 40°C — the wooden ganuga never scorches the seed",
    theirs: "High-heat extraction, often above 200°C",
  },
  {
    label: "Extraction medium",
    ours: "Pressure alone — wood, seed and patience",
    theirs: "Hexane, a petroleum-derived solvent, is industry-standard",
  },
  {
    label: "After pressing",
    ours: "Days of natural settling, then cloth filtration",
    theirs: "Degummed, neutralised, bleached and deodorised",
  },
  {
    label: "Nutrients & antioxidants",
    ours: "Vitamin E, natural fats and antioxidants stay intact",
    theirs: "Refining strips most micronutrients along with the smell",
  },
  {
    label: "Aroma & colour",
    ours: "Seed-true — each oil smells like its own seed",
    theirs: "Standardised: odourless, pale, interchangeable",
  },
  {
    label: "Additives",
    ours: "Nothing added, nothing removed",
    theirs: "Synthetic antioxidants and antifoaming agents are common",
  },
  {
    label: "Winter behaviour",
    ours: "May thicken or deposit — the fingerprint of an unrefined oil",
    theirs: "Uniformly thin year-round, by design",
  },
  {
    label: "Traceability",
    ours: "Farm-named origin and a batch code on every bottle",
    theirs: "Blended commodity pools with no single farm behind them",
  },
];

export function Compare() {
  return (
    <section
      id="compare"
      className="scroll-mt-24 border-y border-border bg-background py-16 sm:py-20"
      aria-label="Wood-pressed versus refined oil comparison"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-accent px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-leaf-dark">
            The honest comparison
          </span>
          <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
            Wood-pressed <em className="italic font-medium text-leaf-dark">vs</em> refined
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
            Big refining exists to make oil cheap, uniform and shelf-eternal.
            Our process exists to keep it honest. Here is the difference, side
            by side.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mt-12 overflow-hidden rounded-3xl border border-border bg-card shadow-[0_24px_60px_-30px_rgba(59,44,24,0.35)]"
        >
          {/* column headers */}
          <div className="grid gap-px bg-border sm:grid-cols-[0.9fr_1.15fr_1.15fr]">
            <div className="hidden items-end bg-card px-5 pb-4 pt-6 sm:flex">
              <span className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-muted-foreground">
                What matters
              </span>
            </div>
            <div className="relative bg-primary px-5 py-4 sm:pt-6">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cream/40 to-transparent"
              />
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-cream/15 text-cream">
                  <Leaf className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-display text-[1.02rem] font-semibold leading-tight text-cream">
                    Dhara wood-pressed
                  </span>
                  <span className="block text-[0.62rem] font-bold uppercase tracking-[0.16em] text-cream/70">
                    The ganuga way
                  </span>
                </div>
              </div>
            </div>
            <div className="bg-secondary px-5 py-4 sm:pt-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 bg-card text-forest/60">
                  <Factory className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-display text-[1.02rem] font-semibold leading-tight text-forest/75">
                    Typical refined oil
                  </span>
                  <span className="block text-[0.62rem] font-bold uppercase tracking-[0.16em] text-forest/50">
                    Industrial standard
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* rows */}
          <div className="grid gap-px bg-border">
            {ROWS.map((r, i) => (
              <div
                key={r.label}
                className={`grid bg-card sm:grid-cols-[0.9fr_1.15fr_1.15fr] ${
                  i % 2 === 1 ? "bg-secondary/40" : ""
                }`}
              >
                <div className="px-5 pt-4 sm:flex sm:items-center sm:py-4">
                  <span className="text-[0.72rem] font-bold uppercase tracking-wide text-forest/80">
                    {r.label}
                  </span>
                </div>
                <div className="flex items-start gap-2.5 px-5 pb-3 pt-2 sm:py-4">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-leaf/15 text-leaf-dark">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="text-[0.82rem] font-medium leading-relaxed text-forest">
                    {r.ours}
                  </span>
                </div>
                <div className="flex items-start gap-2.5 border-t border-dashed border-border px-5 pb-4 pt-3 sm:border-l-0 sm:border-t-0 sm:py-4">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-coral/10 text-coral">
                    <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span className="text-[0.82rem] leading-relaxed text-muted-foreground">
                    {r.theirs}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* footnote */}
          <div className="flex items-start gap-2.5 border-t border-border bg-background px-5 py-4">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" aria-hidden="true" />
            <p className="text-[0.72rem] leading-relaxed text-muted-foreground">
              This comparison describes generic industrial refining practice —
              not any specific brand. Both kinds of oil are legal and sold
              everywhere; we just believe the slow wooden way keeps what the
              seed spent a season building.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
