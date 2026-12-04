import {test,expect} from "bun:test";
import {contribution} from "../src/lib/server/profitability";
const complete={grossPaise:100000,refundPaise:10000,itemCostPaise:45000,replacementCostPaise:5000,feePaise:2360,courierPaise:8000,packagingPaise:2000,otherPaise:0,taxPaise:4000};
test("contribution conserves integer paise and accounts for replacement/refund",()=>{
 const r=contribution(complete);expect(r.beforeTax).toBe(27640);expect(r.afterOutputTax).toBe(23640);
});
test("unknown costs do not become zero profit",()=>{
 expect(contribution({...complete,itemCostPaise:null}).beforeTax).toBeNull();
 expect(contribution({...complete,taxPaise:null}).afterOutputTax).toBeNull();
 expect(contribution({...complete,courierPaise:0}).missing).toEqual([]);
});
