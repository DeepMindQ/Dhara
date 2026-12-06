import {Storefront} from "@/components/store/storefront";
import {StructuredData} from "@/components/seo/structured-data";
import {getProducts} from "@/lib/server/catalogue";
import type {Metadata} from "next";
import {seoRobots,publicUrl} from "@/lib/seo";
import {searchMetadata} from "@/lib/search-settings";
import {visitEnabled} from "@/lib/server/commerce-visits";
import {getAnalyticsId} from "@/lib/server/analytics-config";
import {PREVIEW_STORE,publicStore} from "@/lib/public-store";
import {connection} from "next/server";
export const revalidate=60;
export async function generateMetadata():Promise<Metadata>{
 if(process.env.PAGES_EXPORT==="1")return {};
 await connection();
 const {getSettings}=await import("@/lib/server/settings");
 return {...searchMetadata(await getSettings()),robots:seoRobots(),alternates:{canonical:publicUrl("/")}};
}
export default async function Home(){const [products,analyticsId]=await Promise.all([getProducts(),getAnalyticsId()]);const info=process.env.PAGES_EXPORT==="1"?PREVIEW_STORE:publicStore(await (await import("@/lib/server/settings")).getSettings());const content=process.env.PAGES_EXPORT==="1"?undefined:await (await import("@/lib/server/store-content")).getPublicContent();const bundles=process.env.PAGES_EXPORT==="1"?[]:await (await import("@/lib/server/bundle-commerce")).publicBundles(products);return <><StructuredData products={products}/><Storefront products={products} analyticsId={analyticsId} firstParty={visitEnabled()} info={info} content={content} bundles={bundles}/></>;}
