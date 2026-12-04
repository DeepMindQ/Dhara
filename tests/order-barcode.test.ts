import {test,expect} from "bun:test";
import {code39Bars,orderBarcode} from "../src/lib/server/order-barcode";
test("internal Code39 has start/stop, quiet zones and valid bars",()=>{
 const result=code39Bars("DHN-123AB")!;
 expect(result.bars.length).toBe(55);
 expect(result.bars[0].x).toBe(10);
 expect(result.width-(result.bars.at(-1)!.x+result.bars.at(-1)!.width)).toBe(10);
 expect(result.bars.every(b=>b.width===1||b.width===3)).toBe(true);
 expect(orderBarcode("DHN-123AB")).toContain("Internal order reference");
 expect(orderBarcode("<script>")).toBe("");
});
