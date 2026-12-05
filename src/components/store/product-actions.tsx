"use client";
import * as React from "react";
import Link from "next/link";
import {Heart,Scale,ImageOff,X} from "lucide-react";
import {toast} from "sonner";
import {useAuth,BACKEND_ON} from "@/lib/auth";
import {useUI} from "@/lib/ui";
import {asset} from "@/lib/asset";
import {formatINR} from "@/lib/format";
import {cataloguePriceEvidence,packPurchasable} from "@/lib/catalogue-discovery";
import type {Product} from "@/lib/types";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";

type Actions={saved:Set<string>;loading:boolean;failed:boolean;busy:boolean;toggleWish:(p:Product)=>void;selected:string[];toggleCompare:(id:string)=>void;openCompare:()=>void;count:number};
const Context=React.createContext<Actions|null>(null);
export function ProductActionsProvider({products,children}:{products:Product[];children:React.ReactNode}){
 const email=useAuth(s=>s.user?.email),setAuthOpen=useUI(s=>s.setAuthOpen);
 const [wishlist,setWishlist]=React.useState<{email:string;ids:Set<string>}|null>(null);
 const [failedEmail,setFailedEmail]=React.useState(""),[busy,setBusy]=React.useState(false);
 const locked=React.useRef(false);
 const selected=useUI(s=>s.comparisonIds),setSelected=useUI(s=>s.setComparisonIds);
 const [open,setOpen]=React.useState(false);
 const [refresh,setRefresh]=React.useState(0);
 const current=selected.flatMap(id=>{const p=products.find(p=>p.id===id);return p?[p]:[];});
 React.useEffect(()=>{
  if(!BACKEND_ON||!email)return;
  const controller=new AbortController();
  fetch("/api/account/wishlist",{cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error("Wishlist unavailable");
   const d=await r.json() as {items:{product:{id:string}}[]};
   if(!controller.signal.aborted){setWishlist({email,ids:new Set(d.items.map(i=>i.product.id))});setFailedEmail("");}
  }).catch(()=>{if(!controller.signal.aborted)setFailedEmail(email);});
  return()=>controller.abort();
 },[email,refresh]);
 const saved=wishlist&&wishlist.email===email?wishlist.ids:new Set<string>();
 const loading=Boolean(BACKEND_ON&&email&&wishlist?.email!==email&&failedEmail!==email);
 const failed=Boolean(email&&failedEmail===email);
 async function toggleWish(p:Product){
  if(!BACKEND_ON){toast.info("Wishlist is available on the commercial store.");return;}
  if(!email){useUI.getState().closeProduct();setAuthOpen(true);return;}
  if(failed){setFailedEmail("");setRefresh(v=>v+1);return;}
  if(loading||locked.current)return;
  locked.current=true;setBusy(true);
  const next=!saved.has(p.id);
  try{
   const r=await fetch("/api/account/wishlist",{method:next?"POST":"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({productId:p.id})});
   if(!r.ok)throw Error("Could not update wishlist");
   if(useAuth.getState().user?.email!==email)return;
   setWishlist(old=>{const ids=new Set(old?.email===email?old.ids:[]);if(next)ids.add(p.id);else ids.delete(p.id);return {email,ids};});
   toast.success(next?"Saved to your wishlist":"Removed from wishlist");
  }catch{toast.error("Could not update wishlist. Please try again.");}finally{locked.current=false;setBusy(false);}
 }
 function toggleCompare(id:string){
  if(selected.includes(id)){setSelected(useUI.getState().comparisonIds.filter(x=>x!==id));return;}
  if(current.length>=3){toast.info("Compare up to three products. Remove one to add another.");return;}
  setSelected([...useUI.getState().comparisonIds.filter(x=>products.some(p=>p.id===x)),id]);
 }
 const context={saved,loading,failed,busy,toggleWish,selected,toggleCompare,openCompare:()=>setOpen(true),count:current.length};
 return <Context.Provider value={context}>{children}<Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-4xl"><DialogTitle className="pr-8 font-display text-xl">Compare selected products</DialogTitle><DialogDescription>Compare merchant-listed packs, origins and ingredients. Stock and final prices are checked again at checkout.</DialogDescription>{current.length<2&&<p className="rounded-lg border p-3 text-sm">Select at least two products to compare.</p>}{current.length>0&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{current.map(p=>{const price=cataloguePriceEvidence(p,BACKEND_ON);return <article key={p.id} className="min-w-0 rounded-xl border bg-card p-3"><div className="flex items-start justify-between gap-2"><Link href={"/products/"+encodeURIComponent(p.slug)} onClick={()=>setOpen(false)} className="break-words font-semibold text-forest">{p.name}</Link><button type="button" onClick={()=>toggleCompare(p.id)} aria-label={"Remove "+p.name+" from comparison"} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border"><X className="h-4 w-4" aria-hidden="true"/></button></div>{p.image?<img src={asset(p.image)} alt="" width={180} height={180} className="mx-auto h-36 w-full bg-sand object-contain" loading="lazy"/>:<ImageOff className="mx-auto my-8 h-10 w-10" aria-hidden="true"/>}<dl className="mt-3 space-y-2 text-sm">{[["Starting price",price.pack?(price.available?"From ":"Listed at ")+formatINR(price.pack.price):"Not listed"],["Origin",p.source],["Preparation",p.material],["Ingredients",p.ingredients],["Allergens",p.allergens],["Storage",p.storageNote]].map(([label,value])=><div key={label} className="border-t pt-2"><dt className="text-xs font-semibold text-muted-foreground">{label}</dt><dd className="break-words">{value||"Not specified"}</dd></div>)}</dl><h3 className="mt-3 text-xs font-semibold">Pack options</h3><ul className="mt-1 space-y-1 text-xs">{p.packs.map(pk=><li key={pk.id} className="rounded-md border p-2">{pk.label} · {formatINR(pk.price)}<span className="block text-muted-foreground">{pk.perUnit} · {packPurchasable(pk,BACKEND_ON)?BACKEND_ON?"In stock":"Preview":"Unavailable"}</span></li>)}</ul></article>;})}</div>}<button type="button" onClick={()=>{setSelected([]);setOpen(false);}} className="min-h-11 rounded-lg border px-4 text-sm font-semibold">Clear comparison</button></DialogContent></Dialog></Context.Provider>;
}
export function ProductActions({product,compact=false,allowCompareOpen=false}:{product:Product;compact?:boolean;allowCompareOpen?:boolean}){
 const ctx=React.useContext(Context);
 if(!ctx)return null;
 const wished=ctx.saved.has(product.id),chosen=ctx.selected.includes(product.id);
 const style="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold hover:bg-accent";
 return <div className="flex flex-wrap items-center gap-2" role="group" aria-label={"Shopping actions for "+product.name}>
 {BACKEND_ON&&<button type="button" aria-label={(ctx.failed?"Retry wishlist for ":wished?"Remove from wishlist: ":"Save to wishlist: ")+product.name} title={ctx.failed?"Retry wishlist":wished?"Remove from wishlist":"Save to wishlist"} aria-pressed={wished} disabled={ctx.loading||ctx.busy} onClick={()=>ctx.toggleWish(product)} className={style+(wished?" border-coral text-coral":"")}><Heart className={"h-4 w-4 "+(wished?"fill-current":"")} aria-hidden="true"/>{!compact&&(ctx.failed?"Retry wishlist":wished?"Saved":"Save")}</button>}
 <button type="button" aria-label={(chosen?"Remove from comparison: ":"Compare: ")+product.name} title={chosen?"Remove from comparison":"Compare products"} aria-pressed={chosen} onClick={()=>ctx.toggleCompare(product.id)} className={style+(chosen?" border-primary bg-accent":"")}><Scale className="h-4 w-4" aria-hidden="true"/>{!compact&&(chosen?"Selected":"Compare")}</button>
 {allowCompareOpen&&ctx.count>0&&<button type="button" onClick={ctx.openCompare} className={style}>View comparison ({ctx.count})</button>}
 </div>;
}
export function ComparisonSummary(){
 const ctx=React.useContext(Context);if(!ctx||!ctx.count)return null;
 return <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-accent p-3"><p role="status" className="text-sm font-semibold">{ctx.count} of 3 products selected</p><button type="button" onClick={ctx.openCompare} className="min-h-11 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">View comparison ({ctx.count})</button></div>;
}
