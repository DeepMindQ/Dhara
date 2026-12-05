import {describe,test,expect} from "bun:test";
import {catalogueMatches,rankedCatalogueSearch,lowestPackPrice,cataloguePriceEvidence,packVolumeSavings,packPurchasable,matchingPacks,browseProducts,restoreBrowse,sharedBrowseParams,readSharedBrowse,DEFAULT_BROWSE,priceBounds} from "../src/lib/catalogue-discovery";
import type {Product} from "../src/lib/types";
const p:Product={id:"real",slug:"new-oil",name:"New Groundnut Oil",tagline:"Cold pressed",description:null,category:"oils",material:null,source:"Anantapur",image:"/logo.png",unit:"L",featured:false,sortOrder:1,packs:[{id:"large",label:"2 L",sub:"2L",price:800,perUnit:"400",stock:0},{id:"small",label:"1 L",sub:"1L",price:400,perUnit:"400",stock:3}]};
describe("commercial catalogue discovery",()=>{
 test("searches merchant records by multiple fields and terms",()=>{expect(catalogueMatches(p,"  ANANTAPUR oil ")).toBe(true);expect(catalogueMatches(p,"missing")).toBe(false);expect(catalogueMatches(p,"")).toBe(true);});
 test("lowest current pack price",()=>expect(lowestPackPrice(p)).toBe(400));
 test("unavailable or unknown commercial stock fails closed",()=>{expect(packPurchasable(p.packs[0],true)).toBe(false);expect(packPurchasable(p.packs[1],true)).toBe(true);expect(packPurchasable({...p.packs[1],stock:undefined},true)).toBe(false);expect(packPurchasable({...p.packs[1],stock:undefined},false)).toBe(true);expect(packPurchasable(undefined,false)).toBe(false);});
});

test("price and stock filters must match the same pack",()=>{expect(matchingPacks(p,{...DEFAULT_BROWSE,min:"700",availableOnly:true},true)).toEqual([]);expect(matchingPacks(p,{...DEFAULT_BROWSE,max:"500",availableOnly:true},true).map(pk=>pk.id)).toEqual(["small"]);expect(matchingPacks(p,{...DEFAULT_BROWSE,source:"Other"},true)).toEqual([]);expect(priceBounds("900","500").valid).toBe(false);});
test("sort uses matching pack price, session restore validates values",()=>{const q={...p,id:"q",name:"Another",packs:[{...p.packs[1],price:600}]};expect(browseProducts([p,q],{...DEFAULT_BROWSE,min:"500",sort:"price-asc"},true).map(r=>r.product.id)).toEqual(["q","real"]);expect(restoreBrowse(JSON.stringify({sort:"bogus",view:"compact",min:"-1",availableOnly:true}))).toMatchObject({sort:"recommended",view:"compact",min:"",availableOnly:true});});

test("English and Telugu aliases, exact-first search and bounded spelling tolerance",()=>{const ground={...p,slug:"groundnut-oil",name:"Groundnut Oil"};const other={...p,id:"other",slug:"coconut-oil",name:"Coconut Oil"};expect(catalogueMatches(ground,"వేరుశెనగ")).toBe(true);expect(rankedCatalogueSearch([other,ground],"peanut").map(p=>p.id)).toEqual(["real"]);expect(rankedCatalogueSearch([other,ground],"groundnt").map(p=>p.id)).toEqual(["real"]);expect(rankedCatalogueSearch([other,ground],"zzzzz")).toEqual([]);});
test("pack filter selects same purchasable pack",()=>{expect(matchingPacks(p,{...DEFAULT_BROWSE,packLabel:"1L",availableOnly:true},true).map(pk=>pk.id)).toEqual(["small"]);expect(matchingPacks(p,{...DEFAULT_BROWSE,packLabel:"2L",availableOnly:true},true)).toEqual([]);});

test("editorial price never advertises a cheaper unavailable pack as purchasable",()=>{
 const product={...p,packs:[{...p.packs[0],price:200},{...p.packs[1],price:400}]};
 expect(cataloguePriceEvidence(product,true)).toMatchObject({available:true,pack:{id:"small",price:400}});
 const soldOut={...product,packs:product.packs.map(pk=>({...pk,stock:0}))};
 expect(cataloguePriceEvidence(soldOut,true)).toMatchObject({available:false,pack:{id:"large",price:200}});
 expect(cataloguePriceEvidence({...p,packs:[{...p.packs[1],price:NaN},{...p.packs[0],price:0}]},true)).toEqual({available:false,pack:undefined});
 expect(cataloguePriceEvidence({...p,packs:[{...p.packs[1],stock:undefined}]},false).available).toBe(true);
 expect(cataloguePriceEvidence({...p,packs:[{...p.packs[1],stock:undefined}]},true).available).toBe(false);
});
test("catalogue and header search share bounded spelling tolerance without bypassing pack filters",()=>{
 const ground={...p,slug:"groundnut-oil",name:"Groundnut Oil"};
 const other={...p,id:"other",slug:"coconut-oil",name:"Coconut Oil"};
 const filters={...DEFAULT_BROWSE,query:"groundnt",availableOnly:true,packLabel:"1L"};
 expect(browseProducts([other,ground],filters,true).map(r=>[r.product.id,r.packs.map(pk=>pk.id)])).toEqual([["real",["small"]]]);
 expect(browseProducts([other,ground],{...filters,packLabel:"2L"},true)).toEqual([]);
 expect(browseProducts([other,ground],{...filters,query:"zzzzz"},true)).toEqual([]);
 expect(browseProducts([other,ground],{...DEFAULT_BROWSE,query:"Groundnut Oil"},true)[0].product.id).toBe("real");
});

test("volume savings use current stock-aware prices and exact matching physical quantities",()=>{
 const small={id:"s",label:"500 g",sub:"500g",price:300,perUnit:"600/kg",stock:8};
 const big={id:"b",label:"1 kg",sub:"1kg",price:550,perUnit:"550/kg",stock:3};
 expect(packVolumeSavings(big,[small,big],true)).toEqual({savings:50,count:2,label:"500 g"});
 expect(packVolumeSavings(big,[{...small,stock:0},big],true)).toBeNull();
 expect(packVolumeSavings(big,[{...small,stock:1},big],true)).toBeNull();
 expect(packVolumeSavings({...big,stock:0},[small,big],true)).toBeNull();
 expect(packVolumeSavings(big,[{...small,label:"500 ml",sub:"500ml"},big],true)).toBeNull();
 expect(packVolumeSavings({...big,price:600},[small,big],true)).toBeNull();
 expect(packVolumeSavings({...big,label:"750 g",sub:"750g"},[small,big],true)).toBeNull();
 expect(packVolumeSavings({...big,stock:undefined},[{...small,stock:undefined}],false)).toEqual({savings:50,count:2,label:"500 g"});
});

test("explicit shared filter links preserve approved filters and omit free text",()=>{
 const f={...DEFAULT_BROWSE,category:"oils",source:"Anantapur",packLabel:"1L",availableOnly:true,sort:"price-asc" as const,min:"100",max:"500",query:"private search text"};
 const q=sharedBrowseParams(f);
 expect(q.has("query")).toBe(false);
 expect(q.toString()).not.toContain("private");
 expect(readSharedBrowse(q)).toEqual({...f,query:""});
 expect(readSharedBrowse(new URLSearchParams("utm_medium=email"))).toBeNull();
 expect(readSharedBrowse(new URLSearchParams("browse=1&min=-100&sort=invalid&stock=true"))).toMatchObject({min:"",sort:"recommended",availableOnly:false});
});
