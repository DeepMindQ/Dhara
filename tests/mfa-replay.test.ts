import { test,expect } from "bun:test";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { consumeLoginTotp, encryptSecret, generateTotpSecret, totpCode } from "../src/lib/server/totp";
test("a valid TOTP login code can be consumed only once across concurrent requests",async()=>{
  if (!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL ?? "")) throw Error("Local test DB required");
  const secret=generateTotpSecret(), encrypted=encryptSecret(secret);
  const row=await db.user.create({data:{name:"CI test",email:randomUUID()+"@example.invalid",passwordHash:"test",role:"FINANCE",totpEnabled:true,totpSecret:encrypted}});
  try {
    const code=totpCode(secret);
    const results=await Promise.all(Array.from({length:8},()=>consumeLoginTotp(row.id,encrypted,row.sessionEpoch,code)));
    expect(results.filter(Boolean)).toHaveLength(1);
  } finally { await db.user.delete({where:{id:row.id}}); }
});
