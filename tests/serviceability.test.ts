import {test,expect} from "bun:test";
import {isServiceablePin} from "../src/lib/server/serviceability";
test("production delivery requires approved PIN prefixes",()=>{
  expect(isServiceablePin("500001","",true)).toBe(false);
  expect(isServiceablePin("500001","500, 522001",true)).toBe(true);
  expect(isServiceablePin("522002","500, 522001",true)).toBe(false);
  expect(isServiceablePin("000000","",false)).toBe(false);
  expect(isServiceablePin("500001","",false)).toBe(true);
});
