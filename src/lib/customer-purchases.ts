import type {CartItem} from "./types";
import {validMoney} from "./money";
export type HistoricalLine={productId:string|null;name:string;packLabel:string;sku:string|null;qty:number;qtyCancelled:number;qtyReturned:number;batch:{packId:string}|null};
export type CurrentProduct={id:string;slug:string;name:string;image:string;isActive:boolean;packs:{id:string;label:string;sub?:string;sku?:string;price:number}[]};
export type RepeatLine={key:string;name:string;packLabel:string;requested:number;available:number;quantity:number;reason:string|null;item:CartItem|null};
export function repeatPurchase(lines:HistoricalLine[],products:CurrentProduct[],stock:Map<string,number>):RepeatLine[]{
 const byId=new Map(products.map(p=>[p.id,p])),groups=new Map<string,{product:CurrentProduct|null;pack:CurrentProduct["packs"][number]|null;name:string;packLabel:string;qty:number}>();
 for(const l of lines){const qty=Math.max(0,l.qty-l.qtyCancelled-l.qtyReturned);if(!qty)continue;
 const p=l.productId?byId.get(l.productId):undefined;
 // An immutable batch pack ID is preferred; legacy SKU must match uniquely.
 const matches=p?.packs.filter(pk=>l.batch?pk.id===l.batch.packId:!!l.sku&&pk.sku===l.sku)??[],pack=matches.length===1?matches[0]:null;
 const key=p&&pack?JSON.stringify([p.id,pack.id]):JSON.stringify(["unavailable",l.productId,l.name,l.packLabel,l.batch?.packId??l.sku]);
 const g=groups.get(key)??{product:p??null,pack,name:l.name,packLabel:l.packLabel,qty:0};g.qty+=qty;groups.set(key,g);}
 return [...groups].map(([key,g])=>{const {product:p,pack,qty:requested}=g;const available=p?.isActive&&pack&&validMoney(pack.price)&&pack.price>0?Math.max(0,stock.get(p.id+":"+pack.id)??0):0,quantity=Math.min(20,requested,available);
 const reason=!p||!p.isActive?"Product no longer available":!pack?"Original pack cannot be identified safely":!available?"Pack currently unavailable":quantity<requested?"Quantity reduced to current stock or purchase limit":null;
 const item=p&&pack&&quantity>0?{key:p.id+":"+pack.id,productId:p.id,slug:p.slug,name:p.name,image:p.image,packId:pack.id,packLabel:pack.label,packSub:pack.sub??"",unitPrice:pack.price,qty:quantity,maxQty:Math.min(20,available)}:null;
 return {key,name:p?.name??g.name,packLabel:pack?.label??g.packLabel,requested,available,quantity,reason,item};});
}
export function returnGroups(items:{id:string;name:string;packLabel:string;qty:number;qtyCancelled:number;qtyReturned:number}[]){
 const groups=new Map<string,{id:string;name:string;packLabel:string;available:number}>();for(const i of items){const id=JSON.stringify([i.name,i.packLabel]),g=groups.get(id)??{id,name:i.name,packLabel:i.packLabel,available:0};g.available+=Math.max(0,i.qty-i.qtyCancelled-i.qtyReturned);groups.set(id,g);}return [...groups.values()].filter(g=>g.available>0).map(g=>({...g,available:Math.min(20,g.available)}));
}
export function paymentLabel(statuses:string[],orderStatus:string){
 if(statuses.includes("partially_refunded"))return "partially_refunded";
 if(statuses.includes("refunded"))return "refunded";
 if(statuses.includes("success"))return "success";
 if(orderStatus==="payment_failed"||statuses.includes("failed"))return "failed";
 if(orderStatus==="cancelled")return "cancelled";
 return "pending";
}
