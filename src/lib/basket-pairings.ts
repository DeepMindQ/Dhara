import type {CartItem,Product,Pack} from "./types";
import {curatedCollections} from "./curated-collections";
import {packPurchasable} from "./catalogue-discovery";
// Recommendations are editorial relationships from the original approved
// collections, never claims about other customers or fabricated popularity.
export function basketPairings(products:Product[],items:CartItem[],commercial:boolean):{product:Product;pack:Pack;collection:string}[]{
 const owned=new Set(items.map(i=>i.productId)),seen=new Set<string>(),result:{product:Product;pack:Pack;collection:string}[]=[];
 if(!owned.size)return result;
 for(const c of curatedCollections(products)){if(!c.lines.some(l=>owned.has(l.product.id)))continue;
 for(const {product,pack} of c.lines){if(owned.has(product.id)||seen.has(product.id)||!packPurchasable(pack,commercial))continue;seen.add(product.id);result.push({product,pack,collection:c.name});if(result.length===3)return result;}}
 return result;
}
