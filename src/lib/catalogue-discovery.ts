import type {Pack,Product} from "./types";
export type CatalogueSort="recommended"|"price-asc"|"price-desc"|"name";
export function catalogueMatches(p:Product,query:string){
 const terms=query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
 const haystack=[p.name,p.slug,p.tagline,p.description,p.category,p.categoryLabel,p.source,p.material,p.ingredients].filter(Boolean).join(" ").toLocaleLowerCase();
 return terms.every(t=>haystack.includes(t));
}
export function lowestPackPrice(p:Product){return p.packs.length?Math.min(...p.packs.map(pk=>pk.price)):0;}
export function packPurchasable(pack:Pack|undefined,commercial:boolean){return Boolean(pack&&(!commercial&&pack.stock===undefined||typeof pack.stock==="number"&&Number.isFinite(pack.stock)&&pack.stock>0));}

export type BrowseFilters={category:string;query:string;availableOnly:boolean;sort:CatalogueSort;source:string;min:string;max:string;view:"grid"|"compact"};
export const DEFAULT_BROWSE:BrowseFilters={category:"all",query:"",availableOnly:false,sort:"recommended",source:"",min:"",max:"",view:"grid"};
export function restoreBrowse(raw:string|null):BrowseFilters{
 try{const s=JSON.parse(raw??"null");if(!s||typeof s!=="object")return {...DEFAULT_BROWSE};
 const str=(x:unknown,n:number)=>typeof x==="string"?x.slice(0,n):"";
 const price=(x:unknown)=>typeof x==="string"&&/^\d{0,7}(?:\.\d{0,2})?$/.test(x)?x:"";
 return {category:str(s.category,80)||"all",query:str(s.query,120),availableOnly:s.availableOnly===true,sort:["recommended","price-asc","price-desc","name"].includes(s.sort)?s.sort:"recommended",source:str(s.source,200),min:price(s.min),max:price(s.max),view:s.view==="compact"?"compact":"grid"};
 }catch{return {...DEFAULT_BROWSE};}
}
export function priceBounds(min:string,max:string){const floor=min===""?0:Number(min),ceiling=max===""?Infinity:Number(max);return {floor,ceiling,valid:Number.isFinite(floor)&&floor>=0&&ceiling>=floor&&(max===""||Number.isFinite(ceiling))};}
export function matchingPacks(p:Product,f:BrowseFilters,commercial:boolean){
 const {floor,ceiling,valid}=priceBounds(f.min,f.max);
 if(!valid||(f.category!=="all"&&p.category!==f.category)||(f.source&&p.source!==f.source)||!catalogueMatches(p,f.query))return [];
 return p.packs.filter(pk=>Number.isFinite(pk.price)&&pk.price>=floor&&pk.price<=ceiling&&(!f.availableOnly||packPurchasable(pk,commercial)));
}
export function browseProducts(products:Product[],f:BrowseFilters,commercial:boolean){
 const rows=products.flatMap(product=>{const packs=matchingPacks(product,f,commercial);return packs.length?[{product,packs,price:Math.min(...packs.map(pk=>pk.price))}]:[];});
 if(f.sort==="price-asc")rows.sort((a,b)=>a.price-b.price||a.product.name.localeCompare(b.product.name));
 if(f.sort==="price-desc")rows.sort((a,b)=>b.price-a.price||a.product.name.localeCompare(b.product.name));
 if(f.sort==="name")rows.sort((a,b)=>a.product.name.localeCompare(b.product.name));
 return rows;
}
