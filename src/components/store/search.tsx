"use client";

import * as React from "react";
import { Search, X, ImageOff, Plus } from "lucide-react";
import { useProductStore } from "@/lib/product-store";
import { rankedCatalogueSearch, cataloguePriceEvidence } from "@/lib/catalogue-discovery";
import { useUI } from "@/lib/ui";
import { formatINR } from "@/lib/format";
import { asset } from "@/lib/asset";
import {useCart} from "@/lib/cart";
import {remainingPackQuantity} from "@/lib/purchase-quantity";
import {trackCommerce,trackDiscovery} from "@/lib/analytics-client";
import {toast} from "sonner";
import type {Product,Pack} from "@/lib/types";

export function SearchBox() {
  const [q, setQ] = React.useState("");
  const [open, setOpen] = React.useState(false);
  // Only successful search selections, retained in this mounted session.
  // Never transmit or persist free-text search history.
  const [recent,setRecent]=React.useState<string[]>([]);
  const cartItems=useCart(s=>s.items);
  const commercial=process.env.NEXT_PUBLIC_BACKEND==="1";
  const openProduct = useUI((s) => s.openProduct);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const products = useProductStore(s => s.items);
  const resultRef=React.useRef<HTMLUListElement>(null);
  const resultId=React.useId();
  React.useEffect(()=>{if(!open)return;const close=(e:PointerEvent)=>{if(!wrapRef.current?.contains(e.target as Node))setOpen(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[open]);

  const results = React.useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (needle.length < 2) return [];
    return rankedCatalogueSearch(products,needle).slice(0,8);
  }, [q, products]);

  const pick = (slug: string) => {
    const term=q.trim();if(term.length>=2)setRecent(old=>[term,...old.filter(t=>t.toLocaleLowerCase()!==term.toLocaleLowerCase())].slice(0,5));
    trackDiscovery("search_selection","header");
    openProduct(slug);
    setOpen(false);
    setQ("");
  };

  function addPack(product:Product,pack:Pack){
    const cart=useCart.getState();
    if(remainingPackQuantity(product.id,pack,cart.items,commercial)<1||!cart.add(product,pack,1)){toast.info("Available stock or basket limit reached");return;}
    trackDiscovery("search_pack_add","header");
    trackCommerce("add_to_cart",[{item_id:product.id+":"+pack.id,price:pack.price,quantity:1}]);
    toast.success(product.name+" · "+pack.label+" added to basket");
    setOpen(false);setQ("");cart.setCartOpen(true);
  }
  return (
    <div ref={wrapRef} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false);}} data-search-expanded={open?"true":"false"} className={"relative w-full min-w-0 lg:max-w-xl "+(open?"max-md:fixed max-md:inset-0 max-md:z-[49] max-md:flex max-md:h-dvh max-md:max-w-none max-md:flex-col max-md:gap-3 max-md:overflow-y-auto max-md:bg-background max-md:p-3 max-md:pt-[max(.75rem,env(safe-area-inset-top))]":"")}>
      {open&&<div className="flex items-center justify-between gap-2 md:hidden"><p className="font-display text-lg font-semibold text-forest">Search the store</p><button type="button" aria-label="Close product search" onClick={()=>{setOpen(false);wrapRef.current?.querySelector("input")?.blur();}} className="grid h-11 w-11 place-items-center rounded-lg border"><X className="h-5 w-5" aria-hidden="true"/></button></div>}
      <div className="relative shrink-0">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          value={q}
          placeholder="Search oils, ghee, honey…"
          aria-label="Search products"
          aria-controls={open&&q.trim().length>=2?resultId:undefined}
          maxLength={120}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && open && results[0]) {e.preventDefault();pick(results[0].slug);}
            if(e.key==="ArrowDown"&&results.length){e.preventDefault();setOpen(true);requestAnimationFrame(()=>resultRef.current?.querySelector("button")?.focus());}
          }}
          className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground/70 [&::-webkit-search-cancel-button]:hidden focus:border-gold/60 focus:outline-none focus:ring-2 focus:ring-ring/20"
        />
        {q && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQ("");
              wrapRef.current?.querySelector("input")?.focus();setOpen(false);
            }}
            className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {open&&!q.trim()&&recent.length>0&&<div className="absolute left-0 right-0 top-12 z-50 rounded-2xl border bg-popover p-3 shadow-xl max-md:static max-md:shadow-none" aria-label="Recent searches"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-muted-foreground">Recent searches</p><button type="button" className="min-h-11 px-2 text-xs font-semibold text-leaf-dark underline" onClick={()=>{setRecent([]);wrapRef.current?.querySelector("input")?.focus();}}>Clear recent searches</button></div><ul className="space-y-1">{recent.map(term=><li key={term}><button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary" onClick={()=>{setQ(term);setOpen(true);wrapRef.current?.querySelector("input")?.focus();}}><Search className="h-4 w-4 shrink-0" aria-hidden="true"/><span className="min-w-0 break-all">{term}</span></button></li>)}</ul></div>}
      {open && q.trim().length >= 2 && (
        <>
          <ul id={resultId} ref={resultRef} aria-label="Matching products" onKeyDown={e=>{if(e.key==="Escape"){wrapRef.current?.querySelector("input")?.focus();setOpen(false);}if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();const list=[...e.currentTarget.querySelectorAll("button")],i=list.indexOf(document.activeElement as HTMLButtonElement);list[(i+(e.key==="ArrowDown"?1:-1)+list.length)%list.length]?.focus();}}} className="absolute left-0 right-0 top-12 z-50 max-h-[min(55dvh,28rem)] overflow-y-auto rounded-2xl border border-border/80 bg-popover shadow-[0_24px_48px_-16px_rgba(43,26,12,0.4)] max-md:static max-md:max-h-none max-md:shrink-0 max-md:overflow-visible max-md:shadow-none">
            {!results.length && <li className="px-4 py-3 text-sm text-muted-foreground">No matching products. Try groundnut, peanut, ghee, a pack ingredient or an origin such as Anantapur. English and Telugu names are supported.</li>}
            {results.map((c) => {
              const evidence=cataloguePriceEvidence(c,commercial),pack=evidence.pack;
              const canAdd=evidence.available&&remainingPackQuantity(c.id,pack,cartItems,commercial)>0;
              return (
                <li key={c.slug} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    onClick={() => pick(c.slug)}
                    data-search-result="true"
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-secondary/60"
                  >
                    {c.image?<img src={asset(c.image)} alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-lg bg-sand object-contain" loading="lazy" decoding="async"/>:<span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-sand"><ImageOff className="h-5 w-5 text-muted-foreground" aria-hidden="true"/></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.82rem] font-semibold text-forest">
                        {highlightName(c.name,q)}
                      </span>
                      <span className="block truncate text-[0.66rem] text-muted-foreground">
                        {c.tagline || c.categoryLabel || c.category}
                      </span>
                    </span>
                    <span className="shrink-0 text-[0.72rem] font-bold text-leaf-dark">
                      {evidence.pack?(evidence.available?"from ":"listed at ")+formatINR(evidence.pack.price):"No priced packs"}<span className="mt-1 block text-right text-[10px] font-normal text-muted-foreground">{evidence.available?(commercial?"In stock":"Preview"):"Unavailable"}</span>
                    </span>
                  </button>
                  {pack&&evidence.available&&<div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2"><span className="text-xs text-muted-foreground">{pack.label} · {formatINR(pack.price)}</span><button type="button" disabled={!canAdd} aria-label={"Add search pack: "+pack.label+" of "+c.name} onClick={()=>addPack(c,pack)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-xs font-semibold text-leaf-dark disabled:opacity-50"><Plus className="h-4 w-4" aria-hidden="true"/>{canAdd?"Add pack":"Basket limit reached"}</button></div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function highlightName(name:string,q:string){
 const terms=q.trim().split(/\s+/).filter(Boolean).map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
 if(!terms.length)return name;
 const re=new RegExp("("+terms.join("|")+")","gi");
 return name.split(re).map((part,i)=>i%2?<mark key={i} className="rounded-sm bg-accent text-forest">{part}</mark>:part);
}
