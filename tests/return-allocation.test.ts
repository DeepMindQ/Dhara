import {test,expect} from "bun:test";
import {allocateReturn} from "../src/lib/server/return-allocation";
test("returns split across allocated batches without duplicating quantity",()=>{
 const items=[{id:"a",name:"Oil",packLabel:"1L",qty:2,qtyCancelled:0,qtyReturned:1,unitPrice:100},{id:"b",name:"Oil",packLabel:"1L",qty:3,qtyCancelled:0,qtyReturned:0,unitPrice:100}];
 expect(allocateReturn(items,[{name:"Oil",packLabel:"1L",qty:3}])).toEqual([{id:"a",qty:1,gross:100},{id:"b",qty:2,gross:200}]);
 expect(()=>allocateReturn(items,[{name:"Oil",packLabel:"1L",qty:5}])).toThrow();
 expect(()=>allocateReturn(items,[{name:"Oil",packLabel:"1L",qty:1},{name:"Oil",packLabel:"1L",qty:1}])).toThrow();
});
