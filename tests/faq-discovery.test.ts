import {test,expect} from "bun:test";
import {FAQS,searchFaqs} from "../src/lib/faq-data";
test("FAQ search retains source indexes, handles whitespace and matches answers",()=>{expect(searchFaqs("   ").length).toBe(FAQS.length);expect(searchFaqs("GANUGA pressing").map(f=>f.q)).toEqual(["What is traditional Ganuga oil pressing?"]);expect(searchFaqs("zzzz-no-match")).toEqual([]);for(const f of searchFaqs("product"))expect(FAQS[f.index].q).toBe(f.q);});
