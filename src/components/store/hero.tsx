"use client";

import {PREVIEW_STORE,whatsappLink,type PublicStore} from "@/lib/public-store";
import {Button} from "@/components/ui/button";
import {asset} from "@/lib/asset";
import {mediaUrl} from "@/lib/website-cms";
import {formatINR} from "@/lib/format";
import {cataloguePriceEvidence} from "@/lib/catalogue-discovery";
import {ArrowRight,MessageCircle,Truck,Package,Droplets,MapPin} from "lucide-react";
import Link from "next/link";
import type {Product} from "@/lib/types";

const hex="polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%)";
const commercial=process.env.NEXT_PUBLIC_BACKEND==="1";
function heroSelection(products:Product[]){
 const eligible=products.filter(p=>p.packs.length&&p.packs.some(pk=>Number.isFinite(pk.price)&&pk.price>0));
 const available=eligible.filter(p=>cataloguePriceEvidence(p,commercial).available);
 const ranked=(available.length?available:eligible).slice().sort((a,b)=>Number(b.featured)-Number(a.featured)||a.sortOrder-b.sortOrder);
 const first=ranked.find(p=>p.slug==="groundnut-oil")??ranked[0];
 const second=ranked.find(p=>p.slug==="cow-ghee"&&p.id!==first?.id)??ranked.find(p=>p.id!==first?.id&&p.category!==first?.category)??ranked.find(p=>p.id!==first?.id);
 return [first,second].filter((p):p is Product=>Boolean(p));
}
function HeroProduct({product,index}:{product:Product;index:number}){
 const evidence=cataloguePriceEvidence(product,commercial);
 return <Link href={"/products/"+encodeURIComponent(product.slug)} className={"flex min-w-0 items-center gap-2 rounded-2xl border border-gold/40 bg-card px-3 py-2.5 text-left shadow-[0_18px_38px_-18px_rgba(59,44,24,.55)] transition-colors hover:border-gold focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:py-3 "+(index===0?"xl:absolute xl:-left-12 xl:top-[18%] xl:max-w-[50%]":index===1?"xl:absolute xl:-right-12 xl:bottom-[12%] xl:max-w-[50%]":"")}>
  {product.image?<img src={asset(product.image)} alt="" width={44} height={44} loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-md bg-sand object-contain"/>:<Package className="h-6 w-6 shrink-0 text-leaf-dark" aria-hidden="true"/>}
  <span className="min-w-0"><span className="block break-words font-display text-sm font-semibold leading-tight text-forest">{product.name}</span>{evidence.pack&&<span className="mt-1 block text-xs font-bold text-leaf-dark" data-hero-pack={evidence.pack.id}>{evidence.available?"From ":"Listed at "}{formatINR(evidence.pack.price)}<span className="block font-normal text-muted-foreground">{evidence.pack.sub||evidence.pack.label} · {evidence.available?(commercial?"In stock":"Catalogue preview"):"Currently unavailable"}</span></span>}{product.source&&<span className="mt-1 line-clamp-2 text-[11px] leading-tight text-muted-foreground">{product.source}</span>}</span>
 </Link>;
}
/** Lightweight decorative linework, not a replacement for the supplied artwork. */
function BotanicalFlourish(){
 return <svg aria-hidden="true" focusable="false" viewBox="0 0 480 480" className="pointer-events-none absolute inset-0 h-full w-full text-gold-dark opacity-40" fill="none" stroke="currentColor" strokeWidth="1.3">
  <g transform="translate(22 65) rotate(-12 50 150)">
   <path d="M95 330C24 269 14 168 53 80M47 214C8 209 2 173 9 154C37 161 52 181 47 214ZM39 174C67 151 89 157 100 169C81 190 59 194 39 174ZM48 128C22 110 29 76 44 58C63 82 68 109 48 128ZM68 276C101 245 126 254 134 269C110 290 88 291 68 276Z"/>
  </g>
  <g transform="translate(480 480) rotate(180) translate(22 65) rotate(-12 50 150)">
   <path d="M95 330C24 269 14 168 53 80M47 214C8 209 2 173 9 154C37 161 52 181 47 214ZM39 174C67 151 89 157 100 169C81 190 59 194 39 174ZM48 128C22 110 29 76 44 58C63 82 68 109 48 128ZM68 276C101 245 126 254 134 269C110 290 88 291 68 276Z"/>
  </g>
 </svg>;
}
export function Hero({info=PREVIEW_STORE,title="",description="",image,showStory=true,products=[]}:{info?:PublicStore;title?:string;description?:string;image?:{mediaId:string;alt:string};showStory?:boolean;products?:Product[]}){
 const selection=heroSelection(products),oils=products.filter(p=>p.category==="oils").length,origins=new Set(products.map(p=>p.source?.trim()).filter(Boolean)).size;
 const figures=[{count:products.length,label:"Products",Icon:Package},{count:oils,label:"Oils",Icon:Droplets},{count:origins,label:"Recorded origins",Icon:MapPin}];
 return <section id="top" className="relative overflow-hidden border-b border-border bg-background scroll-mt-48" data-storefront-hero="editorial">
  <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-56 h-[34rem] w-[34rem] rounded-full bg-leaf/12 blur-[130px]"/>
  <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-32 h-[32rem] w-[32rem] rounded-full bg-gold/10 blur-[140px]"/>
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-leaf/5 via-transparent to-gold/10"/>
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-leaf-dark/40 to-transparent"/>
  <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-8 sm:px-6 sm:pb-12 sm:pt-12 lg:px-8 lg:pt-14">
   <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-12">
    <div className="flex min-w-0 flex-col items-start">
     <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-leaf/40 bg-accent px-4 py-1.5 text-xs font-semibold"><span className="font-telugu text-leaf-dark" lang="te">గానుగ నూనె</span><span aria-hidden="true" className="h-3 w-px bg-leaf/40"/><span className="uppercase tracking-[.20em] text-gold-dark">Not just oil</span></div>
     <h1 className="mt-5 font-display text-[clamp(2.1rem,8.2vw,3.25rem)] font-semibold leading-[1.03] tracking-tight text-forest sm:text-5xl lg:text-[4.1rem]">{title||<>A legacy<br/>of <em className="font-medium italic text-leaf-dark">purity.</em></>}</h1>
     <p className="mt-4 font-cinzel text-xs font-semibold uppercase leading-relaxed tracking-[.18em] text-gold-dark sm:text-sm">Rooted in purity · Inspired by tradition</p>
     <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{description||"Explore Dhara Naturals’ wood-pressed oils, ghee, honey and farm staples. Discover product origins, compare pack sizes and choose what suits your kitchen."}</p>
     <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-6"><Button asChild size="lg" className="btn-sheen min-h-12 rounded-full bg-primary px-6 font-bold text-primary-foreground"><a href="#shop">Shop the harvest <ArrowRight className="h-4 w-4" aria-hidden="true"/></a></Button>{showStory&&<Button asChild variant="outline" size="lg" className="min-h-12 rounded-full bg-secondary px-6"><a href="#story">Our story</a></Button>}</div>
     <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground"><span className="inline-flex items-center gap-2"><Truck className="h-4 w-4 shrink-0 text-leaf-dark" aria-hidden="true"/>{info.deliveryNote}</span>{info.whatsapp&&<a href={whatsappLink(info.whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium text-leaf-dark underline underline-offset-4"><MessageCircle className="h-4 w-4" aria-hidden="true"/>Ask us on WhatsApp</a>}</div>
     {products.length>0&&<dl aria-label="Current catalogue" className="mt-6 grid w-full grid-cols-3 gap-2 sm:gap-3">{figures.map(({count,label,Icon})=><div key={label} className="min-w-0 rounded-xl border border-border bg-card p-2.5 shadow-[0_8px_22px_-14px_rgba(59,44,24,.25)] sm:p-4"><Icon className="mb-2 h-5 w-5 text-leaf-dark" aria-hidden="true"/><dd className="font-display text-2xl font-semibold tabular-nums text-forest sm:text-3xl">{count}</dd><dt className="mt-1 break-words text-xs font-medium text-muted-foreground">{label}</dt></div>)}</dl>}
    </div>
    <div className="relative mx-auto w-full min-w-0 max-w-[30rem]">
     {image?.mediaId?<img src={mediaUrl(image.mediaId)} alt={image.alt} className="aspect-[5/4] w-full rounded-xl border border-border bg-sand object-contain" loading="eager" fetchPriority="high" decoding="async"/>:<div data-hero-artwork="original-demo" className="relative mx-auto max-w-[27rem] px-2 sm:px-4 lg:px-0">
      <BotanicalFlourish/>
      <div aria-hidden="true" className="glow-amber pointer-events-none absolute inset-[-8%]"/>
      <div className="relative aspect-square dhara-hero-float" style={{clipPath:hex,background:"linear-gradient(155deg,#fff0bc 0%,#b18a48 24%,#f7df9e 43%,#8f6830 72%,#e8d9ae 100%)"}}><div className="absolute inset-[6px] grid place-items-center overflow-hidden" style={{clipPath:hex,background:"radial-gradient(130% 130% at 32% 18%,#43301a 0%,#33220f 45%,#221408 100%)"}}><img src={asset("/brand/emblem-hex.webp")} alt="Traditional wooden oil press and a golden oil drop above a wooden bowl" loading="eager" fetchPriority="high" decoding="async" width={512} height={512} className="block h-full w-full object-contain p-3 sm:p-4"/></div></div>
      {["left-1 top-1 border-l-2 border-t-2","right-1 top-1 border-r-2 border-t-2","left-1 bottom-1 border-l-2 border-b-2","right-1 bottom-1 border-r-2 border-b-2"].map(cls=><span key={cls} className={"pointer-events-none absolute h-5 w-5 border-gold/70 "+cls} aria-hidden="true"/>)}
     </div>}
     {selection.length>0&&<div className={image?.mediaId?"mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2":"relative mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 xl:static xl:mt-0"} aria-label="Discover products from our catalogue">{selection.map((p,i)=><HeroProduct key={p.id} product={p} index={image?.mediaId?2:i}/>)}</div>}
    </div>
   </div>
   <div aria-hidden="true" className="mt-8 flex items-center gap-3 sm:mt-12"><span className="rule-diamond flex-1"/><span className="text-center font-cinzel text-[10px] font-semibold uppercase tracking-[.22em] text-gold-dark">Wood pressed oils</span><span className="rule-diamond flex-1"/></div>
  </div>
 </section>;
}
