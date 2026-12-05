import {test,expect} from "bun:test";
import {CATALOG} from "../src/lib/catalog";
import {curatedCollections,collectionShowcase} from "../src/lib/curated-collections";
import type {Product} from "../src/lib/types";
import type {PublicBundle} from "../src/lib/server/bundle-commerce";
const product=(slug:string,id:string,price:number,packId:string)=>({id,slug,name:slug,image:"/logo.png",packs:[{id:packId,label:packId,price,stock:5}]}) as Product;
const products=[product("groundnut-oil","g",100.17,"1l"),product("sunflower-oil","s",120.04,"1l"),product("jaggery-powder","j",50.1,"500g")];
test("original curated combinations use exact active catalogue packs and current prices",()=>{const c=curatedCollections(products);expect(c.length).toBe(1);expect(c[0].name).toBe("Everyday Kitchen Trio");expect(c[0].total).toBe(270.31);expect(c[0].image).toBe("/bundles/everyday-trio.png");expect(curatedCollections(products.slice(0,2))).toEqual([]);expect(curatedCollections([...products.slice(0,2),product("jaggery-powder","j",50.1,"1kg")])).toEqual([]);});
test("approved bundle retains merchant price and uses original illustration only for exact components",()=>{const b={id:"b",name:"Merchant offer",price:250,individualPrice:270.31,components:products.map(p=>({productId:p.id,packId:p.packs[0].id,qty:1,name:p.name,image:p.image})),image:"/logo.png",description:"",available:2} satisfies PublicBundle;const s=collectionShowcase(products,[b]);expect(s.approved[0].bundle.price).toBe(250);expect(s.approved[0].cover).toBe("/bundles/everyday-trio.png");expect(s.ideas).toEqual([]);const other=collectionShowcase(products,[{...b,components:b.components.map(c=>({...c,qty:2}))}]);expect(other.approved[0].cover).toBeUndefined();expect(other.ideas.length).toBe(1);});

test("all eight original demo combinations resolve against all thirteen original catalogue products",()=>{const products:Product[]=CATALOG.map(p=>({...p,id:p.slug}));expect(products.length).toBe(13);const collections=curatedCollections(products);expect(collections.length).toBe(8);expect(collections.every(c=>c.total>0&&c.lines.length>=2)).toBe(true);expect(collections.filter(c=>c.image).length).toBe(4);});
