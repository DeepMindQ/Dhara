import {test,expect} from "bun:test";
import {withinReturnWindow,canRequestReturn,fullyReturned} from "../src/lib/return-policy";
test("return window uses configured days and rejects future or missing delivery evidence",()=>{
 const now=Date.UTC(2026,11,6),at=(days:number)=>new Date(now-days*86400000);
 expect(withinReturnWindow("delivered",at(7),7,true,now)).toBe(true);
 expect(withinReturnWindow("delivered",new Date(+at(7)-1),7,true,now)).toBe(false);
 expect(withinReturnWindow("delivered",at(10),14,true,now)).toBe(true);
 expect(withinReturnWindow("delivered",at(-1),14,true,now)).toBe(false);
 expect(withinReturnWindow("delivered",null,7,true,now)).toBe(false);
 expect(withinReturnWindow("shipped",at(1),7,true,now)).toBe(false);
 const order={status:"delivered",deliveredAt:at(2),items:[{qty:2,qtyCancelled:0,qtyReturned:1}],returnRequests:[] as {status:string}[]};
 expect(canRequestReturn(order,7,true,now)).toBe(true);
 expect(canRequestReturn({...order,returnRequests:[{status:"approved"}]},7,true,now)).toBe(false);
 expect(canRequestReturn({...order,items:[{qty:2,qtyCancelled:0,qtyReturned:2}]},7,true,now)).toBe(false);
});
test("replacement does not count as completed refund return",()=>{
 const items=[{id:"a",qty:2,qtyCancelled:0}],row=(type:string,qty:number)=>({type,allocationSnapshot:JSON.stringify([{id:"a",qty}])});
 expect(fullyReturned(items,[row("replacement",1),row("return",1)])).toBe(false);
 expect(fullyReturned(items,[row("return",1),row("return",1)])).toBe(true);
 expect(fullyReturned(items,[row("return",3)])).toBe(false);
 expect(fullyReturned(items,[{type:"return",allocationSnapshot:null}])).toBe(false);
 expect(fullyReturned(items,[{type:"return",allocationSnapshot:"invalid"}])).toBe(false);
});
