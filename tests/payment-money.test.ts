import {test,expect} from "bun:test";
import {gatewayFeeBreakdown,parseRupees} from "../src/lib/server/payment-money";
test("gateway fee includes GST; no double deduction",()=>{
 expect(gatewayFeeBreakdown(100000,2360,360)).toEqual({feePaise:2360,feeTaxPaise:360,expectedNetPaise:97640});
 expect(gatewayFeeBreakdown(99900,2358,360).expectedNetPaise).toBe(97542);
});
test("invalid fee evidence and fractional paise rejected",()=>{
 for(const [fee,tax] of [[undefined,0],[10,11],[-1,0],[100001,0],[1.5,0]]) expect(()=>gatewayFeeBreakdown(100000,fee,tax)).toThrow();
 expect(parseRupees("976.40")).toBe(97640);
 expect(parseRupees("0.01")).toBe(1);
 for(const value of ["1.001","-1","NaN","1e3","99999999"]) expect(()=>parseRupees(value)).toThrow();
});
