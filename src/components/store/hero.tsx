"use client";

import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import {Button} from "@/components/ui/button";
import {asset} from "@/lib/asset";
import {mediaUrl} from "@/lib/website-cms";
import {formatINR} from "@/lib/format";
import {lowestPackPrice} from "@/lib/catalogue-discovery";
import {ArrowRight,MessageCircle,Truck,Package,Droplets,MapPin} from "lucide-react";
import Link from "next/link";
import type {Product} from "@/lib/types";

const hex="polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%)";
function heroSelection(products:Product[]){
 const eligible=products.filter(p=>p.packs.length&&p.packs.some(pk=>Number.isFinite(pk.price)&&pk.price>0));
 const ranked=eligible.slice().sort((a,b)=>Number(b.featured)-Number(a.featured)||a.sortOrder-b.sortOrder);
 const first=ranked.find(p=>p.slug==="groundnut-oil")??ranked[0];
 const second=ranked.find(p=>p.slug==="cow-ghee"&&p.id!==first?.id)??ranked.find(p=>p.id!==first?.id&&p.category!==first?.category)??ranked.find(p=>p.id!==first?.id);
 return [first,second].filter((p):p is Product=>Boolean(p));
}
function HeroProduct({product,index}:{product:Product;index:number}){
 return <Link href={"/products/"+encodeURIComponent(product.slug)} className={"flex min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-[0_16px_36px_-18px_rgba(59,44,24,.45)] transition-colors hover:border-gold sm:px-4 sm:py-3 "+(index===0?"lg:absolute lg:-left-5 lg:top-[22%] lg:max-w-[52%]":index===1?"lg:absolute lg:-right-4 lg:bottom-[16%] lg:max-w-[52%]":"")}>
  {product.image?<img src={asset(product.image)} alt="" width={44} height={44} loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-md bg-sand object-contain"/>:<Package className="h-6 w-6 shrink-0 text-leaf-dark" aria-hidden="true"/>}
  <span className="min-w-0"><span className="block break-words font-display text-sm font-semibold leading-tight text-forest">{product.name}</span><span className="mt-1 block text-xs font-medium text-leaf-dark">From {formatINR(lowestPackPrice(product))}</span>{product.source&&<span className="mt-1 line-clamp-2 text-[11px] leading-tight text-muted-foreground">{product.source}</span>}</span>
 </Link>;
}
export function Hero({info=PREVIEW_STORE,title="",description="",image,showStory=true,products=[]}:{info?:PublicStore;title?:string;description?:string;image?:{mediaId:string;alt:string};showStory?:boolean;products?:Product[]}){
 const selection=heroSelection(products),oils=products.filter(p=>p.category==="oils").length,origins=new Set(products.map(p=>p.source?.trim()).filter(Boolean)).size;
 const figures=[{count:products.length,label:"Products",Icon:Package},{count:oils,label:"Oils",Icon:Droplets},{count:origins,label:"Recorded origins",Icon:MapPin}];
 return <section id="top" className="relative overflow-hidden border-b border-border bg-background scroll-mt-48" data-storefront-hero="editorial">
  <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-56 h-[34rem] w-[34rem] rounded-full bg-leaf/12 blur-[130px]"/>
  <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-gold/10 blur-[140px]"/>
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-leaf-dark/40 to-transparent"/>
  <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-8 sm:px-6 sm:pb-12 sm:pt-12 lg:px-8 lg:pt-14">
   <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-12">
    <div className="flex min-w-0 flex-col items-start">
     <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-leaf/40 bg-accent px-4 py-1.5 text-xs font-semibold"><span className="font-telugu text-leaf-dark" lang="te">గానుగ నూనె</span><span aria-hidden="true" className="h-3 w-px bg-leaf/40"/><span className="uppercase tracking-[.20em] text-gold-dark">Not just oil</span></div>
     <h1 className="mt-5 font-display text-[2.6rem] font-semibold leading-[1.04] tracking-tight text-forest sm:text-5xl lg:text-[4.1rem]">{title||<>A legacy<br/>of <em className="font-medium italic text-leaf-dark">purity.</em></>}</h1>
     <p className="mt-4 font-cinzel text-xs font-semibold uppercase leading-relaxed tracking-[.18em] text-gold-dark sm:text-sm">Rooted in purity · Inspired by tradition</p>
     <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{description||"Explore Dhara Naturals’ wood-pressed oils, ghee, honey and farm staples. Discover product origins, compare pack sizes and choose what suits your kitchen."}</p>
     <div className="mt-6 flex flex-wrap items-center gap-3"><Button asChild size="lg" className="btn-sheen min-h-12 rounded-full bg-primary px-6 font-bold text-primary-foreground"><a href="#shop">Shop the harvest <ArrowRight className="h-4 w-4" aria-hidden="true"/></a></Button>{showStory&&<Button asChild variant="outline" size="lg" className="min-h-12 rounded-full bg-secondary px-6"><a href="#story">Our story</a></Button>}</div>
     <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-2"><Truck className="h-4 w-4 shrink-0 text-leaf-dark" aria-hidden="true"/>{info.deliveryNote}</span>{info.whatsapp&&<a href={whatsappLink(info.whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium text-leaf-dark underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden="true"/>Ask us on WhatsApp</a>}</div>
     {products.length>0&&<dl aria-label="Current catalogue" className="mt-6 grid w-full grid-cols-3 gap-2 sm:gap-3">{figures.map(({count,label,Icon})=><div key={label} className="min-w-0 rounded-xl border border-border bg-card p-2.5 shadow-[0_8px_22px_-14px_rgba(59,44,24,.25)] sm:p-4"><Icon className="mb-2 h-5 w-5 text-leaf-dark" aria-hidden="true"/><dd className="font-display text-2xl font-semibold tabular-nums text-forest sm:text-3xl">{count}</dd><dt className="mt-1 break-words text-xs font-medium text-muted-foreground">{label}</dt></div>)}</dl>}
    </div>
    <div className="relative mx-auto w-full min-w-0 max-w-[30rem]">
     {image?.mediaId?<img src={mediaUrl(image.mediaId)} alt={image.alt} className="aspect-[5/4] w-full rounded-xl border border-border bg-sand object-contain" loading="eager" fetchPriority="high" decoding="async"/>:<div data-hero-artwork="original-demo" className="relative mx-auto max-w-[27rem] px-2 sm:px-4 lg:px-0">
      <div aria-hidden="true" className="glow-amber pointer-events-none absolute inset-[-8%]"/>
      <div className="relative aspect-square" style={{clipPath:hex,background:"linear-gradient(160deg,#e8d9ae,#a87c3e 55%,#e8d9ae)"}}><div className="absolute inset-[6px] grid place-items-center overflow-hidden" style={{clipPath:hex,background:"radial-gradient(130% 130% at 32% 18%,#43301a 0%,#33220f 45%,#221408 100%)"}}><img src={asset("/brand/emblem-hex.webp")} alt="Traditional wooden oil press and a golden oil drop above a wooden bowl" loading="eager" fetchPriority="high" decoding="async" width={512} height={512} className="block h-full w-full object-contain p-3 sm:p-4"/></div></div>
      {["left-1 top-1 border-l-2 border-t-2","right-1 top-1 border-r-2 border-t-2","left-1 bottom-1 border-l-2 border-b-2","right-1 bottom-1 border-r-2 border-b-2"].map(cls=><span key={cls} className={"pointer-events-none absolute h-5 w-5 border-gold/70 "+cls} aria-hidden="true"/>)}
     </div>}
     {selection.length>0&&<div className={image?.mediaId?"mt-3 grid grid-cols-2 gap-2":"relative mt-3 grid grid-cols-2 gap-2 lg:static lg:mt-0"} aria-label="Discover products from our catalogue">{selection.map((p,i)=><HeroProduct key={p.id} product={p} index={image?.mediaId?2:i}/>)}</div>}
    </div>
   </div>
   <div aria-hidden="true" className="mt-8 flex items-center gap-3 sm:mt-12"><span className="rule-diamond flex-1"/><span className="text-center font-cinzel text-[10px] font-semibold uppercase tracking-[.22em] text-gold-dark">Wood pressed oils</span><span className="rule-diamond flex-1"/></div>
  </div>
 </section>;
}
