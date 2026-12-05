import { describe, expect, test } from "bun:test";
import { commercialSecurityRequired, configuredPreviewOrigin, requestOriginAllowed, boundedRequestText } from "../src/lib/request-security";

describe("commercial host security", () => {
  test("APP_ENV production enforces production policy even in a development runtime", () => {
    expect(commercialSecurityRequired({NODE_ENV:"development",APP_ENV:"production"})).toBe(true);
    expect(commercialSecurityRequired({NODE_ENV:"production",APP_ENV:"staging"})).toBe(true);
    expect(commercialSecurityRequired({NODE_ENV:"development",APP_ENV:"development"})).toBe(false);
  });
  test("preview origin is exact, HTTPS-only, and disabled when indexing is enabled", () => {
    const preview="https://merchant.preview.c40.airoapp.ai";
    expect(configuredPreviewOrigin(preview,"false")).toBe(preview);
    expect(configuredPreviewOrigin(preview+"/","false")).toBe(preview);
    for(const invalid of ["http://merchant.example","https://*.example.com","https://merchant.example/path","https://merchant.example?q=1","https://user:pass@merchant.example","https://merchant.example#x"]) {
      // URL permits a literal asterisk hostname, but the exact origin cannot be
      // sent by a normal browser; explicitly reject it below.
      expect(configuredPreviewOrigin(invalid,"false")).toBeUndefined();
    }
    expect(configuredPreviewOrigin(preview,"true")).toBeUndefined();
  });
  test("private preview and canonical domain accepted without trusting arbitrary hosts", () => {
    const preview="https://merchant.preview.c40.airoapp.ai";
    const base={origin:preview,fetchSite:"same-origin",host:"merchant.preview.c40.airoapp.ai",siteUrl:"https://dharanatural.com",previewOrigin:preview,production:true};
    expect(requestOriginAllowed(base)).toBe(true);
    expect(requestOriginAllowed({...base,origin:base.siteUrl})).toBe(true);
    expect(requestOriginAllowed({...base,origin:preview+".evil.example"})).toBe(false);
    expect(requestOriginAllowed({...base,origin:"http://evil.example",host:"evil.example"})).toBe(false);
    expect(requestOriginAllowed({...base,origin:"null"})).toBe(false);
    expect(requestOriginAllowed({...base,fetchSite:"cross-site"})).toBe(false);
    expect(requestOriginAllowed({...base,origin:null,fetchSite:null})).toBe(true);
    expect(requestOriginAllowed({...base,origin:preview,previewOrigin:undefined})).toBe(false);
    expect(requestOriginAllowed({...base,production:false,origin:"http://localhost:3000",host:"localhost:3000"})).toBe(true);
  });
});

test("bounded measurement request rejects oversized actual UTF-8 bytes, even without length header",async()=>{const request=(body:string)=>new Request("https://example.com/api",{method:"POST",body});expect(await boundedRequestText(request("abc"),3)).toBe("abc");expect(await boundedRequestText(request("éé"),3)).toBeNull();expect(await boundedRequestText(request("12345"),4)).toBeNull();expect(await boundedRequestText(new Request("https://example.com/api",{method:"POST",headers:{"content-length":"9"},body:"a"}),4)).toBeNull();});
