import {test,expect} from "bun:test";
import {orderMoney} from "../src/lib/server/order-money";
test("discount allocation conserves paise and tax is computed after discount",()=>{
 const m=orderMoney([{lineTotal:105,taxRate:5},{lineTotal:105,taxRate:5},{lineTotal:105,taxRate:5}],1,59);
 expect(m.items.map(x=>x.discountPaise)).toEqual([34,33,33]);
 expect(m.items.reduce((n,x)=>n+x.netPaise,0)).toBe(31400);
 expect(m.totalPaise).toBe(37300);
 expect(m.items.every(x=>x.taxPaise+x.taxablePaise===x.netPaise)).toBe(true);
 expect(orderMoney([{lineTotal:105,taxRate:5}],0,0).merchandiseTaxPaise).toBe(500);
});
test("invalid money and tax inputs are rejected",()=>{
 expect(()=>orderMoney([{lineTotal:100,taxRate:5}],101,0)).toThrow();
 expect(()=>orderMoney([{lineTotal:100,taxRate:-1}],0,0)).toThrow();
});
