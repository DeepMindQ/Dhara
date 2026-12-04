import {test,expect} from "bun:test";
import {captureMatches,rupeesToPaise,verifyHmac} from "../src/lib/server/razorpay";
import {createHmac} from "node:crypto";
test("captured payment must match exact order, payment, currency and amount",()=>{
  const expected={paymentId:"pay_test",orderId:"order_test",amountPaise:10500};
  const entity={id:"pay_test",order_id:"order_test",amount:10500,currency:"INR",status:"captured"};
  expect(captureMatches(entity,expected)).toBe(true);
  for(const patch of [{amount:10499},{currency:"USD"},{status:"authorized"},{order_id:"other"},{id:"other"}]) expect(captureMatches({...entity,...patch},expected)).toBe(false);
});
test("gateway conversion supports paise and rejects fractional paise",()=>{
  expect(rupeesToPaise(105)).toBe(10500);
  expect(rupeesToPaise(1.23)).toBe(123);
  for(const n of [0,-1,1.234,Infinity,Number.MAX_SAFE_INTEGER]) expect(()=>rupeesToPaise(n)).toThrow();
});
test("signature validation uses explicit fixtures without env mutation",()=>{
 const key="fixture-only",raw='{"event":"payment.captured"}';
 const sig=createHmac("sha256",key).update(raw).digest("hex");
 expect(verifyHmac(raw,sig,key)).toBe(true);
 expect(verifyHmac(raw+" ",sig,key)).toBe(false);
 expect(verifyHmac(raw,sig,undefined)).toBe(false);
});
