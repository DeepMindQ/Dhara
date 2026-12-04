import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getProducts} from "@/lib/server/catalogue";
import {JsonLd,productSchema,productUrl,breadcrumbSchema} from "@/components/seo/structured-data";
import {seoRobots,publicUrl} from "@/lib/seo";
import {asset} from "@/lib/asset";
import {formatINR} from "@/lib/format";
const preview=process.env.PAGES_EXPORT==="1";
export const dynamic="force-dynamic";
async function product(slug:string){const p=(await getProducts()).find(p=>p.slug===slug);if(!p)notFound();return p;}
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const p=await product((await params).slug),description=p.description??p.tagline??p.name;
 return {title:p.name,description,alternates:{canonical:productUrl(p.slug)},robots:seoRobots(),openGraph:{title:p.name+" | Dhara Naturals",description,url:productUrl(p.slug),images:[p.image.startsWith("/")?publicUrl(p.image):p.image]},twitter:{card:"summary_large_image",title:p.name+" | Dhara Naturals",description,images:[p.image.startsWith("/")?publicUrl(p.image):p.image]}};
}
export default async function ProductPage({params}:Props){
 const p=await product((await params).slug);
 return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8"><JsonLd data={productSchema(p)}/><JsonLd data={breadcrumbSchema(p)}/><nav aria-label="Breadcrumb" className="mb-6 text-sm"><Link href="/" className="underline">Home</Link> / <Link href="/#shop" className="underline">Shop</Link> / {p.name}</nav><div className="grid gap-8 md:grid-cols-2"><div className="overflow-hidden rounded-2xl border bg-card"><img src={asset(p.image)} alt={p.name} className="w-full object-contain" width={720} height={720}/></div><section className="space-y-4"><h1 className="font-display text-3xl font-semibold text-forest">{p.name}</h1><p className="text-muted-foreground">{p.tagline}</p><p>{p.description}</p><h2 className="font-semibold">Pack sizes & prices</h2><div className="space-y-2">{p.packs.map(pk=><div key={pk.id} className="flex items-center justify-between gap-2 rounded-xl border p-3"><div>{pk.label}<p className="text-xs text-muted-foreground">{preview?"Catalogue preview":(pk.stock??0)>0?"Available":"Out of stock"}</p></div><strong>{formatINR(pk.price)}</strong></div>)}</div><Link className="inline-flex rounded-full bg-primary px-6 py-3 text-primary-foreground" href="/#shop">Shop products</Link><dl className="space-y-2 text-sm">{[["Ingredients",p.ingredients],["Allergens",p.allergens],["Storage",p.storageNote],["Net quantity",p.netQty],["Origin",p.source],["FSSAI licence",p.fssaiLicence]].filter(([,v])=>v).map(([k,v])=><div key={k}><dt className="font-semibold">{k}</dt><dd>{v}</dd></div>)}</dl></section></div></main>;
}
