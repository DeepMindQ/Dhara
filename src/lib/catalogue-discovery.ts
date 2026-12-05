import type {Pack,Product} from "./types";
export type CatalogueSort="recommended"|"price-asc"|"price-desc"|"name";
const PRODUCT_ALIASES:Record<string,string>={"groundnut-oil":"peanut oil palli verusenaga వేరుశెనగ నూనె పల్లి","coconut-oil":"coconut copra kobbari కొబ్బరి నూనె","sunflower-oil":"sunflower poddutirugudu పొద్దుతిరుగుడు నూనె","sesame-oil":"sesame gingelly til nuvvula నువ్వుల నూనె","nuvupappu":"nuvvupappu sesame నువ్వుపప్పు","safflower-oil":"safflower kusuma కుసుమ నూనె","castor-oil":"castor amudam ఆముదం","mustard-oil":"mustard sarson avalu ఆవాల నూనె","cow-ghee":"cow ghee neyyi ఆవు నెయ్యి","buffalo-ghee":"buffalo ghee neyyi గేదె నెయ్యి","honey":"honey tene తేనె","jaggery-powder":"jaggery gur bellam బెల్లం పొడి","coconut-powder":"coconut kobbari కొబ్బరి పొడి"};
const normalize=(s:string)=>s.normalize("NFC").toLocaleLowerCase().trim();
function searchFields(p:Product){return normalize([p.name,p.slug,p.tagline,p.description,p.category,p.categoryLabel,p.source,p.material,p.ingredients,PRODUCT_ALIASES[p.slug],p.category==="oils"?"ganuga గానుగ నూనె":""].filter(Boolean).join(" "));}
function closeWord(a:string,b:string){if(a.length<5||b.length<4||Math.abs(a.length-b.length)>1||!/^[a-z]+$/.test(a)||!/^[a-z]+$/.test(b))return false;let i=0,j=0,edits=0;while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++edits>1)return false;if(a.length===b.length){if(a[i]===b[j+1]&&a[i+1]===b[j]){i+=2;j+=2;}else{i++;j++;}}else if(a.length>b.length)i++;else j++;}return edits+(a.length-i)+(b.length-j)<=1;}
export function catalogueMatches(p:Product,query:string){
 const terms=normalize(query).split(/\s+/).filter(Boolean),haystack=searchFields(p);
 return terms.every(t=>haystack.includes(t));
}
export function rankedCatalogueSearch(products:Product[],query:string){const needle=normalize(query),terms=needle.split(/\s+/).filter(Boolean);if(!terms.length)return [];
 return products.flatMap(product=>{const name=normalize(product.name),haystack=searchFields(product);if(terms.every(t=>haystack.includes(t)))return [{product,score:name===needle?0:name.startsWith(needle)?1:terms.every(t=>name.includes(t))?2:3}];const words=normalize(product.name+" "+(PRODUCT_ALIASES[product.slug]??"")).split(/[^a-z]+/).filter(Boolean);return terms.every(t=>haystack.includes(t)||words.some(w=>closeWord(t,w)))?[{product,score:4}]:[];}).sort((a,b)=>a.score-b.score||a.product.sortOrder-b.product.sortOrder||a.product.name.localeCompare(b.product.name)).map(r=>r.product);
}
export function lowestPackPrice(p:Product){return p.packs.length?Math.min(...p.packs.map(pk=>pk.price)):0;}
export function packPurchasable(pack:Pack|undefined,commercial:boolean){return Boolean(pack&&(!commercial&&pack.stock===undefined||typeof pack.stock==="number"&&Number.isFinite(pack.stock)&&pack.stock>0));}

/** For editorial and search surfaces, never advertise an unavailable pack as the current starting price. */
export function cataloguePriceEvidence(product:Product,commercial:boolean){
 const priced=product.packs.filter(pk=>Number.isFinite(pk.price)&&pk.price>0);
 const available=priced.filter(pk=>packPurchasable(pk,commercial));
 const lowest=(packs:Pack[])=>packs.reduce<Pack|undefined>((best,pk)=>!best||pk.price<best.price?pk:best,undefined);
 return {pack:lowest(available)??lowest(priced),available:available.length>0};
}

/** Compare listed prices only where physical quantities have a common unit and
 * the larger pack replaces an exact integer number of smaller packs. */
