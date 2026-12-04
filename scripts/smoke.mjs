// Smoke-test a built Node application without any real provider credentials.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createHmac, randomUUID } from "node:crypto";
import sharp from "sharp";
if (!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL ?? "") ||
    process.env.RAZORPAY_KEY_SECRET || process.env.RESEND_API_KEY) {
  throw new Error("Smoke requires a disposable database and no provider credentials.");
}
const port = 3131;
const base = "http://127.0.0.1:" + port;
const db = new PrismaClient();
const ids = [];
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(port)], {
  stdio: "inherit", env: { ...process.env, NODE_ENV: "production", SITE_URL: base }
});
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("Server exited before becoming ready");
    try {
      const res = await fetch(base, { signal: AbortSignal.timeout(3000) });
      if (res.ok) { ready = true; break; }
    } catch {}
    await delay(500);
  }
  assert.ok(ready, "Production build did not serve storefront");
  for (const path of ["/account", "/admin"]) {
    const response = await fetch(base + path, { signal: AbortSignal.timeout(10000) });
    assert.ok(response.ok, path + " returned " + response.status);
  }
  const anonymous = await fetch(base + "/api/auth/me", { signal: AbortSignal.timeout(10000) });
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).user, null);
  const makeUser = async (role, isVerified) => {
    const user = await db.user.create({data:{name:"CI only",email:randomUUID()+"@example.invalid",passwordHash:"not-a-login-password",role,isVerified}});
    ids.push(user.id);
    const body = Buffer.from(JSON.stringify({uid:user.id,role,epoch:0,exp:Date.now()+60000})).toString("base64url");
    const sig = createHmac("sha256",process.env.SESSION_SECRET).update(body).digest("base64url");
    return {user,cookie:"__Host-dhara_session="+body+"."+sig};
  };
  const a=await makeUser("CUSTOMER",true), b=await makeUser("CUSTOMER",true), pending=await makeUser("CUSTOMER",false), staff=await makeUser("SUPER_ADMIN",true);
  const request=(path, actor, method="GET", body, origin)=>fetch(base+path,{method,headers:{...(actor?{cookie:actor.cookie}:{}),...(body?{"content-type":"application/json"}:{}),...(origin?{origin}: {})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await request("/api/auth/me",pending)).status,401);
  assert.equal((await request("/api/admin/orders",staff)).status,401);
  const enrollment=await request("/api/auth/me",staff);
  assert.equal(enrollment.status,200);
  assert.equal((await enrollment.json()).requiresMfaEnrollment,true);
  assert.equal((await request("/api/account/twofactor?action=setup",staff,"POST",{})).status,200);
  assert.equal((await request("/api/account/twofactor?action=disable",staff,"POST",{code:"000000"})).status,403);
  const img=await sharp({create:{width:2,height:2,channels:3,background:"white"}}).png().toBuffer();
  const photo="data:image/png;base64,"+img.toString("base64");
  const rejected=await request("/api/uploads",a,"POST",{purpose:"returns",photo},"https://foreign.example.invalid");
  assert.equal(rejected.status,403);
  const uploaded=await request("/api/uploads",a,"POST",{purpose:"returns",photo});
  assert.equal(uploaded.status,201);
  const {url}=await uploaded.json();
  const own=await request(url,a); assert.equal(own.status,200); assert.equal(own.headers.get("cache-control"),"private, no-store");
  assert.equal((await request(url,b)).status,404);
  assert.equal((await request(url,null)).status,401);
  assert.equal((await request("/api/auth/logout",a,"POST")).status,200);
  assert.equal((await request("/api/auth/me",a)).status,401);
  console.log("Smoke passed: storefront, account, admin shell, unverified rejection, MFA enrollment gating, private image isolation, cross-origin rejection and session revocation");
} finally {
  child.kill("SIGTERM");
  await db.user.deleteMany({where:{id:{in:ids}}});
  await db.$disconnect();
}
