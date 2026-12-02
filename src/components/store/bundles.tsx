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
  const featured = BUNDLES.filter((b) => b.image);
  const rest = BUNDLES.filter((b) => !b.image);

  return (
    <section
      id="bundles"
      className="relative scroll-mt-24 border-y border-gold/20 bg-espresso py-14 wood-grain sm:py-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-40 top-10 h-[26rem] w-[26rem] rounded-full bg-gold/10 blur-[130px]"
      />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.2em] text-gold">
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              Bundle &amp; save up to 12%
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">
              Curated packs,{" "}
              <span className="gold-text">village prices</span>
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              Our grandmothers never bought one thing at a time — kitchens run
              on combos. These packs are priced the same way.
            </p>
          </div>
        </motion.div>

        {/* hero-shot bundle cards */}
        <motion.ul
          className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.2 }}
          transition={{ staggerChildren: 0.09 }}
        >
          {featured.map((b) => {
            const { lines, total, price, save } = bundlePrice(b);
            return (
              <motion.li
                key={b.id}
                variants={{
                  initial: { opacity: 0, y: 18 },
                  animate: { opacity: 1, y: 0 },
                }}
                transition={{ duration: 0.45 }}
                className="card-gold group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gold/20 bg-card shadow-[0_14px_34px_-18px_rgba(0,0,0,0.75)]"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-sand">
                  <img
                    src={asset(b.image!)}
                    alt={`${b.name} — ${lines
                      .map(({ item }) => item?.name)
                      .filter(Boolean)
                      .join(", ")}`}
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                    loading="lazy"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-card to-transparent"
                  />
                  {b.badge && (
                    <Badge className="absolute right-3 top-3 gap-1 rounded-full bg-gradient-to-r from-gold-dark to-gold px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-espresso-deep shadow-md">
                      {b.badge}
                    </Badge>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h3 className="font-display text-[1.12rem] font-semibold text-forest">
                    {b.name}
                  </h3>
                  <p className="mt-1.5 text-[0.78rem] leading-relaxed text-muted-foreground">
                    {b.blurb}
                  </p>
                  <ul className="mt-3 space-y-1">
                    {lines.map(({ item, pack }) => (
                      <li
                        key={item?.slug ?? Math.random()}
                        className="flex items-center justify-between text-[0.72rem]"
                      >
                        <span className="text-cream/80">
                          {item?.name}{" "}
                          <span className="text-muted-foreground">
                            · {pack?.sub}
                          </span>
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatINR(pack?.price ?? 0)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-4">
                    <div className="flex items-end gap-2">
                      <span className="font-display text-xl font-semibold text-gold-light">
                        {formatINR(price)}
                      </span>
                      <span className="text-[0.75rem] font-semibold text-muted-foreground line-through">
                        {formatINR(total)}
                      </span>
                      <Badge className="h-5 gap-0.5 rounded-full border border-leaf/40 bg-leaf/15 px-1.5 text-[0.6rem] font-bold text-leaf">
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
                      className="btn-sheen mt-3 h-10 w-full gap-1.5 rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 text-[0.8rem] font-bold"
                    >
                      <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      Add bundle to basket
                    </Button>
                  </div>
                </div>
              </motion.li>
            );
          })}
        </motion.ul>

        {/* compact bundle cards (no photo) */}
        <motion.ul
          className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          initial="initial"
          whileInView="animate"
          viewport={{ once: true, amount: 0.2 }}
          transition={{ staggerChildren: 0.07 }}
        >
          {rest.map((b) => {
            const { lines, total, price, save } = bundlePrice(b);
            return (
              <motion.li
                key={b.id}
                variants={{
                  initial: { opacity: 0, y: 14 },
                  animate: { opacity: 1, y: 0 },
                }}
                transition={{ duration: 0.4 }}
                className="card-gold group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gold/18 bg-card/70 p-5"
              >
                {b.badge && (
                  <Badge className="absolute right-4 top-4 gap-1 rounded-full border border-gold/45 bg-gold/12 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-gold">
                    {b.badge}
                  </Badge>
                )}
                <div className="flex -space-x-4">
                  {lines.map(({ item }) => (
                    <button
                      key={item?.slug ?? Math.random()}
                      type="button"
                      onClick={() => item && openProduct(item.slug)}
                      aria-label={`View ${item?.name}`}
                      className="relative h-16 w-16 overflow-hidden rounded-xl border-2 border-card bg-sand shadow-md ring-1 ring-gold/25 transition-transform duration-300 hover:-translate-y-1"
                    >
                      <img
                        src={item ? asset(item.image) : ""}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
                <h3 className="mt-4 font-display text-[1.05rem] font-semibold text-forest">
                  {b.name}
                </h3>
                <p className="mt-1.5 text-[0.76rem] leading-relaxed text-muted-foreground">
                  {b.blurb}
                </p>
                <div className="mt-auto pt-4">
                  <div className="flex items-end gap-2">
                    <span className="font-display text-lg font-semibold text-gold-light">
                      {formatINR(price)}
                    </span>
                    <span className="text-[0.72rem] font-semibold text-muted-foreground line-through">
                      {formatINR(total)}
                    </span>
                    <Badge className="h-5 gap-0.5 rounded-full border border-leaf/40 bg-leaf/15 px-1.5 text-[0.6rem] font-bold text-leaf">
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
                    className="mt-3 h-9 w-full gap-1.5 rounded-full border border-gold/40 bg-gold/10 text-[0.78rem] font-bold text-gold-light transition-all duration-300 hover:border-gold/70 hover:bg-gold/20"
                  >
                    <PackageCheck className="h-4 w-4" aria-hidden="true" />
                    Add bundle
                  </Button>
                </div>
              </motion.li>
            );
          })}
        </motion.ul>

        {/* Subscribe & Save strip — engraved gold on deep forest */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="ornate-frame relative mt-10 flex flex-col items-start gap-4 overflow-hidden rounded-2xl border border-gold/30 bg-leaf-dark/90 p-6 text-cream wood-grain sm:flex-row sm:items-center sm:justify-between"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gold/15 blur-[90px]"
          />
          <div className="relative flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-gold/40 bg-gold/15 text-gold-light">
              <Repeat className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-xl font-semibold text-gold-light">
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
            className="btn-sheen relative h-11 shrink-0 rounded-full bg-primary text-primary-foreground shadow-[0_10px_24px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark hover:shadow-[0_14px_30px_-8px_rgba(46,91,60,0.65),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 px-7 font-bold"
          >
            <a href="#shop">Choose your staples</a>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
