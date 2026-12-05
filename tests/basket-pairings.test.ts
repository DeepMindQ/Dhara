import {test,expect} from "bun:test";
import {basketPairings} from "../src/lib/basket-pairings";
import {CATALOG} from "../src/lib/catalog";
import type {CartItem,Product} from "../src/lib/types";
const products:Product[]=CATALOG.map(p=>({...p,id:p.slug,packs:p.packs.map(pk=>({...pk,stock:4}))}));
const item:CartItem={key:"groundnut-oil:1l",productId:"groundnut-oil",slug:"groundnut-oil",name:"Groundnut Oil",image:"",packId:"1l",packLabel:"1 L",packSub:"1 L",unitPrice:100,qty:1};
test("basket pairings follow real collection membership and exclude existing products",()=>{const rows=basketPairings(products,[item],true);expect(rows.length).toBe(3);expect(rows[0].product.slug).toBe("sunflower-oil");expect(rows[1].product.slug).toBe("jaggery-powder");expect(rows.every(r=>r.product.id!==item.productId&&r.pack.stock===4)).toBe(true);expect(new Set(rows.map(r=>r.product.id)).size).toBe(rows.length);});
test("unavailable products and unrelated baskets are excluded",()=>{const unavailable=products.map(p=>({...p,packs:p.packs.map(pk=>({...pk,stock:0}))}));expect(basketPairings(unavailable,[item],true)).toEqual([]);expect(basketPairings(products,[{...item,productId:"not-in-collection"}],true)).toEqual([]);expect(basketPairings(products,[],true)).toEqual([]);});
