"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MapPin, Plus, Check, Sparkles, Eye, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { asset } from "@/lib/asset";
import {trackCommerce} from "@/lib/analytics-client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { ratingFor, LOW_STOCK } from "@/lib/social";
import { useUI } from "@/lib/ui";
import { Stars } from "./stars";
import type { Pack, Product } from "@/lib/types";
import {packPurchasable} from "@/lib/catalogue-discovery";

function ProductCard({ product, preferredPackId,compact=false }: { product: Product;preferredPackId?:string;compact?:boolean }) {
  const add = useCart((s) => s.add);
  const openProduct = useUI((s) => s.openProduct);
  const [packIdx, setPackIdx] = React.useState(()=>Math.max(0,product.packs.findIndex(p=>p.id===preferredPackId)));
  const [adding, setAdding] = React.useState(false);
  const pack: Pack | undefined = product.packs[packIdx] ?? product.packs[0];
  const rating = React.useMemo(() => ratingFor(product.slug), [product.slug]);
  // Live batch inventory (server mode) drives the badge; the static export
  // falls back to the marketing copy.
  const liveStock = pack?.stock;
  const low =
    liveStock !== undefined
      ? liveStock > 0 && liveStock <= 5
        ? liveStock
        : null
      : LOW_STOCK[product.slug];
  const soldOut = !packPurchasable(pack,process.env.NEXT_PUBLIC_BACKEND==="1");

  if (!pack) return null;

  const handleAdd = () => {
    if (soldOut) return;
    if (!add(product, pack, 1)) {toast.info("Basket quantity limit reached");return;}
    trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:1}]);
    setAdding(true);
    toast.success(`${product.name} · ${pack.label} added to basket`, {
      description: `${formatINR(pack.price)} — ${pack.perUnit}`,
    });
    setTimeout(() => setAdding(false), 1100);
  };

  return (
    <article className={"card-gold group relative flex h-full min-w-0 overflow-hidden rounded-xl border border-border bg-card "+(compact?"flex-row":"flex-col")}>
      <div className={"relative overflow-hidden bg-sand "+(compact?"w-[34%] min-w-[96px] shrink-0 self-stretch":"aspect-square")}>
        <button
          type="button"
          className="absolute inset-0 h-full w-full cursor-pointer"
          onClick={() => openProduct(product.slug)}
          aria-label={`Quick view ${product.name}`}
        >
          <img
            src={asset(product.image)}
            alt={`${product.name} — ${product.material ?? "natural"} ${
              product.source ? `from ${product.source}` : ""
            }`}
            className="h-full w-full object-contain transition-transform duration-300 motion-safe:group-hover:scale-[1.025]"
            loading="lazy"
          />
        </button>
        {/* soft bottom fade over the photo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-espresso-deep/35 to-transparent"
        />
        {product.featured && (
          <Badge className="absolute left-3 top-3 gap-1 rounded-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-espresso-deep shadow-md">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {process.env.NEXT_PUBLIC_BACKEND==="1"?"Featured":"Bestseller"}
          </Badge>
        )}
        {pack.save ? (
          <Badge className="absolute right-3 top-3 rounded-full bg-coral px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-white shadow-md">
            Save {formatINR(pack.save)}
          </Badge>
        ) : null}
        {soldOut ? (
          <span className="absolute left-3 top-[3.6rem] inline-flex items-center gap-1 rounded-full bg-coral/90 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
            Out of stock
          </span>
        ) : low ? (
          <span className="absolute left-3 top-[3.6rem] inline-flex items-center gap-1 rounded-full bg-espresso-deep/90 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-gold backdrop-blur-sm">
            <Flame className="h-3 w-3" aria-hidden="true" />
            Only {low} left
          </span>
        ) : null}
        <button
          type="button"
          onClick={() => openProduct(product.slug)}
          aria-label={`Quick view ${product.name}`}
          className="absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-full border border-gold/40 bg-espresso/85 text-gold-light shadow-md backdrop-blur-sm transition-all duration-300 hover:scale-110 hover:border-gold hover:bg-espresso"
        >
          <Eye className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        <h3 className="font-display text-[1.05rem] font-semibold leading-snug text-forest">
          <Link className="cursor-pointer text-left transition-colors hover:text-leaf-dark" href={"/products/"+encodeURIComponent(product.slug)}>{product.name}</Link>
        </h3>
        {process.env.NEXT_PUBLIC_BACKEND!=="1"&&<button
          type="button"
          className="mt-1 inline-flex items-center gap-1.5"
          onClick={() => openProduct(product.slug)}
          aria-label={`${product.name} — ${rating.avg.toFixed(1)} out of 5, ${rating.count} reviews`}
        >
          <Stars value={rating.avg} size={13} />
          <span className="text-[0.68rem] font-bold text-forest/85">
            {rating.avg.toFixed(1)}
          </span>
          <span className="text-[0.68rem] font-medium text-muted-foreground">
            ({rating.count})
          </span>
        </button>}
        <p className="mt-1 line-clamp-1 text-[0.78rem] text-muted-foreground">
          {product.tagline}
        </p>

        <p className="mt-2.5 flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-wide text-gold-dark">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="line-clamp-1">{product.source}</span>
        </p>

        <div
          role="group"
          aria-label={`Pack sizes for ${product.name}`}
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {product.packs.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPackIdx(i)}
              aria-pressed={i === packIdx}
              className={`min-h-9 rounded-full border px-3 py-1.5 text-[0.72rem] font-bold transition-all duration-300 ${
                i === packIdx
                  ? "border-leaf-dark/60 bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.18)]"
                  : "border-border bg-secondary text-forest/75 hover:border-leaf/50 hover:text-leaf-dark"
              }`}
            >
              {p.sub||p.label}
            </button>
          ))}
        </div>

        <div className="mt-auto pt-3.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-display text-lg font-semibold leading-none text-forest">
                {formatINR(pack.price)}
              </span>
              <span className="mt-1 text-[0.66rem] font-semibold text-muted-foreground">
                {pack.perUnit}
              </span>
            </div>
            <Button
              onClick={handleAdd}
              disabled={soldOut}
              size="sm"
              aria-label={`Add ${product.name} ${pack.label} to basket`}
              className="btn-sheen h-9 gap-1.5 rounded-full bg-primary px-4 text-[0.8rem] font-bold text-primary-foreground shadow-[0_8px_20px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-leaf-dark hover:shadow-[0_12px_26px_-8px_rgba(46,91,60,0.7),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.25)]"
            >
              {adding ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {soldOut?"Unavailable":adding ? "Added" : "Add"}
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="aspect-square animate-pulse bg-sand" />
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
        <div className="mt-auto flex items-end justify-between">
          <div className="h-6 w-20 animate-pulse rounded bg-muted" />
          <div className="h-9 w-20 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}

export { ProductCard, ProductCardSkeleton };
