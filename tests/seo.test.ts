import {describe,expect,test} from "bun:test";
import {indexingAllowed} from "../src/lib/seo";
describe("SEO indexing safety",()=>{
 const approved={APP_ENV:"production",SITE_URL:"https://dharanatural.com",SEO_INDEXING_ENABLED:"true"};
 test("only explicitly approved HTTPS production can index",()=>{expect(indexingAllowed(approved)).toBe(true);expect(indexingAllowed({...approved,SEO_INDEXING_ENABLED:"false"})).toBe(false);expect(indexingAllowed({...approved,APP_ENV:"staging"})).toBe(false);expect(indexingAllowed({...approved,PAGES_EXPORT:"1"})).toBe(false);expect(indexingAllowed({...approved,PREVIEW_ORIGIN:"https://preview.example.com"})).toBe(false);});
 test("rejects invalid and preview URLs",()=>{for(const SITE_URL of ["http://localhost:3000","https://deepmindq.github.io/Dhara","https://example.com/path","invalid","https://example.com/?preview=1","https://hiqt3mntxo.preview.c40.airoapp.ai","https://preview.vercel.app","https://github.io"])expect(indexingAllowed({...approved,SITE_URL})).toBe(false);});
});
