import type {Product,Pack} from "./types";
import type {PublicBundle} from "./server/bundle-commerce";

type Template={id:string;name:string;image?:string;items:readonly (readonly [string,string])[]};
const templates:Template[]=[
 {id:"everyday-trio",name:"Everyday Kitchen Trio",image:"/bundles/everyday-trio.png",items:[["groundnut-oil","1l"],["sunflower-oil","1l"],["jaggery-powder","500g"]]},
 {id:"grandmother-pack",name:"Grandmother's Ritual Pack",image:"/bundles/grandmother-pack.png",items:[["cow-ghee","250g"],["honey","250g"],["sesame-oil","1l"]]},
 {id:"hair-ritual-duo",name:"Hair & Skin Ritual Duo",items:[["castor-oil","1l"],["coconut-oil","1l"]]},
 {id:"festival-sweets-kit",name:"Festival Sweets Kit",image:"/bundles/festival-sweets-kit.png",items:[["nuvupappu","1l"],["jaggery-powder","500g"],["cow-ghee","250g"]]},
 {id:"winter-wellness-set",name:"Winter Wellness Set",items:[["sesame-oil","1l"],["buffalo-ghee","250g"],["honey","250g"]]},
 {id:"wood-press-duo",name:"Wood-Press Duo",items:[["mustard-oil","1l"],["castor-oil","1l"]]},
 {id:"family-feast-box",name:"Family Feast Box",items:[["coconut-oil","1l"],["buffalo-ghee","250g"],["honey","250g"],["coconut-powder","500g"]]},
 {id:"ganuga-family-box",name:"The Ganuga Family Box",image:"/bundles/ganuga-family-box.png",items:[["groundnut-oil","1l"],["coconut-oil","1l"],["cow-ghee","250g"],["honey","250g"],["jaggery-powder","500g"]]}
];
export type Collection={id:string;name:string;image?:string;lines:{product:Product;pack:Pack}[];total:number};
export function collectionSignature(lines:{productId:string;packId:string;qty:number}[]){return JSON.stringify(lines.map(l=>[l.productId,l.packId,l.qty]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));}
export function curatedCollections(products:Product[]):Collection[]{
 const bySlug=new Map(products.map(p=>[p.slug,p]));
 return templates.flatMap(t=>{const lines=t.items.flatMap(([slug,id])=>{const product=bySlug.get(slug),pack=product?.packs.find(p=>p.id===id);return product&&pack&&Number.isFinite(pack.price)&&pack.price>0?[{product,pack}]:[];});if(lines.length!==t.items.length)return [];return [{id:t.id,name:t.name,image:t.image,lines,total:lines.reduce((n,l)=>n+Math.round(l.pack.price*100),0)/100}];});
}
export function collectionKey(c:Collection){return collectionSignature(c.lines.map(l=>({productId:l.product.id,packId:l.pack.id,qty:1})));}
export function collectionShowcase(products:Product[],bundles:PublicBundle[]){const curated=curatedCollections(products),byKey=new Map(curated.map(c=>[collectionKey(c),c])),published=new Set(bundles.map(b=>collectionSignature(b.components)));return {approved:bundles.map(bundle=>({bundle,cover:byKey.get(collectionSignature(bundle.components))?.image})),ideas:curated.filter(c=>!published.has(collectionKey(c)))};}
