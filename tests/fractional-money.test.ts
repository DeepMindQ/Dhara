import {test,expect} from "bun:test";
import {paise,sumPaise,proratedReturnPaise} from "../src/lib/money";
import {orderMoney} from "../src/lib/server/order-money";
test("fractional catalogue totals and discounts conserve paise",()=>{
 expect(sumPaise([0.1,0.2,1.23])).toBe(153);
 expect(orderMoney([{lineTotal:100.17,taxRate:5},{lineTotal:10.21,taxRate:5}],0.31,59).totalPaise).toBe(16907);
 expect(()=>paise(1.234)).toThrow();
});
test("sequential partial refunds conserve the final paisa",()=>{
 const a=proratedReturnPaise(1,3,0.01,0,0);
 const b=proratedReturnPaise(1,3,0.01,1,a/100);
 const c=proratedReturnPaise(1,3,0.01,2,(a+b)/100);
 expect(a+b+c).toBe(299);
});
