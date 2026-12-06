import type {Product} from "./types";
import type {PublicBundle} from "./server/bundle-commerce";
export type BasketLine={productId:string;packId:string;qty:number};
export type BasketEvidence={key:string;price:number|null;maxQty:number;reason:string|null};
export function basketEvidence(items:BasketLine[],products:Product[],bundles:PublicBundle[]):BasketEvidence[]{
 const packs=new Map(products.flatMap(p=>p.packs.map(pk=>[p.id+":"+pk.id,{price:pk.price,stock:Math.min(20,Math.max(0,Math.floor(pk.stock??0)))}] as const)));
 const byBundle=new Map(bundles.map(b=>["bundle:"+b.id,b]));
 const rows=items.map(i=>{const bundle=byBundle.get(i.productId),key=i.productId+":"+i.packId,pack=packs.get(key);return {key:i.productId.startsWith("bundle:")?i.productId:key,qty:i.qty,price:bundle&&i.packId==="bundle"?bundle.price:pack?.price??null,components:bundle&&i.packId==="bundle"?bundle.components.map(c=>({key:c.productId+":"+c.packId,qty:c.qty})):pack?[{key,qty:1}]:[],limit:bundle?Math.min(20,bundle.available):20};});
 const demand=new Map<string,number>();for(const row of rows)for(const c of row.components)demand.set(c.key,(demand.get(c.key)??0)+c.qty*row.qty);
 const tooMany=demand.size>30;
 return rows.map(r=>{let maxQty=r.components.length?r.limit:0;for(const c of r.components){const other=(demand.get(c.key)??0)-c.qty*r.qty;maxQty=Math.min(maxQty,Math.max(0,Math.floor(((packs.get(c.key)?.stock??0)-other)/c.qty)));}return {key:r.key,price:r.price,maxQty,reason:r.price===null?"Product or bundle no longer available":tooMany?"Basket exceeds 30 distinct component packs":r.qty>maxQty?"Selected quantity exceeds current shared stock":null};});
}
