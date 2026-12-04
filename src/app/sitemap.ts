import type {MetadataRoute} from "next";
import {env} from "@/lib/env";
import {getProducts} from "@/lib/server/catalogue";
export const revalidate=3600;
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base=process.env.PAGES_EXPORT==="1"?"https://deepmindq.github.io/Dhara":env.siteUrl;
 const products=await getProducts();
 return [{url:base+"/",priority:1},...["privacy","terms","shipping","cancellation","refund","returns"].map(slug=>({url:base+"/policies/"+slug,priority:0.3})),...products.map(p=>({url:base+"/products/"+encodeURIComponent(p.slug),priority:0.8}))];
}
