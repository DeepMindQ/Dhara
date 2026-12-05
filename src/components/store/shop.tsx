"use client";
import * as React from "react";
import {ComparisonSummary} from "./product-actions";
import {ProductCard} from "./product-card";
import {CATEGORY_LABELS} from "@/lib/catalog";
import type {Product} from "@/lib/types";
import {browseProducts,DEFAULT_BROWSE,restoreBrowse,priceBounds,type BrowseFilters,type CatalogueSort} from "@/lib/catalogue-discovery";
import {asset} from "@/lib/asset";
import {formatINR} from "@/lib/format";
import {Search,X,Grid2X2,List,Layers,ChevronDown} from "lucide-react";
const storageKey="dhara-browse-preferences-v1";
export function Shop({products,whatsapp=""}:{products:Product[];whatsapp?:string}){
 const [f,setF]=React.useState<BrowseFilters>({...DEFAULT_BROWSE});
 const filterRef=React.useRef<BrowseFilters>({...DEFAULT_BROWSE});
 const [expanded,setExpanded]=React.useState(false),[limit,setLimit]=React.useState(24);
 const commercial=process.env.NEXT_PUBLIC_BACKEND==="1";
 React.useEffect(()=>{try{const restored=restoreBrowse(sessionStorage.getItem(storageKey));filterRef.current=restored;setF(restored);}catch{}},[]);
 // Save at the actual interaction boundary, before a customer can immediately
 // navigate to a product page; effects after rendering are not reliable here.
 const apply=(next:BrowseFilters)=>{filterRef.current=next;try{sessionStorage.setItem(storageKey,JSON.stringify(next));}catch{}setF(next);setLimit(24);};
 const patch=(v:Partial<BrowseFilters>)=>apply({...filterRef.current,...v});
 const groups=React.useMemo(()=>{const map=new Map<string,Product[]>();for(const p of products){const group=map.get(p.category)??[];group.push(p);map.set(p.category,group);}return [...map].map(([id,items])=>({id,label:items[0].categoryLabel??CATEGORY_LABELS[id]??id,image:(items.find(p=>p.featured&&p.image)??items.find(p=>p.image))?.image,count:items.length,order:items[0].categoryOrder??50})).sort((a,b)=>a.order-b.order||a.label.localeCompare(b.label));},[products]);
 const sources=React.useMemo(()=>[...new Set(products.map(p=>p.source).filter((s):s is string=>Boolean(s)))].sort((a,b)=>a.localeCompare(b)),[products]);
 const packLabels=React.useMemo(()=>[...new Set(products.flatMap(p=>p.packs.map(pk=>pk.sub||pk.label)))].filter(Boolean).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})),[products]);
 const prices=products.flatMap(p=>p.packs.map(pk=>pk.price)).filter(Number.isFinite);
 const range=priceBounds(f.min,f.max),active=groups.some(g=>g.id===f.category)?f.category:"all",source=sources.includes(f.source)?f.source:"";
 const packLabel=packLabels.includes(f.packLabel??"")?f.packLabel:"";
 const effective={...f,category:active,source,packLabel};
 const visible=browseProducts(products,effective,commercial);
 const hasFilters=Boolean(active!=="all"||f.query||f.availableOnly||f.sort!=="recommended"||source||packLabel||f.min||f.max);
 const chips:{name:string;clear:Partial<BrowseFilters>}[]=[...(active!=="all"?[{name:groups.find(g=>g.id===active)?.label??active,clear:{category:"all"}}]:[]),...(f.query?[{name:"Search: "+f.query,clear:{query:""}}]:[]),...(f.availableOnly?[{name:"In stock only",clear:{availableOnly:false}}]:[]),...(source?[{name:source,clear:{source:""}}]:[]),...(packLabel?[{name:"Pack: "+packLabel,clear:{packLabel:""}}]:[]),...(f.min||f.max?[{name:"Price: "+(f.min?formatINR(Number(f.min)):"Any")+" – "+(f.max?formatINR(Number(f.max)):"Any"),clear:{min:"",max:""}}]:[])];
 const tileClass=(selected:boolean)=>"flex w-[128px] shrink-0 snap-start sm:w-auto min-w-0 flex-col items-start overflow-hidden rounded-xl border bg-card text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring "+(selected?"border-primary ring-1 ring-primary":"border-border hover:border-gold");
 return <section id="shop" className="scroll-mt-44 border-t border-border bg-background py-10 sm:py-14">
  <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
   <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-gold-dark">Explore our collections</p><h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-forest sm:text-4xl">Our kitchen <em className="font-medium text-leaf-dark">shelf</em></h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Compare products, origins, pack sizes and current prices.</p></div><span className="text-sm text-muted-foreground">{products.length} listed products</span></div>
   <div role="group" aria-label="Filter products by category" className="flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain pb-2 sm:grid sm:grid-cols-3 lg:grid-cols-5">
    <button type="button" data-catalogue-category="all" aria-pressed={active==="all"} onClick={()=>patch({category:"all"})} className={tileClass(active==="all")}><span className="flex aspect-[2/1] w-full items-center justify-center bg-sand text-leaf-dark"><Layers className="h-8 w-8" aria-hidden="true"/></span><span className="w-full p-3 text-sm font-semibold">Shop all products <span className="block text-xs font-normal text-muted-foreground">{products.length} products</span></span></button>
    {groups.map(g=><button key={g.id} type="button" data-catalogue-category={g.id} aria-pressed={active===g.id} onClick={()=>patch({category:g.id})} className={tileClass(active===g.id)}>{g.image?<img src={asset(g.image)} alt="" loading="lazy" decoding="async" className="aspect-[2/1] w-full bg-sand object-contain"/>:<span className="flex aspect-[2/1] w-full items-center justify-center bg-sand"><Layers className="h-6 w-6" aria-hidden="true"/></span>}<span className="w-full p-3 text-sm font-semibold">{g.label}<span className="block text-xs font-normal text-muted-foreground">{g.count} products</span></span></button>)}
   </div>
   <div className="mt-4 rounded-xl border border-border bg-card p-3 sm:mt-6 sm:p-4">
    <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
     <label className="relative block min-w-0"><span className="sr-only">Search the catalogue</span><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" aria-hidden="true"/><input type="search" value={f.query} onChange={e=>patch({query:e.target.value})} placeholder="Find a product, ingredient or source…" className="h-11 w-full rounded-lg border bg-background pl-9 pr-3 text-sm"/></label>
     <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={f.availableOnly} onChange={e=>patch({availableOnly:e.target.checked})} className="size-4 accent-primary"/> In stock only</label>
     <label className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>Sort by</span><select value={f.sort} onChange={e=>patch({sort:e.target.value as CatalogueSort})} className="h-11 min-w-0 rounded-lg border bg-background px-2"><option value="recommended">Recommended</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="name">Name A–Z</option></select></label>
    </div>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"><button type="button" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold text-forest">Price, pack & source filters <ChevronDown className={"h-4 w-4 "+(expanded?"rotate-180":"")} aria-hidden="true"/></button><div role="group" aria-label="Catalogue layout" className="flex rounded-lg border"><button type="button" aria-label="Grid view" aria-pressed={f.view==="grid"} onClick={()=>patch({view:"grid"})} className={"min-h-11 px-3 "+(f.view==="grid"?"bg-accent":"")}><Grid2X2 className="h-4 w-4" aria-hidden="true"/></button><button type="button" aria-label="Compact view" aria-pressed={f.view==="compact"} onClick={()=>patch({view:"compact"})} className={"min-h-11 px-3 "+(f.view==="compact"?"bg-accent":"")}><List className="h-4 w-4" aria-hidden="true"/></button></div></div>
    {(expanded||f.min||f.max||source||packLabel)&&<div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4"><label className="grid gap-1 text-xs font-semibold">Minimum pack price (₹)<input type="number" min="0" step="0.01" value={f.min} onChange={e=>patch({min:e.target.value})} placeholder={prices.length?String(Math.min(...prices)):"Any"} className="h-11 w-full rounded-lg border bg-background px-3 text-sm font-normal"/></label><label className="grid gap-1 text-xs font-semibold">Maximum pack price (₹)<input type="number" min="0" step="0.01" value={f.max} onChange={e=>patch({max:e.target.value})} placeholder={prices.length?String(Math.max(...prices)):"Any"} className="h-11 w-full rounded-lg border bg-background px-3 text-sm font-normal"/></label><label className="grid gap-1 text-xs font-semibold">Source region<select aria-label="Source region" value={source} onChange={e=>patch({source:e.target.value})} className="h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-sm font-normal"><option value="">All sources</option>{sources.map(s=><option key={s}>{s}</option>)}</select></label><label className="grid gap-1 text-xs font-semibold">Pack size<select aria-label="Pack size" value={packLabel??""} onChange={e=>patch({packLabel:e.target.value})} className="h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-sm font-normal"><option value="">All pack sizes</option>{packLabels.map(s=><option key={s}>{s}</option>)}</select></label></div>}
    {!range.valid&&<p role="alert" className="mt-2 text-sm text-destructive">Enter a valid price range; maximum must be at least the minimum.</p>}
   </div>
   <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground"><p role="status">{visible.length} of {products.length} products</p>{hasFilters&&<button type="button" onClick={()=>apply({...DEFAULT_BROWSE,view:filterRef.current.view})} className="inline-flex min-h-9 items-center gap-1 font-semibold text-leaf-dark"><X className="h-4 w-4" aria-hidden="true"/>Clear filters</button>}</div>
   {chips.length>0&&<div aria-label="Applied filters" className="mt-2 flex flex-wrap gap-2">{chips.map(c=><button key={c.name} type="button" onClick={()=>patch(c.clear)} aria-label={"Remove filter "+c.name} className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-accent px-3 py-2 text-xs font-medium text-forest"><span className="truncate">{c.name}</span><X className="h-3 w-3 shrink-0" aria-hidden="true"/></button>)}</div>}
   {!visible.length&&<div className="mt-5 rounded-xl border border-dashed p-8 text-center"><p className="font-semibold text-forest">{products.length?"No products match these filters":"Our catalogue is currently unavailable"}</p><p className="mt-2 text-sm text-muted-foreground">{products.length?"Try another search or clear your filters.":"Please check again later."}</p></div>}
   <ComparisonSummary/>
   <div className={"mt-5 grid gap-3 sm:gap-5 "+(f.view==="compact"?"grid-cols-1 xl:grid-cols-2":"grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4")} data-catalogue-view={f.view}>
    {visible.slice(0,limit).map(({product,packs})=>{const preferred=f.availableOnly||f.min||f.max||packLabel?packs[0].id:undefined;return <ProductCard key={product.id+":"+(preferred??"all")} product={product} whatsapp={whatsapp} preferredPackId={preferred} compact={f.view==="compact"}/>;})}
   </div>
   {visible.length>limit&&<div className="mt-6 text-center"><button type="button" onClick={()=>setLimit(v=>v+24)} className="rounded-full border border-primary bg-card px-6 py-3 text-sm font-semibold text-leaf-dark">Show more products ({visible.length-limit} remaining)</button></div>}
  </div>
 </section>;
}
