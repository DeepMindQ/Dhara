"use client";

import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import {Button} from "@/components/ui/button";
import {asset} from "@/lib/asset";
import {mediaUrl} from "@/lib/website-cms";
import {formatINR} from "@/lib/format";
import {lowestPackPrice} from "@/lib/catalogue-discovery";
import {ArrowRight,MessageCircle,Truck} from "lucide-react";
import Link from "next/link";
import type {Product} from "@/lib/types";
import {OfficialLogo} from "./logo";

function heroSelection(products:Product[]){
 const ranked=products.filter(p=>p.image&&p.packs.length).slice().sort((a,b)=>Number(b.featured)-Number(a.featured)||a.sortOrder-b.sortOrder);
 const distinct=Array.from(new Map(ranked.slice().reverse().map(p=>[p.category,p])).values()).reverse();
 return [...distinct,...ranked.filter(p=>!distinct.some(d=>d.id===p.id))].slice(0,3);
}
export function Hero({info=PREVIEW_STORE,title="",description="",image,showStory=true,products=[]}:{info?:PublicStore;title?:string;description?:string;image?:{mediaId:string;alt:string};showStory?:boolean;products?:Product[]}){
 const selection=heroSelection(products);
 const categories=new Set(products.map(p=>p.category)).size,packCount=products.reduce((n,p)=>n+p.packs.length,0);
 return <section id="top" className="border-b border-border bg-background scroll-mt-48" data-storefront-hero="editorial">
  <div className="mx-auto grid max-w-7xl items-center gap-7 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[.88fr_1.12fr] lg:gap-12 lg:px-8 lg:py-14">
   <div className="min-w-0 space-y-5">
    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-gold-dark"><span className="font-telugu text-sm text-leaf-dark" lang="te">గానుగ నూనె</span><span aria-hidden="true">·</span><span className="uppercase tracking-[.14em]">Rooted In Purity</span></div>
    <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight text-forest sm:text-5xl lg:text-[3.8rem]">{title||<>A legacy of <em className="font-medium text-leaf-dark">purity.</em></>}</h1>
    <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{description||"Explore Dhara Naturals’ wood-pressed oils, ghee, honey and farm staples. Discover product origins, compare pack sizes and choose what suits your kitchen."}</p>
    <div className="flex flex-wrap items-center gap-3"><Button asChild size="lg" className="min-h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground"><a href="#shop">Shop the harvest <ArrowRight className="h-4 w-4" aria-hidden="true"/></a></Button>{showStory&&<Button asChild variant="outline" size="lg" className="min-h-12 rounded-full bg-card px-6"><a href="#story">Our story</a></Button>}</div>
    <div className="flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-2"><Truck className="h-4 w-4 shrink-0 text-leaf-dark" aria-hidden="true"/>{info.deliveryNote}</span>{info.whatsapp&&<a href={whatsappLink(info.whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium text-leaf-dark underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden="true"/>Ask us on WhatsApp</a>}</div>
    {products.length>0&&<dl aria-label="Current catalogue" className="grid grid-cols-3 gap-2 border-t border-border pt-5 sm:gap-5">{[[products.length,"Products"],[categories,"Collections"],[packCount,"Pack options"]].map(([count,label])=><div key={label}><dd className="font-display text-2xl font-semibold tabular-nums text-forest sm:text-3xl">{count}</dd><dt className="mt-1 text-xs text-muted-foreground sm:text-sm">{label}</dt></div>)}</dl>}
   </div>
   <div className="min-w-0 rounded-[1.4rem] border border-border bg-card p-3 sm:p-5">
    {image?.mediaId?<img src={mediaUrl(image.mediaId)} alt={image.alt} className="aspect-[5/4] w-full rounded-xl bg-sand object-contain" loading="eager" fetchPriority="high" decoding="async"/>:selection.length?<div className={"grid gap-2 sm:gap-3 "+(selection.length>1?"grid-cols-[1.25fr_1fr]":"grid-cols-1")} aria-label="Discover products from our catalogue">
      {selection.map((p,i)=><Link key={p.id} href={"/products/"+encodeURIComponent(p.slug)} className={"group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-background hover:border-gold "+(i===0&&selection.length===3?"row-span-2":"")}>
       <div className={"overflow-hidden bg-sand "+(i===0&&selection.length===3?"flex flex-1 items-center":"")}><img src={asset(p.image)} alt={p.name} loading={i===0?"eager":"lazy"} fetchPriority={i===0?"high":"auto"} decoding="async" className={"w-full object-contain transition-transform motion-safe:group-hover:scale-[1.025] "+(i===0&&selection.length===3?"aspect-[4/5]":"aspect-[5/3]")}/></div>
       <div className="flex flex-col gap-1 p-2.5 sm:p-3"><span className="font-display text-sm font-semibold leading-tight text-forest sm:text-base">{p.name}</span><span className="text-xs font-medium text-muted-foreground">From {formatINR(lowestPackPrice(p))}</span><span className="inline-flex items-center gap-1 text-xs font-semibold text-leaf-dark">View packs <ArrowRight className="h-3 w-3" aria-hidden="true"/></span></div>
      </Link>)}
     </div>:<div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl bg-background p-6 text-center"><OfficialLogo className="w-56"/><p className="text-sm text-muted-foreground">Explore our catalogue when products are available.</p></div>}
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground"><span>{image?.mediaId?"Dhara Naturals":"Explore our range"}</span><a href="#shop" className="inline-flex items-center gap-1 font-medium text-leaf-dark underline underline-offset-4">View all products <ArrowRight className="h-3 w-3" aria-hidden="true"/></a></div>
   </div>
  </div>
 </section>;
}
