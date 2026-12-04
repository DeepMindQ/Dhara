import { test, expect } from "bun:test";
import { attachmentAccess, attachmentId, sanitizePhoto } from "../src/lib/server/attachments";
import sharp from "sharp";
test("attachment references reject external and malformed URLs",()=>{
  expect(attachmentId("https://example.invalid/a.png")).toBeNull();
  expect(attachmentId("/api/uploads?id=../../etc/passwd")).toBeNull();
  expect(attachmentId("/api/uploads?id=c123456789012345678901234")).toBe("c123456789012345678901234");
});
test("private file access is owner or module-authorized staff",()=>{
  expect(attachmentAccess({id:"a",role:"CUSTOMER"},"a","returns")).toBe(true);
  expect(attachmentAccess({id:"b",role:"CUSTOMER"},"a","returns")).toBe(false);
  expect(attachmentAccess({id:"b",role:"SUPPORT"},"a","returns")).toBe(true);
});
test("image sanitization decodes and strips metadata; rejects fake images",async()=>{
  const png=await sharp({create:{width:2,height:2,channels:3,background:"white"}}).png().toBuffer();
  const output=await sanitizePhoto("data:image/png;base64,"+png.toString("base64"));
  expect((await sharp(output).metadata()).format).toBe("webp");
  await expect(sanitizePhoto("data:image/png;base64,aGVsbG8=")).rejects.toThrow();
});
