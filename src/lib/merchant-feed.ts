import type {Product,Pack} from "@/lib/types";
export const variantPath=(slug:string,id:string)=>"/products/"+encodeURIComponent(slug)+"?pack="+encodeURIComponent(id);
export const variantSku=(p:Product,pk:Pack)=>p.id+":"+pk.id;
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]??c));
export function merchantFeed(products:Product[],base:string){
 const root=base.replace(/\/$/,"");
 const rows=products.flatMap(p=>p.packs.flatMap(pk=>{
  const description=p.description?.trim()||p.tagline?.trim();
  if(!description||!p.name.trim()||!pk.label.trim()||!Number.isFinite(pk.price)||pk.price<=0||pk.stock===undefined)return [];
  let image:URL;try{image=new URL(p.image,root+"/");}catch{return [];}
  if(image.protocol!=="https:"||!p.image.trim())return [];
  const fields:Record<string,string>={id:variantSku(p,pk),title:(p.name+" - "+pk.label).slice(0,150),description:description.slice(0,5000),link:root+variantPath(p.slug,pk.id),image_link:image.href,availability:pk.stock>0?"in_stock":"out_of_stock",price:pk.price.toFixed(2)+" INR",condition:"new",brand:"Dhara Naturals",product_type:p.category,item_group_id:p.id,size:pk.label};
  return ["<item>"+Object.entries(fields).map(([k,v])=>"<g:"+k+">"+esc(v)+"</g:"+k+">").join("")+"</item>"];
 }));
 return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Dhara Naturals</title><link>'+esc(root)+'</link><description>Dhara Naturals product catalogue</description>'+rows.join("")+"</channel></rss>";
}
