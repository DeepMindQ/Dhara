"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MapPin, Plus, Check, Sparkles, Eye, ImageOff, ChevronRight, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { asset } from "@/lib/asset";
import {trackCommerce} from "@/lib/analytics-client";
import { useCart } from "@/lib/cart";
import { formatINR } from "@/lib/format";
import { useUI } from "@/lib/ui";
import type { Pack, Product } from "@/lib/types";
import {packPurchasable,packVolumeSavings} from "@/lib/catalogue-discovery";
import {remainingPackQuantity} from "@/lib/purchase-quantity";
import {QuantityControl} from "./quantity-control";
import {ProductActions} from "./product-actions";

function ProductCard({ product, preferredPackId,compact=false,whatsapp="" }: { product: Product;preferredPackId?:string;compact?:boolean;whatsapp?:string }) {
  const add = useCart((s) => s.add);
  const openProduct = useUI((s) => s.openProduct);
  const [packIdx, setPackIdx] = React.useState(()=>Math.max(0,product.packs.findIndex(p=>p.id===preferredPackId)));
  const cartItems=useCart(s=>s.items);
  const [quantity,setQuantity]=React.useState(1);
  const [photoIndex,setPhotoIndex]=React.useState(0);
  const photos=[...new Set([product.image,...(product.gallery??[])].filter(Boolean))];
  const photo=photos[photoIndex]??photos[0]??"";
  const [adding, setAdding] = React.useState(false);
  const [failedImage,setFailedImage]=React.useState<string|null>(null);
  const addLock=React.useRef(false),timer=React.useRef<ReturnType<typeof setTimeout>|null>(null);
  React.useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  const pack: Pack | undefined = product.packs[packIdx] ?? product.packs[0];
  const commercial=process.env.NEXT_PUBLIC_BACKEND==="1";
  const soldOut = !packPurchasable(pack,commercial);
  const maxQty=remainingPackQuantity(product.id,pack,cartItems,commercial),qty=maxQty>0?Math.min(quantity,maxQty):0;

  if (!pack) return null;
  const saving=packVolumeSavings(pack,product.packs,commercial);

  const handleAdd = () => {
    if (soldOut||addLock.current||qty<1||qty>remainingPackQuantity(product.id,pack,useCart.getState().items,commercial)) return;
    if (!add(product, pack, qty)) {toast.info("Basket quantity limit reached");return;}
    trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:qty}]);
    addLock.current=true;setAdding(true);
    toast.success(`${qty} × ${product.name} · ${pack.label} added to basket`, {
      description: formatINR(Math.round(pack.price*100)*qty/100),
    });
    timer.current=setTimeout(()=>{addLock.current=false;setAdding(false);},650);
  };

  return (
    <article className={"card-gold group relative flex h-full min-w-0 overflow-hidden rounded-xl border border-border bg-card "+(compact?"flex-row":"flex-col")}>
      <div className={"relative overflow-hidden bg-sand "+(compact?"w-[34%] min-w-[96px] shrink-0 self-stretch":"aspect-square")}>
        <button
          type="button"
          className="absolute inset-0 h-full w-full cursor-pointer"
          onClick={() => openProduct(product.slug,pack.id)}
          aria-label={`Quick view ${product.name}`}
        >
          {!photo||failedImage===photo?<span className="flex h-full w-full flex-col items-center justify-center gap-2 px-2 text-xs text-muted-foreground"><ImageOff className="h-6 w-6" aria-hidden="true"/>Image unavailable</span>:<img
            src={asset(photo)}
            alt={`${product.name} — ${product.material ?? "natural"} ${
              product.source ? `from ${product.source}` : ""
            }`}
            className="h-full w-full object-contain transition-transform duration-300 motion-safe:group-hover:scale-[1.025]"
            loading="lazy" decoding="async" onError={()=>setFailedImage(photo)}
          />}
        </button>
        {photos.length>1&&<button type="button" aria-label={"Next photograph of "+product.name} onClick={()=>setPhotoIndex(v=>(v+1)%photos.length)} className="absolute bottom-2 left-2 flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border bg-card px-2 text-xs font-semibold"><span>{photos.indexOf(photo)+1}/{photos.length}</span><ChevronRight className="h-4 w-4" aria-hidden="true"/></button>}
        <span className="pointer-events-none absolute bottom-2 right-2 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-forest shadow-sm"><Eye className="h-4 w-4" aria-hidden="true"/></span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        <div className="mb-2 flex flex-wrap gap-1.5 text-xs">{product.featured&&<Badge variant="outline" className="gap-1 text-gold-dark"><Sparkles className="h-3 w-3" aria-hidden="true"/>Featured</Badge>}<span className={"rounded-full border px-2 py-0.5 "+(soldOut?"text-destructive":"text-leaf-dark")}>{soldOut?"Out of stock":pack.stock===undefined?"Catalogue preview":"In stock"}</span></div>
        <h3 className="font-display text-[1.05rem] font-semibold leading-snug text-forest">
          <Link className="cursor-pointer text-left transition-colors hover:text-leaf-dark" href={"/products/"+encodeURIComponent(product.slug)}>{product.name}</Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
          {product.tagline}
        </p>

        {(product.source||product.material)&&<p className="mt-2.5 flex items-center gap-1.5 text-[0.7rem] font-semibold uppercase tracking-wide text-gold-dark">
          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="line-clamp-2">{[product.source,product.material].filter(Boolean).join(" · ")}</span>
        </p>}

        <div
          role="group"
          aria-label={`Pack sizes for ${product.name}`}
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {product.packs.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {setPackIdx(i);setQuantity(1);}}
              aria-pressed={i === packIdx}
              className={`min-h-11 rounded-full border px-3 py-1.5 text-[0.72rem] font-bold transition-all duration-300 ${
                i === packIdx
                  ? "border-leaf-dark/60 bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.18)]"
                  : "border-border bg-secondary text-forest/75 hover:border-leaf/50 hover:text-leaf-dark"
              }`}
            >
              {p.sub||p.label}
            </button>
          ))}
        </div>

        <div className="mt-3"><QuantityControl value={quantity} max={maxQty} onChange={setQuantity}/></div>
        <div className="mt-3"><ProductActions product={product} compact/></div>
        {/^[1-9]\d{7,14}$/.test(whatsapp)&&<a href={"https://wa.me/"+whatsapp+"?text="+encodeURIComponent("Hello Dhara Naturals, I would like to enquire about "+product.name+" — "+pack.label+".")} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-leaf-dark underline underline-offset-4"><MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true"/>Enquire about this pack</a>}
        <div className="mt-auto pt-3.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-display text-lg font-semibold leading-none text-forest">
                {formatINR(pack.price)}
              </span>
              <span className="mt-1 text-[0.66rem] font-semibold text-muted-foreground">
                {pack.perUnit}
              </span>
              {saving&&<span className="mt-1 text-xs font-semibold text-leaf-dark">Save {formatINR(saving.savings)} vs {saving.count} × {saving.label}</span>}
              {qty>1&&<span className="mt-1 text-xs font-medium text-forest">Total {formatINR(Math.round(pack.price*100)*qty/100)}</span>}
            </div>
            <Button
              onClick={handleAdd}
              disabled={soldOut||adding||maxQty<=0}
              size="sm"
              aria-label={`Add ${product.name} ${pack.label} to basket`}
              className="btn-sheen min-h-11 gap-1.5 rounded-full bg-primary px-4 text-[0.8rem] font-bold text-primary-foreground shadow-[0_8px_20px_-8px_rgba(46,91,60,0.55),inset_0_-2px_0_rgba(0,0,0,0.22)] transition-all hover:bg-leaf-dark hover:shadow-[0_12px_26px_-8px_rgba(46,91,60,0.7),inset_0_-2px_0_rgba(0,0,0,0.22)] active:translate-y-0 active:shadow-[inset_0_2px_5px_rgba(0,0,0,0.25)]"
            >
              {adding ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              {soldOut?"Unavailable":adding?"Added":maxQty<=0?"Limit reached":"Add"}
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
