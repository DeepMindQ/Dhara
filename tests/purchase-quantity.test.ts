import {test,expect} from "bun:test";
import {remainingPackQuantity} from "../src/lib/purchase-quantity";
import type {Pack,CartItem} from "../src/lib/types";
test("quantity controls share pack stock and the 20-unit basket limit",()=>{const pack:Pack={id:"one",label:"1 L",sub:"1 L",perUnit:"",price:100,stock:3};const item:CartItem={key:"p:one",productId:"p",slug:"p",name:"P",image:"/logo.png",packId:"one",packLabel:"1 L",packSub:"",unitPrice:100,qty:2};expect(remainingPackQuantity("p",pack,[item],true)).toBe(1);expect(remainingPackQuantity("p",{...pack,stock:100},[item],true)).toBe(18);expect(remainingPackQuantity("p",{...pack,stock:undefined},[],true)).toBe(0);expect(remainingPackQuantity("p",{...pack,stock:1},[item],true)).toBe(0);});
