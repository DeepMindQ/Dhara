import type {Product} from "@/lib/types";
const preview=process.env.PAGES_EXPORT==="1";
const base=(preview?"https://deepmindq.github.io/Dhara":process.env.SITE_URL??"https://dharanatural.com").replace(/\/$/,"");
export function JsonLd({data}:{data:unknown}){return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,"\\u003c")}}/>;}
export const productUrl=(slug:string)=>base+"/products/"+encodeURIComponent(slug);
export function productSchema(p:Product){
 const image=p.image.startsWith("/")?base+p.image:p.image;
 return {"@context":"https://schema.org","@type":"Product",name:p.name,description:p.description??p.tagline??p.name,image,url:productUrl(p.slug),brand:{"@type":"Brand",name:"Dhara Naturals"},category:p.category,...(!preview?{offers:p.packs.map(pk=>({"@type":"Offer",name:pk.label,priceCurrency:"INR",price:pk.price,availability:(pk.stock??0)>0?"https://schema.org/InStock":"https://schema.org/OutOfStock",url:productUrl(p.slug),itemCondition:"https://schema.org/NewCondition"}))}:{})};
}
export function StructuredData({products}:{products:Product[]}){
 return <><JsonLd data={{"@context":"https://schema.org","@type":"Organization",name:"Dhara Naturals",url:base,logo:base+"/logo.png"}}/><JsonLd data={{"@context":"https://schema.org","@type":"WebSite",name:"Dhara Naturals",url:base}}/><JsonLd data={{"@context":"https://schema.org","@type":"ItemList",itemListElement:products.map((p,i)=>({"@type":"ListItem",position:i+1,url:productUrl(p.slug),name:p.name}))}}/></>;
}
