// Smoke-test a built Node application without any real provider credentials.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
if (!/^postgresql:\/\/dhara_ci:dhara_ci@(?:127\.0\.0\.1|localhost):5432\/dhara_(?:ci|test)(?:\?schema=public)?$/.test(process.env.DATABASE_URL ?? "") ||
    process.env.RAZORPAY_KEY_SECRET || process.env.RESEND_API_KEY) {
  throw new Error("Smoke requires a disposable database and no provider credentials.");
}
const port = 3131;
const base = "http://127.0.0.1:" + port;
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(port)], {
  stdio: "inherit", env: { ...process.env, NODE_ENV: "production" }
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
  console.log("Smoke passed: storefront, account, admin shell, anonymous session rejection");
} finally {
  child.kill("SIGTERM");
}
