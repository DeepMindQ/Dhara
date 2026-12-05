import {test,expect} from "bun:test";
import {dailyStoreHours} from "../src/lib/store-hours";
const h="Monday – Sunday, 9:00 AM – 10:00 PM";
test("opening hours follow IST, never browser timezone",()=>{expect(dailyStoreHours(h,new Date("2026-12-05T03:29:59Z"))).toBe(false);expect(dailyStoreHours(h,new Date("2026-12-05T03:30:00Z"))).toBe(true);expect(dailyStoreHours(h,new Date("2026-12-05T16:29:59Z"))).toBe(true);expect(dailyStoreHours(h,new Date("2026-12-05T16:30:00Z"))).toBe(false);expect(dailyStoreHours("Special holiday hours",new Date())).toBeNull();});
