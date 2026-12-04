import {test,expect} from "bun:test";
import {printDocuments,type PrintOrder} from "../src/lib/server/print-documents";
import {isXpressbees,validAwb} from "../src/lib/tracking";
const order:PrintOrder={orderNo:"CI-1",customerName:"<script>bad</script>",phone:"9999999999",address:"CI Address",city:"Test",pincode:"500001",paymentMethod:"cod",status:"ready",total:100.17,courier:"Xpressbees",trackingNumber:null,items:[],payments:[]};
test("parcel labels are escaped, exact, printable before AWB",()=>{
 const result=printDocuments([order],"label","thermal",{name:"Dhara",address:"",phone:""});
 expect(result).toContain("4in 6in");expect(result).toContain("₹100.17");expect(result).toContain("Awaiting courier booking");expect(result).not.toContain("<script>");
});
test("courier tracking only uses fixed Xpressbees site",()=>{
 expect(isXpressbees("Xpress Bees")).toBe(true);expect(isXpressbees("https://bad.invalid")).toBe(false);expect(validAwb("123456789")).toBe(true);expect(validAwb("<script>")).toBe(false);
});
