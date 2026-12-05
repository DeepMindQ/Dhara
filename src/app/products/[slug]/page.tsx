import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getProducts} from "@/lib/server/catalogue";
import {JsonLd,productSchema,productUrl,breadcrumbSchema} from "@/components/seo/structured-data";
import {seoRobots,publicUrl} from "@/lib/seo";
import {variantPath} from "@/lib/merchant-feed";
import {ProductPackBuy} from "@/components/store/product-pack-buy";
import {AnalyticsConsent} from "@/components/store/analytics-consent";
import {visitEnabled} from "@/lib/server/commerce-visits";
import {getAnalyticsId} from "@/lib/server/analytics-config";
import {ProductActions} from "@/components/store/product-actions";
import {ProductGallery} from "@/components/store/product-gallery";
import {formatINR} from "@/lib/format";
import {ProductPageShell} from "@/components/store/product-page-shell";
import {asset} from "@/lib/asset";
import {cataloguePriceEvidence} from "@/lib/catalogue-discovery";
import {curatedCollections} from "@/lib/curated-collections";
import {whatsappLink} from "@/lib/public-store";
import {ArrowRight,MapPin,MessageCircle} from "lucide-react";
import {PREVIEW_STORE,publicStore} from "@/lib/public-store";
const preview=process.env.PAGES_EXPORT==="1";
export const dynamic="force-dynamic";
async function product(slug:string){const p=(await getProducts()).find(p=>p.slug===slug);if(!p)notFound();return p;}
type Props={params:Promise<{slug:string}>;searchParams:Promise<{pack?:string|string[]}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const p=await product((await params).slug),description=p.description??p.tagline??p.name;
 return {title:p.name,description,alternates:{canonical:productUrl(p.slug)},robots:seoRobots(),openGraph:{title:p.name+" | Dhara Naturals",description,url:productUrl(p.slug),images:[p.image.startsWith("/")?publicUrl(p.image):p.image]},twitter:{card:"summary_large_image",title:p.name+" | Dhara Naturals",description,images:[p.image.startsWith("/")?publicUrl(p.image):p.image]}};
}
export default async function ProductPage({params,searchParams}:Props){
 const slug=(await params).slug,products=await getProducts(),p=products.find(p=>p.slug===slug);if(!p)notFound();
 const analyticsId=await getAnalyticsId();
 const info=preview?PREVIEW_STORE:publicStore(await (await import("@/lib/server/settings")).getSettings());
 const content=preview?undefined:await (await import("@/lib/server/store-content")).getPublicContent();
 const navigation=content?.website?.navigation.filter(n=>n.id!=="bundles"||curatedCollections(products).length>0).map(n=>({href:"/#"+n.id,label:n.label}))??[{href:"/#shop",label:"Shop"},{href:"/#method",label:"Process"},{href:"/#story",label:"Our Story"},{href:"/#faq",label:"FAQ"}];
 const selected=preview?undefined:(await searchParams).pack;
 if(selected!==undefined&&(typeof selected!=="string"||!p.packs.some(pk=>pk.id===selected)))notFound();
 const pack=p.packs.find(pk=>pk.id===selected)??p.packs[0];
 const details=[["Ingredients",p.ingredients],["Allergen information",p.allergens],["Storage instructions",p.storageNote],["Net quantity",p.netQty],["Origin",p.source],["Material / preparation",p.material],["FSSAI licence (product)",p.fssaiLicence]].filter(([,v])=>v);
 const related=products.filter(item=>item.id!==p.id&&item.category===p.category&&item.packs.length).slice(0,4);
 const wa=info.whatsapp?whatsappLink(info.whatsapp).split("?")[0]+"?text="+encodeURIComponent("Hello Dhara Naturals, I would like to enquire about "+p.name+(pack?" — "+pack.label:"")+"."):"";
 return <ProductPageShell viewedSlug={p.slug} products={products} info={info} navigation={navigation} announcement={content?.announcement}><main id="top" tabIndex={-1} className="scroll-mt-44 mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-10"><JsonLd data={productSchema(p,pack)}/><JsonLd data={breadcrumbSchema(p)}/>
  <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><Link href="/" className="underline underline-offset-4">Home</Link><span aria-hidden="true">/</span><Link href="/#shop" className="underline underline-offset-4">Shop</Link><span aria-hidden="true">/</span><span aria-current="page" className="text-forest">{p.name}</span></nav>
  <div className="grid items-start gap-6 lg:grid-cols-[1fr_1fr] lg:gap-10"><div className="min-w-0 overflow-hidden rounded-2xl border bg-card"><ProductGallery key={p.id} name={p.name} image={p.image} gallery={p.gallery}/></div>
   <section className="min-w-0 space-y-5"><div><p className="text-xs font-semibold uppercase tracking-[.15em] text-gold-dark">{p.categoryLabel??p.category}</p><h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-forest sm:text-4xl">{p.name}</h1>{p.tagline&&<p className="mt-2 text-base text-muted-foreground">{p.tagline}</p>}{p.source&&<p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-leaf-dark"><MapPin className="h-4 w-4" aria-hidden="true"/>{p.source}</p>}</div>
    <div className="rounded-xl border bg-card p-4 sm:p-5"><h2 className="font-semibold text-forest">Pack sizes &amp; prices</h2><p className="mt-1 text-xs text-muted-foreground">Choose your preferred pack.</p><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label={"Pack sizes for "+p.name}>{p.packs.map(pk=>{const chosen=pk.id===pack?.id,available=(pk.stock??0)>0;const inside=<><span className="font-semibold text-forest">{pk.label}</span><strong className="text-sm">{formatINR(pk.price)}</strong><span className="text-xs text-muted-foreground">{preview?"Catalogue preview":available?"In stock":"Out of stock"}</span></>;const cls="flex min-w-0 flex-col gap-1 rounded-lg border p-3 text-left "+(chosen?"border-primary ring-1 ring-primary bg-accent":"bg-background hover:border-gold");return preview?<div key={pk.id} className={cls}>{inside}</div>:<Link key={pk.id} href={variantPath(p.slug,pk.id)} aria-current={chosen?"true":undefined} className={cls}>{inside}</Link>;})}</div>
    <div className="mt-4"><ProductActions product={p} allowCompareOpen/></div>
    {pack?<div className="mt-4 border-t border-border pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Selected pack: {pack.label}</p><p className="mt-1 font-display text-3xl font-semibold text-forest">{formatINR(pack.price)}</p>{pack.perUnit&&<p className="mt-1 text-sm text-muted-foreground">{pack.perUnit}</p>}{!preview&&<ProductPackBuy key={pack.id} product={p} pack={pack}/>}</div>:<p className="mt-3 text-sm text-muted-foreground">No pack options currently available.</p>}
    <p className="mt-3 text-xs text-muted-foreground">{info.deliveryNote}</p></div>
    {wa&&<a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-primary px-4 py-2 text-sm font-semibold text-leaf-dark"><MessageCircle className="h-4 w-4" aria-hidden="true"/>Ask about this product</a>}
    {p.description&&<section className="border-t border-border pt-4"><h2 className="font-display text-xl font-semibold text-forest">About this product</h2><p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{p.description}</p></section>}
   </section>
  </div>
  {details.length>0&&<section className="mt-8 rounded-xl border bg-card p-4 sm:p-6"><h2 className="font-display text-2xl font-semibold text-forest">Product information</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{details.map(([k,v])=><div key={k} className="border-t border-border pt-3"><dt className="text-xs font-semibold text-muted-foreground">{k}</dt><dd className="mt-1 whitespace-pre-line break-words text-sm text-forest">{v}</dd></div>)}</dl></section>}
  {related.length>0&&<section className="mt-9"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-2xl font-semibold text-forest">Explore related products</h2><Link href="/#shop" className="inline-flex items-center gap-1 text-sm font-semibold text-leaf-dark">Shop all products <ArrowRight className="h-4 w-4" aria-hidden="true"/></Link></div><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{related.map(item=><Link key={item.id} href={"/products/"+encodeURIComponent(item.slug)} className="min-w-0 overflow-hidden rounded-xl border bg-card hover:border-gold"><img src={asset(item.image)} alt={item.name} className="aspect-square w-full bg-sand object-contain" loading="lazy"/><span className="block p-3"><span className="block font-semibold text-forest">{item.name}</span><span className="mt-1 block text-sm text-muted-foreground">{(()=>{const evidence=cataloguePriceEvidence(item,!preview);return evidence.pack?(evidence.available?"From ":"Listed at ")+formatINR(evidence.pack.price):"No priced packs";})()}</span></span></Link>)}</div></section>}
  <Link href="/#shop" className="mt-8 inline-flex min-h-11 items-center rounded-full border px-5 text-sm font-semibold text-leaf-dark">Continue shopping</Link>
  <AnalyticsConsent id={analyticsId} firstParty={visitEnabled()} item={pack?{item_id:p.id+":"+pack.id,price:pack.price,quantity:1}:undefined}/>
 </main></ProductPageShell>;
}