export function packVolumeSavings(pack:Pack,all:Pack[],commercial:boolean){
 const size=(pk:Pack)=>{
  for(const label of [pk.sub,pk.label]){
   const m=label?.trim().match(/^(\d+(?:\.\d+)?)\s*(ml|l|litre|litres|liter|liters|g|kg|gram|grams|kilogram|kilograms)$/i);
   if(!m)continue;
   const n=Number(m[1]),unit=m[2].toLowerCase();
   const dimension=["ml","l","litre","litres","liter","liters"].includes(unit)?"volume":"mass";
   const amount=n*(["l","litre","litres","liter","liters","kg","kilogram","kilograms"].includes(unit)?1000:1);
   if(Number.isSafeInteger(amount)&&amount>0)return {dimension,amount};
  }
  return null;
 };
 const target=size(pack);
 if(!target||!packPurchasable(pack,commercial)||!Number.isFinite(pack.price)||pack.price<=0)return null;
 const candidates=all.flatMap(other=>{
  const from=size(other);
  if(other.id===pack.id||!from||from.dimension!==target.dimension||from.amount>=target.amount||target.amount%from.amount!==0||!packPurchasable(other,commercial)||!Number.isFinite(other.price)||other.price<=0)return [];
  const count=target.amount/from.amount;
  if(other.stock!==undefined&&other.stock<count)return [];
  const savings=(count*Math.round(other.price*100)-Math.round(pack.price*100))/100;
  return savings>0?[{savings,count,label:other.label}]:[];
 });
 return candidates.sort((a,b)=>a.savings-b.savings)[0]??null;
}

export type BrowseFilters={category:string;query:string;availableOnly:boolean;sort:CatalogueSort;source:string;packLabel?:string;min:string;max:string;view:"grid"|"compact"};
export const DEFAULT_BROWSE:BrowseFilters={category:"all",query:"",availableOnly:false,sort:"recommended",source:"",packLabel:"",min:"",max:"",view:"grid"};
export function restoreBrowse(raw:string|null):BrowseFilters{
 try{const s=JSON.parse(raw??"null");if(!s||typeof s!=="object")return {...DEFAULT_BROWSE};
 const str=(x:unknown,n:number)=>typeof x==="string"?x.slice(0,n):"";
 const price=(x:unknown)=>typeof x==="string"&&/^\d{0,7}(?:\.\d{0,2})?$/.test(x)?x:"";
 return {category:str(s.category,80)||"all",query:str(s.query,120),availableOnly:s.availableOnly===true,sort:["recommended","price-asc","price-desc","name"].includes(s.sort)?s.sort:"recommended",source:str(s.source,200),packLabel:str(s.packLabel,60),min:price(s.min),max:price(s.max),view:s.view==="compact"?"compact":"grid"};
 }catch{return {...DEFAULT_BROWSE};}
}
/** Explicitly shared catalogue filters. Free-text searches are deliberately excluded. */
export function sharedBrowseParams(filters:BrowseFilters){
 const f=restoreBrowse(JSON.stringify(filters)),params=new URLSearchParams({browse:"1"});
 const values={category:f.category==="all"?"":f.category,stock:f.availableOnly?"1":"",sort:f.sort==="recommended"?"":f.sort,source:f.source,pack:f.packLabel??"",min:f.min,max:f.max,view:f.view==="grid"?"":f.view};
 for(const [key,value] of Object.entries(values))if(value)params.set(key,value);
 return params;
}
export function readSharedBrowse(params:URLSearchParams):BrowseFilters|null{
 if(params.get("browse")!=="1")return null;
 return restoreBrowse(JSON.stringify({category:params.get("category"),availableOnly:params.get("stock")==="1",sort:params.get("sort"),source:params.get("source"),packLabel:params.get("pack"),min:params.get("min"),max:params.get("max"),view:params.get("view")}));
}
export function priceBounds(min:string,max:string){const floor=min===""?0:Number(min),ceiling=max===""?Infinity:Number(max);return {floor,ceiling,valid:Number.isFinite(floor)&&floor>=0&&ceiling>=floor&&(max===""||Number.isFinite(ceiling))};}
export function matchingPacks(p:Product,f:BrowseFilters,commercial:boolean){
 const {floor,ceiling,valid}=priceBounds(f.min,f.max);
 if(!valid||(f.category!=="all"&&p.category!==f.category)||(f.source&&p.source!==f.source)||(f.query.trim()&&!rankedCatalogueSearch([p],f.query).length))return [];
 return p.packs.filter(pk=>Number.isFinite(pk.price)&&pk.price>=floor&&pk.price<=ceiling&&(!f.packLabel||(pk.sub||pk.label)===f.packLabel)&&(!f.availableOnly||packPurchasable(pk,commercial)));
}
export function browseProducts(products:Product[],f:BrowseFilters,commercial:boolean){
 const candidates=f.query.trim()?rankedCatalogueSearch(products,f.query):products;
 const rows=candidates.flatMap(product=>{const packs=matchingPacks(product,{...f,query:""},commercial);return packs.length?[{product,packs,price:Math.min(...packs.map(pk=>pk.price))}]:[];});
 if(f.sort==="price-asc")rows.sort((a,b)=>a.price-b.price||a.product.name.localeCompare(b.product.name));
 if(f.sort==="price-desc")rows.sort((a,b)=>b.price-a.price||a.product.name.localeCompare(b.product.name));
 if(f.sort==="name")rows.sort((a,b)=>a.product.name.localeCompare(b.product.name));
 return rows;
}
