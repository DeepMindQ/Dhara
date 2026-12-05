import {test,expect} from "bun:test";
import {shippingForPolicy,sameCheckoutPolicy,buyerCancelEligible} from "../src/lib/checkout-policy";
const policy={shippingFee:59,freeShippingThreshold:999,codEnabled:true,deliveryPinPrefixes:"ALL_INDIA",deliverySlaDays:5,minShelfLifeDays:14};
test("shipping threshold exact boundary",()=>{
 expect(shippingForPolicy(0,policy)).toBe(0);
 expect(shippingForPolicy(998.99,policy)).toBe(59);
 expect(shippingForPolicy(999,policy)).toBe(0);
 expect(shippingForPolicy(999.01,policy)).toBe(0);
});
test("all relevant delivery policy changes invalidate checkout snapshot",()=>{
 expect(sameCheckoutPolicy(policy,{...policy})).toBe(true);
 for(const patch of [{shippingFee:79},{freeShippingThreshold:1000},{codEnabled:false},{deliveryPinPrefixes:"DISABLED"},{deliverySlaDays:7},{minShelfLifeDays:21}])expect(sameCheckoutPolicy(policy,{...policy,...patch})).toBe(false);
});
test("buyer cancellation allowed before dispatch, including packed ready orders",()=>{
 for(const s of ["placed","confirmed","processing","ready","payment_pending"])expect(buyerCancelEligible(s)).toBe(true);
 for(const s of ["shipped","out_for_delivery","delivered","cancelled","returned","payment_failed","unknown"])expect(buyerCancelEligible(s)).toBe(false);
});
