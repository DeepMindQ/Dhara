import type {Product,Pack} from "@/lib/types";
import { publicUrl, siteBase, productSearchImage, productSearchDescription } from "@/lib/seo";
import {variantPath,variantSku} from "@/lib/merchant-feed";
const preview=process.env.PAGES_EXPORT==="1";
const base=siteBase();
export function JsonLd({data}:{data:unknown}){return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,"\\u003c")}}/>;}
export const productUrl=(slug:string)=>base+"/products/"+encodeURIComponent(slug);
export function productSchema(p:Product,selected?:Pack){
 const image=productSearchImage(p.image);
 return {"@context":"https://schema.org","@type":"Product",name:p.name,description:productSearchDescription(p),...(image?{image}:{}),url:productUrl(p.slug),brand:{"@type":"Brand",name:"Dhara Naturals"},category:p.category,...(!preview?{offers:(selected?[selected]:p.packs).filter(pk=>Number.isFinite(pk.price)&&pk.price>0).map(pk=>({"@type":"Offer",name:pk.label,sku:variantSku(p,pk),priceCurrency:"INR",price:pk.price,availability:(pk.stock??0)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock",url:publicUrl(variantPath(p.slug,pk.id)),itemCondition:"https://schema.org/NewCondition"}))}:{})};
}
export function StructuredData({products}:{products:Product[]}){
 return <><JsonLd data={{"@context":"https://schema.org","@type":"Organization",name:"Dhara Naturals",url:base,logo:base+"/logo.png"}}/><JsonLd data={{"@context":"https://schema.org","@type":"WebSite",name:"Dhara Naturals",url:base}}/><JsonLd data={{"@context":"https://schema.org","@type":"ItemList",itemListElement:products.map((p,i)=>({"@type":"ListItem",position:i+1,url:productUrl(p.slug),name:p.name}))}}/></>;
}

export function breadcrumbSchema(p:Product){return {"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Home",item:publicUrl("/")},{"@type":"ListItem",position:2,name:p.name,item:productUrl(p.slug)}]};}
