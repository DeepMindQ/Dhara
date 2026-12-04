import {Storefront} from "@/components/store/storefront";
import {StructuredData} from "@/components/seo/structured-data";
import {getProducts} from "@/lib/server/catalogue";
import type {Metadata} from "next";
import {searchMetadata} from "@/lib/search-settings";
import {connection} from "next/server";
export const revalidate=60;
export async function generateMetadata():Promise<Metadata>{
 if(process.env.PAGES_EXPORT==="1")return {};
 await connection();
 const {getSettings}=await import("@/lib/server/settings");
 return searchMetadata(await getSettings());
}
export default async function Home(){const products=await getProducts();return <><StructuredData products={products}/><Storefront products={products}/></>;}
