"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { asset } from "@/lib/asset";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { BUNDLES, type Bundle, bundlePrice } from "@/lib/social";
import { useProductStore } from "@/lib/product-store";
import { useUI } from "@/lib/ui";
import {
  Gift,
  Leaf,
  PackageCheck,
  Repeat,
  Sparkles,
} from "lucide-react";

/* Curated packs — the village-shop shelf. A warm sand band directly under
   the hero carrying an auto-moving horizontal shelf of bundle cards.
   The track loops seamlessly (the card list is rendered twice), pauses on
   hover/focus, and degrades to a swipeable row under reduced motion. */

type CardData = ReturnType<typeof bundlePrice> & { b: Bundle };

function PackMedia({ data }: { data: CardData }) {
  const { b, lines } = data;

  if (b.image) {
    return (
      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
        <img
          src={asset(b.image)}
          alt={`${b.name} — ${lines
            .map(({ item }) => item?.name)
            .filter(Boolean)
            .join(", ")}`}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          loading="lazy"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-card/90 to-transparent"
        />
        {b.badge && (
          <Badge className="absolute right-3.5 top-3.5 gap-1 rounded-full bg-gradient-to-r from-gold-dark to-gold px-3 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-espresso-deep shadow-[0_6px_14px_-6px_rgba(59,44,24,0.55)]">
            {b.badge}
          </Badge>
        )}
      </div>
    );
  }

  /* No dedicated pack photo — build one: the first product's kitchen
     photography full-bleed, with the remaining members stacked as small
     framed thumbnails at the corner. Every card on the shelf then carries
     the same warm photographic voice. */
  const cover = lines.find(({ item }) => item);
  const rest = lines.filter(({ item }) => item).slice(1, 4);
  const extra = lines.length - 1 - rest.length;
  return (
    <div className="relative aspect-[4/3] overflow-hidden bg-sand">
      {cover?.item && (
        <img
          src={asset(cover.item.image)}
          alt={`${b.name} — ${lines
            .map(({ item }) => item?.name)
            .filter(Boolean)
            .join(", ")}`}
          className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          loading="lazy"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-espresso-deep/70 via-espresso-deep/10 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-espresso-deep/60 to-transparent"
      />
      <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
        <span className="rounded-full bg-espresso-deep/80 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-cream backdrop-blur-sm">
          {lines.length} in the pack
        </span>
        <span className="flex -space-x-2.5">
          {rest.map(({ item }) => (
            <span
              key={item!.slug}
              className="block h-8 w-8 overflow-hidden rounded-lg border-2 border-cream/90 bg-sand shadow-md"
            >
              <img
                src={asset(item!.image)}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
              />
            </span>
          ))}
          {extra > 0 && (
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-cream/90 bg-gold-dark text-[0.58rem] font-bold text-espresso-deep shadow-md">
              +{extra}
            </span>
          )}
        </span>
      </div>
      {b.badge && (
        <Badge className="absolute right-3.5 top-3.5 gap-1 rounded-full bg-gradient-to-r from-gold-dark to-gold px-3 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-espresso-deep shadow-[0_6px_14px_-6px_rgba(59,44,24,0.55)]">
          {b.badge}
        </Badge>
      )}
    </div>
  );
}

function PackCard({ data }: { data: CardData }) {
  const addToCart = useCart((s) => s.add);
  const products = useProductStore((s) => s.items);
  const { b, lines, total, price, save } = data;

  return (
    <li className="card-gold group relative mr-6 flex w-[264px] shrink-0 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-[0_18px_40px_-24px_rgba(59,44,24,0.45)] sm:w-[300px]">
      <PackMedia data={data} />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-[1.08rem] font-semibold leading-snug text-foreground">
          {b.name}
        </h3>
        <p className="mt-1.5 text-[0.78rem] leading-relaxed text-muted-foreground">
          {b.blurb}
        </p>
        <p className="mt-2.5 text-[0.72rem] font-semibold uppercase tracking-wide text-leaf-dark/90">
          {lines.length} pack ·{" "}
          <span className="font-normal normal-case tracking-normal text-muted-foreground">
            {lines
              .map(({ item, pack }) => `${item?.name} ${pack?.sub}`)
              .join(" + ")}
          </span>
        </p>
        <div className="mt-auto pt-4">
          <div className="flex items-end gap-2">
            <span className="font-display text-[1.35rem] font-bold leading-none text-leaf-dark">
              {formatINR(price)}
            </span>
            <span className="text-[0.75rem] font-semibold text-muted-foreground line-through">
              {formatINR(total)}
            </span>
            <Badge className="h-6 gap-0.5 rounded-full border border-leaf/40 bg-accent px-2 text-[0.62rem] font-bold text-accent-foreground">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              save {formatINR(save)}
            </Badge>
          </div>
          <Button
            onClick={() => {
              for (const { item, pack } of lines) {
                if (!item || !pack) continue;
                // prefer the live (DB-backed) product + pack so basket
                // prices match what the admin last saved
                const live = products.find((p) => p.slug === item.slug);
                const livePack = live?.packs.find((p) => p.id === pack.id) ?? pack;
                addToCart(live ?? { ...item, id: item.slug }, livePack, 1);
              }
              toast.success(`${b.name} added to basket`, {
                description: `${lines.length} items · you saved ${formatINR(save)}`,
              });
            }}
            className="btn-sheen mt-3.5 h-10 w-full gap-1.5 rounded-full bg-primary text-[0.8rem] font-bold text-primary-foreground shadow-[0_10px_22px_-8px_rgba(46,91,60,0.5),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:-translate-y-0.5 hover:bg-leaf-dark active:translate-y-0 active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.25)]"
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            Add pack to basket
          </Button>
        </div>
      </div>
    </li>
  );
}

export function Bundles() {
  const openProduct = useUI((s) => s.openProduct);
  const [held, setHeld] = React.useState(false);
  const cards: CardData[] = BUNDLES.map((b) => ({ b, ...bundlePrice(b) }));
  void openProduct; // kept for future "view contents" links

  return (
    <section
      id="bundles"
      className="relative scroll-mt-24 border-y border-border bg-secondary/45 py-12 sm:py-16"
    >
      {/* warm band texture: faint brass halo top-left, hairline gold top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-6 h-72 w-72 rounded-full bg-gold/10 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 bottom-0 h-72 w-72 rounded-full bg-leaf/10 blur-[110px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
        >
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-leaf/40 bg-accent px-4 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.2em] text-leaf-dark shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              Bundle &amp; save up to 12%
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Curated packs,{" "}
              <em className="italic font-medium text-leaf-dark">
                village prices
              </em>
            </h2>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-muted-foreground">
              Our grandmothers never bought one thing at a time — kitchens run
              on combos. These packs are priced the same way.
            </p>
          </div>
          <p className="flex shrink-0 items-center gap-2 text-[0.72rem] font-semibold uppercase tracking-wide text-muted-foreground">
            <Leaf className="h-3.5 w-3.5 text-leaf-dark" aria-hidden="true" />
            The shelf keeps moving — tap or hover to pause &amp; read
          </p>
        </motion.div>
      </div>

      {/* ——— the moving shelf ——— */}
      <div
        role="region"
        aria-label="Curated bundle packs — auto-scrolling shelf, tap or hover to pause"
        className={`packs-viewport packs-band relative mt-8 overflow-hidden py-2 ${
          held ? "packs-hold" : ""
        }`}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerLeave={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
      >
        {/* band-coloured edge washes — cards dissolve into the band */}
        <div
          aria-hidden="true"
          className="packs-wash-l pointer-events-none absolute inset-y-0 left-0 z-10 w-[13%]"
        />
        <div
          aria-hidden="true"
          className="packs-wash-r pointer-events-none absolute inset-y-0 right-0 z-10 w-[13%]"
        />
        <div className="packs-track flex w-max px-6">
          <ul className="flex">
            {cards.map((data) => (
              <PackCard key={data.b.id} data={data} />
            ))}
          </ul>
          <ul className="flex" aria-hidden="true">
            {cards.map((data) => (
              <PackCard key={`dup-${data.b.id}`} data={data} />
            ))}
          </ul>
        </div>
      </div>

      {/* ——— subscribe & save ——— */}
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5 }}
          className="relative mt-8 flex flex-col items-start gap-4 overflow-hidden rounded-2xl border border-leaf-dark/50 bg-leaf-dark px-6 py-5 text-cream sm:flex-row sm:items-center sm:justify-between"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-gold/15 blur-[90px]"
          />
          <div className="relative flex items-start gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 bg-gold/15 text-gold-light">
              <Repeat className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-display text-lg font-semibold text-cream">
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
            className="btn-sheen relative h-11 shrink-0 rounded-full border border-gold-light/40 bg-gold-light px-7 font-bold text-espresso-deep transition-all hover:-translate-y-0.5 hover:bg-gold active:translate-y-0"
          >
            <a href="#shop">Choose your staples</a>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}
