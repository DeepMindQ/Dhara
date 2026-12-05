import {describe,test,expect} from "bun:test";
import {catalogueMatches,lowestPackPrice,packPurchasable} from "../src/lib/catalogue-discovery";
import type {Product} from "../src/lib/types";
const p:Product={id:"real",slug:"new-oil",name:"New Groundnut Oil",tagline:"Cold pressed",description:null,category:"oils",material:null,source:"Anantapur",image:"/logo.png",unit:"L",featured:false,sortOrder:1,packs:[{id:"large",label:"2 L",sub:"2L",price:800,perUnit:"400",stock:0},{id:"small",label:"1 L",sub:"1L",price:400,perUnit:"400",stock:3}]};
describe("commercial catalogue discovery",()=>{
 test("searches merchant records by multiple fields and terms",()=>{expect(catalogueMatches(p,"  ANANTAPUR oil ")).toBe(true);expect(catalogueMatches(p,"missing")).toBe(false);expect(catalogueMatches(p,"")).toBe(true);});
 test("lowest current pack price",()=>expect(lowestPackPrice(p)).toBe(400));
 test("unavailable or unknown commercial stock fails closed",()=>{expect(packPurchasable(p.packs[0],true)).toBe(false);expect(packPurchasable(p.packs[1],true)).toBe(true);expect(packPurchasable({...p.packs[1],stock:undefined},true)).toBe(false);expect(packPurchasable({...p.packs[1],stock:undefined},false)).toBe(true);expect(packPurchasable(undefined,false)).toBe(false);});
});
