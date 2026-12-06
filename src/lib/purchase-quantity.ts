import type {Pack,CartItem} from "./types";
import {packPurchasable} from "./catalogue-discovery";
export function remainingPackQuantity(productId:string,pack:Pack|undefined,items:CartItem[],commercial:boolean){
 if(!pack||!packPurchasable(pack,commercial))return 0;
 const max=Math.min(20,Math.max(0,Math.floor(pack.stock??20)));
 return Math.max(0,max-items.filter(i=>i.productId===productId&&i.packId===pack.id).reduce((n,i)=>n+i.qty,0));
}
