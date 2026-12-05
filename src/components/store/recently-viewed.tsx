"use client";
import {useUI} from "@/lib/ui";
import {asset} from "@/lib/asset";
import {lowestPackPrice} from "@/lib/catalogue-discovery";
import {formatINR} from "@/lib/format";
import type {Product} from "@/lib/types";
import {History,ImageOff} from "lucide-react";
export function RecentlyViewed({products}:{products:Product[]}){
 const slugs=useUI(s=>s.recentSlugs),clear=useUI(s=>s.clearRecent),open=useUI(s=>s.openProduct);
 const items=slugs.flatMap(slug=>{const p=products.find(p=>p.slug===slug);return p&&p.packs.length?[p]:[];});
 if(!items.length)return null;
 return <section aria-label="Recently viewed products" className="border-t border-border bg-background py-6"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-display text-xl font-semibold text-forest"><History className="h-5 w-5 text-gold-dark" aria-hidden="true"/>Recently viewed</h2><button type="button" onClick={clear} className="min-h-11 text-sm font-medium text-leaf-dark underline underline-offset-4">Clear recently viewed</button></div><div className="mt-2 flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2">{items.map(p=><button key={p.id} type="button" aria-label={"Reopen "+p.name} onClick={()=>open(p.slug)} className="card-gold flex w-52 shrink-0 snap-start items-center gap-3 rounded-xl border bg-card p-3 text-left">{p.image?<img src={asset(p.image)} alt="" loading="lazy" width={52} height={52} className="h-13 w-13 shrink-0 rounded-md bg-sand object-contain"/>:<ImageOff className="h-8 w-8 shrink-0" aria-hidden="true"/>}<span className="min-w-0"><span className="block break-words text-sm font-semibold text-forest">{p.name}</span><span className="mt-1 block text-xs text-leaf-dark">From {formatINR(lowestPackPrice(p))}</span></span></button>)}</div></div></section>;
}
