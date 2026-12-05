import {describe,test,expect} from "bun:test";
import {catalogueMatches,lowestPackPrice,packPurchasable,matchingPacks,browseProducts,restoreBrowse,DEFAULT_BROWSE,priceBounds} from "../src/lib/catalogue-discovery";
import type {Product} from "../src/lib/types";
const p:Product={id:"real",slug:"new-oil",name:"New Groundnut Oil",tagline:"Cold pressed",description:null,category:"oils",material:null,source:"Anantapur",image:"/logo.png",unit:"L",featured:false,sortOrder:1,packs:[{id:"large",label:"2 L",sub:"2L",price:800,perUnit:"400",stock:0},{id:"small",label:"1 L",sub:"1L",price:400,perUnit:"400",stock:3}]};
describe("commercial catalogue discovery",()=>{
 test("searches merchant records by multiple fields and terms",()=>{expect(catalogueMatches(p,"  ANANTAPUR oil ")).toBe(true);expect(catalogueMatches(p,"missing")).toBe(false);expect(catalogueMatches(p,"")).toBe(true);});
 test("lowest current pack price",()=>expect(lowestPackPrice(p)).toBe(400));
 test("unavailable or unknown commercial stock fails closed",()=>{expect(packPurchasable(p.packs[0],true)).toBe(false);expect(packPurchasable(p.packs[1],true)).toBe(true);expect(packPurchasable({...p.packs[1],stock:undefined},true)).toBe(false);expect(packPurchasable({...p.packs[1],stock:undefined},false)).toBe(true);expect(packPurchasable(undefined,false)).toBe(false);});
});

test("price and stock filters must match the same pack",()=>{expect(matchingPacks(p,{...DEFAULT_BROWSE,min:"700",availableOnly:true},true)).toEqual([]);expect(matchingPacks(p,{...DEFAULT_BROWSE,max:"500",availableOnly:true},true).map(pk=>pk.id)).toEqual(["small"]);expect(matchingPacks(p,{...DEFAULT_BROWSE,source:"Other"},true)).toEqual([]);expect(priceBounds("900","500").valid).toBe(false);});
test("sort uses matching pack price, session restore validates values",()=>{const q={...p,id:"q",name:"Another",packs:[{...p.packs[1],price:600}]};expect(browseProducts([p,q],{...DEFAULT_BROWSE,min:"500",sort:"price-asc"},true).map(r=>r.product.id)).toEqual(["q","real"]);expect(restoreBrowse(JSON.stringify({sort:"bogus",view:"compact",min:"-1",availableOnly:true}))).toMatchObject({sort:"recommended",view:"compact",min:"",availableOnly:true});});
