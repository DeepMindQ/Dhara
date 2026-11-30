"use client";

import * as React from "react";
import Image from "next/image";
import { toast } from "sonner";
import { MapPin, Plus, Minus, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import type { Pack, Product } from "@/lib/types";

function ProductCard({ product }: { product: Product }) {
  const add = useCart((s) => s.add);
  const [packIdx, setPackIdx] = React.useState(0);
  const [adding, setAdding] = React.useState(false);
  const pack: Pack | undefined = product.packs[packIdx];

  if (!pack) return null;

  const handleAdd = () => {
    add(product, pack, 1);
    setAdding(true);
    toast.success(`${product.name} · ${pack.label} added to basket`, {
      description: `${formatINR(pack.price)} — ${pack.perUnit}`,
    });
    setTimeout(() => setAdding(false), 1100);
  };

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-[0_2px_10px_-6px_rgba(26,46,34,0.18)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(26,46,34,0.28)]">
      <div className="relative aspect-square overflow-hidden bg-secondary/40">
        <Image
          src={product.image}
          alt={`${product.name} — ${product.material ?? "natural"} ${
            product.source ? `from ${product.source}` : ""
          }`}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        {product.featured && (
          <Badge className="absolute left-3 top-3 gap-1 rounded-full bg-leaf-dark/90 px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-cream backdrop-blur">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Bestseller
          </Badge>
        )}
        {pack.save ? (
          <Badge className="absolute right-3 top-3 rounded-full bg-gold/95 px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-white">
            Save {formatINR(pack.save)}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display text-[1.05rem] font-semibold leading-snug text-forest">
          {product.name}
        </h3>
        <p className="mt-0.5 line-clamp-1 text-[0.78rem] text-muted-foreground">
          {product.tagline}
        </p>

        <p className="mt-2.5 flex items-center gap-1.5 text-[0.7rem] font-medium uppercase tracking-wide text-leaf-dark">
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
              className={`min-h-9 rounded-full border px-3 py-1.5 text-[0.72rem] font-semibold transition-colors ${
                i === packIdx
                  ? "border-leaf-dark bg-leaf-dark text-cream"
                  : "border-border bg-background text-muted-foreground hover:border-leaf/60 hover:text-leaf-dark"
              }`}
            >
              {p.sub}
            </button>
          ))}
        </div>

        <div className="mt-auto pt-3.5">
          <div className="flex items-end justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-display text-lg font-semibold leading-none text-forest">
                {formatINR(pack.price)}
              </span>
              <span className="mt-1 text-[0.66rem] font-medium text-muted-foreground">
                {pack.perUnit}
              </span>
            </div>
            <Button
              onClick={handleAdd}
              size="sm"
              aria-label={`Add ${product.name} ${pack.label} to basket`}
              className="h-9 gap-1.5 rounded-full bg-leaf-dark px-4 text-[0.8rem] font-semibold text-cream transition-all hover:bg-leaf-dark/90 hover:shadow-md"
            >
              {adding ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {adding ? "Added" : "Add"}
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className="aspect-square animate-pulse bg-muted" />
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
