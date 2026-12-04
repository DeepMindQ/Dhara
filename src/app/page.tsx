import {Storefront} from "@/components/store/storefront";
import {StructuredData} from "@/components/seo/structured-data";
import {getProducts} from "@/lib/server/catalogue";
export const revalidate=60;
export default async function Home(){const products=await getProducts();return <><StructuredData products={products}/><Storefront products={products}/></>;}
