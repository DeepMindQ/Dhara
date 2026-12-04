import {test,expect} from "bun:test";
import {reportWorkbook} from "../src/lib/server/xlsx";
test("native XLSX stores numbers and untrusted text safely",()=>{
 const b=reportWorkbook(["name","amount"],[{name:"=HYPERLINK(\"x\")<&",amount:100.17}],[["Scope","CI"]]);
 expect(b.readUInt32LE(0)).toBe(0x04034b50);expect(b.readUInt32LE(b.length-22)).toBe(0x06054b50);
 const x=b.toString("utf8");expect(x).toContain("xl/worksheets/sheet2.xml");expect(x).toContain("<v>100.17</v>");expect(x).toContain("=HYPERLINK");expect(x).toContain("&lt;&amp;");expect(x).not.toContain("<f>");
});
