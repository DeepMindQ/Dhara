import {test,expect} from "bun:test";
import {basketEvidence} from "../src/lib/basket-evidence";
import type {Product} from "../src/lib/types";
import type {PublicBundle} from "../src/lib/server/bundle-commerce";
const product={id:"p",packs:[{id:"a",price:100.17,stock:6},{id:"b",price:50,stock:9}]} as Product;
const bundle:PublicBundle={id:"b",name:"Bundle",description:"",image:"",price:140,available:6,individualPrice:150.17,components:[{productId:"p",packId:"a",qty:1,name:"A",image:""},{productId:"p",packId:"b",qty:1,name:"B",image:""}]};
test("bundle and individual units share stock, prices and per-pack limits",()=>{const result=basketEvidence([{productId:"bundle:b",packId:"bundle",qty:6},{productId:"p",packId:"a",qty:1}],[product],[bundle]);expect(result[0].maxQty).toBe(5);expect(result[1].maxQty).toBe(0);expect(result.every(r=>r.reason)).toBe(true);expect(result[1].price).toBe(100.17);});
test("removed packs and unpublished bundles are unavailable",()=>{const result=basketEvidence([{productId:"p",packId:"deleted",qty:1},{productId:"bundle:b",packId:"bundle",qty:1}],[product],[]);expect(result.every(r=>r.price===null&&r.maxQty===0&&r.reason)).toBe(true);});
