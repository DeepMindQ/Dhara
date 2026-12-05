import {test,expect} from "bun:test";
import {parseBatchDate} from "../src/lib/batch-dates";
test("batch dates reject impossible calendar dates rather than normalising them",()=>{
 for(const value of ["2026-02-29","2020-02-30","2027-04-31","2027-13-01","2027-01-00","2027-02-30T12:00:00Z","12/31/2027","2027-01-01T00:00:00"])expect(parseBatchDate(value)).toBeNull();
 expect(parseBatchDate("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
 expect(parseBatchDate("2027-01-01T12:30:00.000Z")?.toISOString()).toBe("2027-01-01T12:30:00.000Z");
});
