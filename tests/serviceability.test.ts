import {test,expect} from "bun:test";
import {isServiceablePin,validDeliveryPolicy} from "../src/lib/server/serviceability";
test("production delivery requires approved PIN prefixes",()=>{
  expect(isServiceablePin("500001","",true)).toBe(false);
  expect(isServiceablePin("500001","500, 522001",true)).toBe(true);
  expect(isServiceablePin("522002","500, 522001",true)).toBe(false);
  expect(isServiceablePin("000000","",false)).toBe(false);
  expect(isServiceablePin("500001","",false)).toBe(true);
});

test("nationwide policy accepts Indian PIN format across regions without changing restricted defaults",()=>{
 for(const pin of ["500039","560001","400001","110001","600001","700001","781001","190001"]) {
  expect(isServiceablePin(pin,"ALL_INDIA",true)).toBe(true);
  expect(isServiceablePin(pin,"DISABLED",true)).toBe(false);
  expect(isServiceablePin(pin,"DISABLED",false)).toBe(false);
 }
 for(const pin of ["000000","12345","1234567","ABCDEF"," 500039","500039 ","-500039"])expect(isServiceablePin(pin,"ALL_INDIA",true)).toBe(false);
 expect(isServiceablePin("500039","",true)).toBe(false);
 expect(isServiceablePin("560001","500",true)).toBe(false);
 expect(isServiceablePin("500039","500",true)).toBe(true);
 for(const policy of ["ALL_INDIA","DISABLED","","500, 522001"])expect(validDeliveryPolicy(policy)).toBe(true);
 for(const policy of ["*","all_india","ALL_INDIA,500","DISABLED,500","50","000","500,"])expect(validDeliveryPolicy(policy)).toBe(false);
});
