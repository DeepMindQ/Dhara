import type {Pack,Product} from "./types";
export type CatalogueSort="recommended"|"price-asc"|"price-desc"|"name";
export function catalogueMatches(p:Product,query:string){
 const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 const haystack=[p.name,p.slug,p.tagline,p.description,p.category,p.categoryLabel,p.source,p.material,p.ingredients].filter(Boolean).join(" ").toLocaleLowerCase();
 return terms.every(t=>haystack.includes(t));
}
export function lowestPackPrice(p:Product){return p.packs.length?Math.min(...p.packs.map(pk=>pk.price)):0;}
export function packPurchasable(pack:Pack|undefined,commercial:boolean){return Boolean(pack&&(!commercial&&pack.stock===undefined||typeof pack.stock==="number"&&Number.isFinite(pack.stock)&&pack.stock>0));}
