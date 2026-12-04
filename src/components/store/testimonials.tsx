"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { BadgeCheck, Quote } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { REVIEW_SEEDS, STORE_RATING, itemFor } from "@/lib/social";
import { useUI } from "@/lib/ui";
import { Stars } from "./stars";

// Six hand-picked reviews from the seeded set — the most vivid, most
// "grandmother-approved" voices across oils, ghee and honey.
const CURATED: { slug: string; id: string }[] = [
  { slug: "groundnut-oil", id: "go1" },
  { slug: "cow-ghee", id: "cg1" },
  { slug: "honey", id: "ho1" },
  { slug: "coconut-oil", id: "co1" },
  { slug: "sesame-oil", id: "se1" },
  { slug: "safflower-oil", id: "sa1" },
];

const AVATAR_TINTS = [
  "bg-gradient-to-br from-gold to-gold-dark text-espresso-deep",
  "bg-gradient-to-br from-leaf to-leaf-dark text-white",
  "bg-gradient-to-br from-coral to-[#d05a2b] text-white",
  "bg-gradient-to-br from-sky-teal to-[#5a6a2e] text-white",
  "bg-gradient-to-br from-gold-dark to-coral text-white",
  "bg-gradient-to-br from-leaf-dark to-gold-dark text-white",
];

const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

export function Testimonials() {
  const openProduct = useUI((s) => s.openProduct);

  const reviews = CURATED.map(({ slug, id }) => {
    const r = REVIEW_SEEDS[slug]?.find((x) => x.id === id);
    if (!r) return null;
    return { ...r, slug, product: itemFor(slug) };
  }).filter(Boolean) as (typeof CURATED[number] & {
    author: string;
    city?: string;
    rating: number;
    title: string;
    body: string;
    verified: boolean;
    product?: ReturnType<typeof itemFor>;
  })[];

  return (
    <section
      id="reviews"
      className="relative scroll-mt-24 overflow-hidden bg-secondary/40 py-14 sm:py-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-28 top-8 h-72 w-72 rounded-full bg-gold/15 blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 bottom-4 h-64 w-64 rounded-full bg-leaf/10 blur-[100px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          className="mx-auto max-w-2xl text-center"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
        >
          <Badge className="gap-1.5 rounded-full border-gold/40 bg-gold/10 px-3 py-1 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-gold-dark">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Verified kitchen reviews
          </Badge>
          <h2 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight text-forest sm:text-4xl">
            Kitchens that made{" "}
            <span className="italic text-gold-dark">the switch</span>
          </h2>
          <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[0.9rem] text-muted-foreground">
            <Stars value={STORE_RATING.avg} size={14} />
            <span className="font-bold text-forest">
              {STORE_RATING.avg.toFixed(1)} average
            </span>
            <span>from {STORE_RATING.count} verified reviews</span>
          </p>
        </motion.div>

        <motion.ul
          className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.15 }}
          transition={{ staggerChildren: 0.09 }}
        >
          {reviews.map((r, i) => (
            <motion.li
              key={r.id}
              variants={{
                initial: { opacity: 0, y: 22 },
                animate: { opacity: 1, y: 0 },
              }}
              transition={{ duration: 0.45 }}
              className="flex h-full flex-col rounded-2xl border border-border/70 bg-card p-5 shadow-[0_2px_12px_-8px_rgba(74,45,23,0.25)] transition-all hover:-translate-y-1 hover:border-gold/40 hover:shadow-[0_16px_32px_-18px_rgba(138,90,36,0.4)]"
            >
              <div className="flex items-center justify-between gap-2">
                <Stars value={r.rating} size={13} />
                <Quote
                  className="h-5 w-5 text-gold/50"
                  aria-hidden="true"
                />
              </div>

              <h3 className="mt-2.5 font-display text-[1.05rem] font-semibold leading-snug text-forest">
                {r.title}
              </h3>
              <p className="mt-1.5 line-clamp-4 text-[0.83rem] leading-relaxed text-muted-foreground">
                {r.body}
              </p>

              <div className="mt-auto flex items-center gap-3 pt-4">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-[0.72rem] ${AVATAR_TINTS[i % AVATAR_TINTS.length]}`}
                  aria-hidden="true"
                >
                  {initials(r.author)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-1.5 text-[0.85rem] font-semibold text-forest">
                    {r.author}
                    {r.verified && (
                      <BadgeCheck
                        className="h-3.5 w-3.5 text-sky-teal"
                        aria-label="Verified purchase"
                      />
                    )}
                  </span>
                  <span className="text-[0.72rem] text-muted-foreground">
                    {r.city} · verified buyer
                  </span>
                </span>
                {r.product && (
                  <button
                    type="button"
                    onClick={() => openProduct(r.slug)}
                    className="shrink-0 rounded-full border border-border bg-background px-2.5 py-1 text-[0.66rem] font-bold uppercase tracking-wide text-leaf-dark transition-colors hover:border-gold/60 hover:text-gold-dark"
                  >
                    {r.product.name}
                  </button>
                )}
              </div>
            </motion.li>
          ))}
        </motion.ul>

        <motion.div
          className="mx-auto mt-10 flex max-w-3xl flex-col items-center gap-3 rounded-2xl border border-leaf/30 bg-accent px-6 py-6 text-center sm:flex-row sm:justify-between sm:text-left"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
        >
          <p className="text-[0.92rem] leading-relaxed text-forest">
            <span className="font-display font-semibold">
              Taste the difference yourself.
            </span>{" "}
            Every bottle carries our purity promise —{" "}
            <span className="font-semibold text-gold-dark">
              not pure, fully refunded
            </span>
            .
          </p>
          <Button
            asChild
            size="lg"
            className="btn-sheen h-11 shrink-0 rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 px-6 text-[0.9rem] font-bold"
          >
            <a href="#shop">Shop the harvest</a>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
