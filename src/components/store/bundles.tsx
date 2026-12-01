"use client";

import { motion } from "framer-motion";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { asset } from "@/lib/asset";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { BUNDLES, bundlePrice, itemFor } from "@/lib/social";
import { useUI } from "@/lib/ui";
import { Gift, PackageCheck, Repeat, Percent } from "lucide-react";

export function Bundles() {
  const addToCart = useCart((s) => s.add);
  const openProduct = useUI((s) => s.openProduct);

  return (
    <section
      id="bundles"
      className="scroll-mt-24 border-y border-border/60 bg-secondary/45 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <Badge className="gap-1.5 rounded-full bg-gradient-to-r from-coral to-[#cf7242] px-3.5 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.16em] text-white shadow-[0_8px_18px_-8px_rgba(180,71,31,0.55)]">
              <Gift className="h-3 w-3" aria-hidden="true" />
              Bundle &amp; save up to 12%
            </Badge>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Curated packs, village prices
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Our grandmothers never bought one thing at a time — kitchens run
              on combos. These packs are priced the same way.
            </p>
          </div>
        </motion.div>

        <motion.ul
          className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.2 }}
          transition={{ staggerChildren: 0.08 }}
        >
          {BUNDLES.map((b) => {
            const { lines, total, price, save } = bundlePrice(b);
            return (
              <motion.li
                key={b.id}
                variants={{
                  initial: { opacity: 0, y: 18 },
                  animate: { opacity: 1, y: 0 },
                }}
                transition={{ duration: 0.45 }}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card p-5 transition-all hover:-translate-y-1 hover:shadow-[0_20px_38px_-18px_rgba(74,45,23,0.35)]"
              >
                {b.badge && (
                  <Badge className="absolute right-4 top-4 gap-1 rounded-full bg-gradient-to-r from-gold-dark to-gold px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-forest-deep shadow-md">
                    {b.badge}
                  </Badge>
                )}
                <div className="flex -space-x-4">
                  {lines.map(({ item }) => (
                    item && (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => openProduct(item.slug)}
                        aria-label={`View ${item.name}`}
                        className="relative h-16 w-16 overflow-hidden rounded-xl border-2 border-card bg-sand shadow-md transition-transform hover:-translate-y-1"
                      >
                        <img
                          src={asset(item.image)}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </button>
                    )
                  ))}
                </div>
                <h3 className="mt-4 font-display text-[1.1rem] font-semibold text-forest">
                  {b.name}
                </h3>
                <p className="mt-1.5 text-[0.78rem] leading-relaxed text-muted-foreground">
                  {b.blurb}
                </p>
                <ul className="mt-3 space-y-1">
                  {lines.map(({ item, pack }) => (
                    item && (
                      <li
                        key={item.slug}
                        className="flex items-center justify-between text-[0.72rem]"
                      >
                        <span className="text-foreground/75">
                          {item.name}{" "}
                          <span className="text-muted-foreground">
                            · {pack?.sub}
                          </span>
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatINR(pack?.price ?? 0)}
                        </span>
                      </li>
                    )
                  ))}
                </ul>
                <div className="mt-auto pt-4">
                  <div className="flex items-end gap-2">
                    <span className="font-display text-xl font-semibold text-forest">
                      {formatINR(price)}
                    </span>
                    <span className="text-[0.75rem] font-semibold text-muted-foreground line-through">
                      {formatINR(total)}
                    </span>
                    <Badge className="h-5 gap-0.5 rounded-full bg-leaf-dark px-1.5 text-[0.6rem] font-bold text-white">
                      <Percent className="h-2.5 w-2.5" aria-hidden="true" />
                      save {formatINR(save)}
                    </Badge>
                  </div>
                  <Button
                    onClick={() => {
                      for (const { item, pack } of lines) {
                        if (item && pack) addToCart(item, pack, 1);
                      }
                      toast.success(`${b.name} added to basket`, {
                        description: `${lines.length} items · you saved ${formatINR(save)}`,
                      });
                    }}
                    className="mt-3 h-10 w-full gap-1.5 rounded-full bg-gradient-to-r from-leaf-dark to-leaf text-[0.8rem] font-bold text-white shadow-[0_8px_18px_-8px_rgba(138,90,36,0.65)] transition-all hover:shadow-[0_10px_22px_-8px_rgba(138,90,36,0.8)]"
                  >
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />
                    Add bundle to basket
                  </Button>
                </div>
              </motion.li>
            );
          })}
        </motion.ul>

        {/* Subscribe & Save strip */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="mt-8 flex flex-col items-start gap-4 overflow-hidden rounded-2xl bg-forest p-6 text-cream wood-grain sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gold/15 text-gold">
              <Repeat className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-xl font-semibold">
                Never run dry — Subscribe &amp; Save 10%
              </h3>
              <p className="mt-1 max-w-xl text-[0.8rem] leading-relaxed text-cream/80">
                Monthly refills of any oil, ghee or honey, delivered before you
                notice the jar is empty. Skip a month or cancel anytime, from
                your account.
              </p>
            </div>
          </div>
          <Button
            asChild
            className="h-11 shrink-0 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-6 font-bold text-forest-deep shadow-[0_10px_24px_-10px_rgba(217,161,59,0.7)]"
          >
            <a href="#shop">Choose your staples</a>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
