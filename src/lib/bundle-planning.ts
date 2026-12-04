import {validMoney,paise} from "./money";
export type BundleComponent={productId:string;packId:string;qty:number};
export function bundleMetrics(components:BundleComponent[],packs:{productId:string;packId:string;price:number;stock:number}[],price:number){
 if(!components.length||!validMoney(price)||price<=0)throw Error("Enter bundle components and a valid selling price");
 const seen=new Set<string>();let total=0,available=Infinity;
 for(const c of components){const key=c.productId+":"+c.packId;if(seen.has(key)||!Number.isInteger(c.qty)||c.qty<1||c.qty>20)throw Error("Invalid or duplicate component");seen.add(key);const p=packs.find(p=>p.productId===c.productId&&p.packId===c.packId);if(!p)throw Error("Component unavailable");total+=paise(p.price)*c.qty;available=Math.min(available,Math.floor(p.stock/c.qty));}
 if(paise(price)>total)throw Error("Bundle selling price exceeds individual prices");
 return {individualPrice:total/100,saving:(total-paise(price))/100,available};
}
