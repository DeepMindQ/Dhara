import {test,expect} from "bun:test";
import {merchantFeed} from "../src/lib/merchant-feed";
import type {Product} from "../src/lib/types";
const p:Product={id:"product-1",slug:"oil",name:"Oil & seed",description:"Pure <seed>",tagline:null,category:"oil",material:null,source:null,image:"/oil.png",unit:"L",featured:false,sortOrder:0,packs:[{id:"p1",label:"1 L",sub:"",price:100.17,perUnit:"",stock:3},{id:"p2",label:"2 L",sub:"",price:190,perUnit:"",stock:0}]};
test("feed preserves exact price, stock, escapes XML and uses variant URLs",()=>{const xml=merchantFeed([p],"https://example.com");expect(xml).toContain("100.17 INR");expect(xml).toContain("out_of_stock");expect(xml).toContain("Oil &amp; seed");expect(xml).toContain("Pure &lt;seed&gt;");expect(xml).toContain("https://example.com/products/oil?pack=p2");expect(xml).toContain("product-1:p1");expect(xml).not.toContain("gtin");});
test("incomplete products are not emitted",()=>{expect(merchantFeed([{...p,image:""}],"https://example.com")).not.toContain("<item>");});
