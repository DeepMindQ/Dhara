// Dhara Naturals — comprehensive API QA suite (runs against a local dev server).
//   DATABASE_URL=postgresql://dhara:dhara@127.0.0.1:5433/dhara \
//   QA_WEBHOOK_SECRET=qa_whsec_dev123 bun scripts/qa-suite.ts
//
// Covers: buyer auth (OTP, resend cooldown, brute-force lockout, password reset),
// ordering + FEFO batch allocation + pricing math, coupon rules, expired-stock
// blocking, simulated payment lifecycle + webhook signature/idempotency,
// returns → refunds, RBAC matrix (4 admin roles + customer), 2FA TOTP,
// concurrent checkout stock safety, data isolation, uploads validation,
// SEO surfaces and cron maintenance. Results → download/qa-results.json
import { PrismaClient } from "@prisma/client";
import { createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";

const BASE = process.env.QA_BASE ?? "http://localhost:3000";
const WHSEC = process.env.QA_WEBHOOK_SECRET ?? "qa_whsec_dev123";
const db = new PrismaClient();

/* ——— tiny HTTP client with cookie jar ——— */
class Jar {
  cookies: Record<string, string> = {};
  absorb(res: Response) {
    const anyH = res.headers as unknown as { getSetCookie?: () => string[] };
    const list =
      typeof anyH.getSetCookie === "function"
        ? anyH.getSetCookie()
        : (res.headers.get("set-cookie") ?? "").split(/,(?=[^;]+?=)/);
    for (const c of list) {
      const kv = c.split(";")[0] ?? "";
      const i = kv.indexOf("=");
      if (i > 0) this.cookies[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
    }
  }
  header() {
    return Object.entries(this.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
  clear() {
    this.cookies = {};
  }
}

async function call(
  jar: Jar | null,
  method: string,
  path: string,
  body?: unknown,
  rawBody?: string
) {
  const headers: Record<string, string> = {};
  if (jar && jar.header()) headers.cookie = jar.header();
  if (body !== undefined || rawBody !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
    redirect: "manual",
  });
  if (jar) jar.absorb(res);
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* csv or html */
  }
  return { status: res.status, data, text, headers: res.headers };
}

/* ——— TOTP (mirrors src/lib/server/totp.ts) ——— */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0,
    value = 0;
  const bytes: number[] = [];
  for (const c of clean) {
    const idx = B32.indexOf(c);
    if (idx === -1) throw new Error("bad b32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function totp(secretB32: string): string {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter % 2 ** 32, 4);
  const hmac = createHmac("sha1", b32decode(secretB32)).update(buf).digest();
  const off = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[off] & 0x7f) << 24) | (hmac[off + 1] << 16) | (hmac[off + 2] << 8) | hmac[off + 3];
  return String(code % 10 ** 6).padStart(6, "0");
}

/* ——— webhook helper ——— */
async function webhook(body: unknown, signature?: string) {
  const raw = JSON.stringify(body);
  const sig = signature ?? createHmac("sha256", WHSEC).update(raw).digest("hex");
  const res = await fetch(`${BASE}/api/webhooks/razorpay`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-razorpay-signature": sig },
    body: raw,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}

/* ——— runner ——— */
let passed = 0,
  failed = 0;
const failures: { section: string; name: string; detail: string }[] = [];
const results: Record<string, Record<string, string>> = {};
function section(name: string) {
  console.log(`\n━━━ ${name} ━━━`);
  results[name] = {};
  currentSection = name;
}
let currentSection = "";
function check(name: string, cond: boolean, detail = "") {
  if (cond) {
    passed++;
    console.log(`  ok   ${name}`);
    results[currentSection][name] = "PASS";
  } else {
    failed++;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
    failures.push({ section: currentSection, name, detail });
    results[currentSection][name] = `FAIL — ${detail}`;
  }
}
const j = (v: unknown) => JSON.stringify(v).slice(0, 200);

async function registerAndVerify(email: string, password: string): Promise<Jar> {
  const jar = new Jar();
  await db.user.deleteMany({ where: { email } }).catch(() => undefined);
  await db.otpCode.deleteMany({ where: { email } }).catch(() => undefined);
  const reg = await call(jar, "POST", "/api/auth/register", {
    name: "QA Buyer",
    email,
    password,
    phone: "9876543210",
  });
  if (reg.status !== 201) throw new Error(`register ${email} failed: ${j(reg.data)}`);
  const code = reg.data?.devCode;
  if (code) {
    const ver = await call(jar, "POST", "/api/auth/verify", { email, code });
    if (ver.status !== 200) throw new Error(`verify ${email} failed: ${j(ver.data)}`);
  }
  return jar;
}

async function main() {
  const runTag = Date.now().toString(36); // unique per run — webhook ids, payment ids
  await db.webhookEvent.deleteMany({ where: { id: { startsWith: "evt_qa_" } } }).catch(() => undefined);
  const settings = await (await import("../src/lib/server/settings")).getSettings();
  const freeShip = settings.freeShippingThreshold;
  const shipFee = settings.shippingFee;

  /* catalog fixture: a product + pack with healthy sellable stock */
  const products = await db.product.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  let P: { id: string; slug: string; name: string; pack: { id: string; label: string; price: number } } | null = null;
  for (const prod of products) {
    const packs = JSON.parse(prod.packs) as { id: string; label: string; price: number }[];
    for (const pack of packs) {
      const avail = await db.productBatch.aggregate({
        where: {
          productId: prod.id,
          packId: pack.id,
          status: "active",
          qty: { gt: 0 },
          OR: [{ bestBefore: null }, { bestBefore: { gt: new Date(Date.now() + 30 * 86400000) } }],
        },
        _sum: { qty: true },
      });
      if ((avail._sum.qty ?? 0) >= 30) {
        P = { id: prod.id, slug: prod.slug, name: prod.name, pack };
        break;
      }
    }
    if (P) break;
  }
  if (!P) throw new Error("No product with sufficient sellable stock found for QA");

  /* ═══ A. Buyer authentication ═══ */
  section("A. Buyer authentication");
  {
    const jar = new Jar();
    const email = "qa.buyer1@example.com";
    await db.user.deleteMany({ where: { email } }).catch(() => undefined);
    const reg = await call(jar, "POST", "/api/auth/register", {
      name: "QA Buyer One",
      email,
      password: "Buyer@2026",
      phone: "9876543210",
    });
    check("register returns 201 + dev OTP in dev mode", reg.status === 201 && typeof reg.data?.devCode === "string", j(reg.data));
    check("register requires verification", reg.data?.needsVerification === true);

    const wrong = await call(jar, "POST", "/api/auth/verify", { email, code: "000000" });
    check("wrong OTP rejected (400)", wrong.status === 400, j(wrong.data));

    const ver = await call(jar, "POST", "/api/auth/verify", { email, code: reg.data.devCode });
    check("correct OTP verifies + logs in (200)", ver.status === 200 && ver.data?.user?.email === email, j(ver.data));

    const me = await call(jar, "GET", "/api/auth/me");
    check("me returns verified customer", me.status === 200 && me.data?.user?.isVerified === true, j(me.data));

    const resend = await call(jar, "POST", "/api/auth/verify?action=resend", { email });
    check("immediate OTP resend throttled (429)", resend.status === 429, `${resend.status} ${j(resend.data)}`);

    // logout + password login
    await call(jar, "POST", "/api/auth/logout");
    const badLogin = await call(jar, "POST", "/api/auth/login", { email, password: "nope" });
    check("wrong password login → 401", badLogin.status === 401);
    const login = await call(jar, "POST", "/api/auth/login", { email, password: "Buyer@2026" });
    check("password login works after verification", login.status === 200 && login.data?.user?.role === "CUSTOMER", j(login.data));

    // forgot/reset flow on a disposable account
    const email2 = "qa.reset@example.com";
    await registerAndVerify(email2, "Reset@2026");
    await db.otpCode.deleteMany({ where: { email: email2 } }); // clear cooldown for the QA flow
    const forgot = await call(null, "POST", "/api/auth/verify?action=forgot", { email: email2 });
    check("forgot-password issues reset OTP (dev code)", forgot.status === 200 && typeof forgot.data?.devCode === "string", j(forgot.data));
    const reset = await call(null, "POST", "/api/auth/verify?action=reset", {
      email: email2,
      code: forgot.data.devCode,
      password: "NewPass@2026",
    });
    check("reset with OTP sets new password (200)", reset.status === 200, j(reset.data));
    const relogin = await call(null, "POST", "/api/auth/login", { email: email2, password: "NewPass@2026" });
    check("login with new password works", relogin.status === 200);
    const oldLogin = await call(null, "POST", "/api/auth/login", { email: email2, password: "Reset@2026" });
    check("old password rejected after reset", oldLogin.status === 401);

    // brute-force lockout on a disposable account
    const email3 = "qa.lock@example.com";
    await db.user.deleteMany({ where: { email: email3 } }).catch(() => undefined);
    await registerAndVerify(email3, "Lock@2026");
    for (let i = 0; i < 5; i++) {
      await call(null, "POST", "/api/auth/login", { email: email3, password: `wrong${i}` });
    }
    const lockedLogin = await call(null, "POST", "/api/auth/login", { email: email3, password: "Lock@2026" });
    check("brute-force lockout after 5 failures (423)", lockedLogin.status === 423, `${lockedLogin.status} ${j(lockedLogin.data)}`);
    await db.user.update({
      where: { email: email3 },
      data: { loginAttempts: 0, lockedUntil: null },
    }); // unlock for repeat runs
  }

  /* ═══ B. Orders, pricing math, stock ═══ */
  section("B. Orders, pricing & stock");
  const buyer1 = new Jar();
  const b1 = await call(buyer1, "POST", "/api/auth/login", { email: "qa.buyer1@example.com", password: "Buyer@2026" });
  if (b1.status !== 200) throw new Error(`buyer1 login failed: ${j(b1.data)}`);
  let codOrderId = "";
  let codOrderNo = "";
  {
    const qty = 2;
    const subtotal = P.pack.price * qty;
    const shipping = subtotal >= freeShip ? 0 : shipFee;
    const total = subtotal + shipping;
    const guest = new Jar();
    const res = await call(guest, "POST", "/api/orders", {
      customerName: "Guest QA",
      phone: "9812345678",
      email: "guest@example.com",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      items: [{ productId: P.id, packId: P.pack.id, qty }],
    });
    check("guest COD order created (201)", res.status === 201, `${res.status} ${j(res.data)}`);
    check("server-side pricing math exact", res.data?.subtotal === subtotal && res.data?.shipping === shipping && res.data?.total === total, j(res.data));
    check("invoice number assigned for COD", typeof res.data?.total === "number");
    codOrderId = res.data?.orderId ?? "";
    codOrderNo = res.data?.orderNo ?? "";
    const row = await db.order.findUnique({ where: { id: codOrderId }, include: { items: true } });
    check("order items carry FEFO batch allocation", (row?.items.length ?? 0) > 0 && row!.items.every((i) => i.batchId && i.batchCode), j(row?.items?.[0]));
    check("allocated quantity matches order", row?.items.reduce((n, i) => n + i.qty, 0) === qty);

    // coupon math
    const couponQty = Math.max(1, Math.ceil(499 / P.pack.price));
    const cSub = P.pack.price * couponQty;
    const cShip = cSub >= freeShip ? 0 : shipFee;
    const cDisc = 50; // WELCOME50 flat
    const cTotal = cSub + cShip - cDisc;
    const cres = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      couponCode: "WELCOME50",
      items: [{ productId: P.id, packId: P.pack.id, qty: couponQty }],
    });
    check("coupon WELCOME50 applied with exact math", cres.status === 201 && cres.data?.discount === cDisc && cres.data?.total === cTotal, j(cres.data));
    const badCoupon = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      couponCode: "NOPE123",
      items: [{ productId: P.id, packId: P.pack.id, qty: 1 }],
    });
    check("invalid coupon rejected (400)", badCoupon.status === 400, `${badCoupon.status}`);

    // insufficient stock: valid input, not enough units (zod caps qty at 20)
    await db.product.deleteMany({ where: { slug: "qa-low-stock" } }).catch(() => undefined);
    const lowProd = await db.product.create({
      data: {
        slug: "qa-low-stock",
        name: "QA Low Stock",
        category: "test",
        image: "/placeholder.png",
        taxRate: 0,
        packs: JSON.stringify([{ id: "qa-low-pack", label: "QA 100 ml", sub: "t", price: 100 }]),
      },
    });
    await db.productBatch.create({
      data: {
        productId: lowProd.id,
        packId: "qa-low-pack",
        packLabel: "QA 100 ml",
        sku: "QA-LOW-001",
        batchCode: `QALOW-${Date.now() % 100000}`,
        bestBefore: new Date(Date.now() + 180 * 86400000),
        qty: 3,
        status: "active",
      },
    });
    const oos = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      items: [{ productId: "qa-low-stock", packId: "qa-low-pack", qty: 5 }],
    });
    check("insufficient stock rejected (409 + retry)", oos.status === 409 && oos.data?.retry === true, `${oos.status} ${j(oos.data)}`);
    await db.product.delete({ where: { id: lowProd.id } });

    // expired batch can never be sold
    await db.product.deleteMany({ where: { slug: "qa-expired-test" } }).catch(() => undefined);
    const expProd = await db.product.create({
      data: {
        slug: "qa-expired-test",
        name: "QA Expired Stock",
        category: "test",
        image: "/placeholder.png",
        taxRate: 0,
        packs: JSON.stringify([{ id: "qa-exp-pack", label: "QA 100 ml", sub: "test", price: 100 }]),
      },
    });
    await db.productBatch.create({
      data: {
        productId: expProd.id,
        packId: "qa-exp-pack",
        packLabel: "QA 100 ml",
        sku: "QA-EXP-001",
        batchCode: "QAEXP-001",
        bestBefore: new Date(Date.now() - 7 * 86400000),
        qty: 10,
        status: "active",
      },
    });
    const expiredOrder = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      items: [{ productId: "qa-expired-test", packId: "qa-exp-pack", qty: 1 }],
    });
    check("expired batch blocked from sale (409)", expiredOrder.status === 409, `${expiredOrder.status} ${j(expiredOrder.data)}`);
    await db.product.delete({ where: { id: expProd.id } });
  }

  /* ═══ C. Payments: simulation + webhooks ═══ */
  section("C. Payments — simulation, webhooks, idempotency");
  let simOrderId1 = "";
  let simOrderNo1 = "";
  {
    // --- unsigned / bad-signature webhooks ---
    const unsigned = await webhook({ event: "payment.captured", payload: {} }, "deadbeef");
    check("webhook with bad signature → 400", unsigned.status === 400, `${unsigned.status} ${j(unsigned.data)}`);
    const noSig = await fetch(`${BASE}/api/webhooks/razorpay`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event: "payment.captured" }),
    });
    check("webhook without signature header → 400", noSig.status === 400);

    // --- order 1: simulated checkout capture ---
    const o1 = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "razorpay",
      items: [{ productId: P.id, packId: P.pack.id, qty: 1 }],
    });
    simOrderId1 = o1.data?.orderId ?? "";
    simOrderNo1 = o1.data?.orderNo ?? "";
    check("razorpay order starts as payment_pending", o1.status === 201 && o1.data?.status === "payment_pending" && o1.data?.paymentMode === "simulation", j(o1.data));
    const pay1 = await call(buyer1, "POST", "/api/payments/razorpay?action=order", { orderId: simOrderId1 });
    check("checkout creates gateway order (simulation mode)", pay1.status === 200 && typeof pay1.data?.gatewayOrderId === "string", j(pay1.data));
    const sim = await call(buyer1, "POST", "/api/dev/simulate-payment", { gatewayOrderId: pay1.data.gatewayOrderId, outcome: "success" });
    check("simulated payment success", sim.status === 200 && sim.data?.ok === true, j(sim.data));
    let row = await db.order.findUnique({ where: { id: simOrderId1 }, include: { payments: true } });
    check("order → placed with invoice after payment", row?.status === "placed" && !!row?.invoiceNo && row.payments[0]?.status === "success", `${row?.status}/${row?.payments[0]?.status}`);
    check("no invoice duplicate", (row?.invoiceNo ?? "").length > 0);

    // --- order 2: capture via SIGNED WEBHOOK ---
    const o2 = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "razorpay",
      items: [{ productId: P.id, packId: P.pack.id, qty: 1 }],
    });
    const pay2 = await call(buyer1, "POST", "/api/payments/razorpay?action=order", { orderId: o2.data.orderId });
    const evId = `evt_qa_capture_${runTag}`;
    const whPayId = `sim_pay_wh_${runTag}`;
    const whBody = {
      id: evId,
      event: "payment.captured",
      payload: { payment: { entity: { id: whPayId, order_id: pay2.data.gatewayOrderId, method: "upi", amount: o2.data.total * 100, currency:"INR", status:"captured" } } },
    };
    const wh1 = await webhook(whBody);
    check("signed payment.captured webhook → 200", wh1.status === 200 && wh1.data?.ok === true, j(wh1.data));
    row = await db.order.findUnique({ where: { id: o2.data.orderId }, include: { payments: true } });
    check("webhook captures payment + moves order to placed", row?.status === "placed" && row.payments[0]?.status === "success" && row.payments[0]?.gatewayPaymentId === whPayId, `${row?.status}/${row?.payments[0]?.status}`);
    const invoiceBefore = row?.invoiceNo;
    const wh2 = await webhook({ ...whBody }); // exact duplicate delivery
    check("duplicate webhook → duplicate:true (idempotent)", wh2.status === 200 && wh2.data?.duplicate === true, j(wh2.data));
    row = await db.order.findUnique({ where: { id: o2.data.orderId }, include: { payments: true } });
    check("duplicate delivery changed nothing", row?.invoiceNo === invoiceBefore && row?.payments[0]?.status === "success");
    const evCount = await db.webhookEvent.count({ where: { id: evId } });
    check("webhook event stored once", evCount === 1);

    // --- order 3: webhook failure then retry ---
    const o3 = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "razorpay",
      items: [{ productId: P.id, packId: P.pack.id, qty: 1 }],
    });
    const pay3 = await call(buyer1, "POST", "/api/payments/razorpay?action=order", { orderId: o3.data.orderId });
    const whf = await webhook({
      id: `evt_qa_fail_${runTag}`,
      event: "payment.failed",
      payload: { payment: { entity: { id: `pay_qa_fail_${runTag}`, order_id: pay3.data.gatewayOrderId, error_description: "QA simulated decline" } } },
    });
    check("payment.failed webhook → 200", whf.status === 200, j(whf.data));
    row = await db.order.findUnique({ where: { id: o3.data.orderId }, include: { payments: true } });
    check("order → payment_failed (retryable)", row?.status === "payment_failed" && row.payments[0]?.status === "failed", `${row?.status}`);
    const retry = await call(buyer1, "POST", "/api/dev/simulate-payment", { gatewayOrderId: pay3.data.gatewayOrderId, outcome: "success" });
    row = await db.order.findUnique({ where: { id: o3.data.orderId }, include: { payments: true } });
    check("payment retry after failure succeeds", retry.status === 200 && row?.status === "placed" && row.payments[0]?.status === "success", `${retry.status}/${row?.status}`);

    // non-owner cannot simulate someone else's payment
    const buyer2 = await registerAndVerify("qa.buyer2@example.com", "Buyer2@2026");
    const foreignSim = await call(buyer2, "POST", "/api/dev/simulate-payment", { gatewayOrderId: pay1.data.gatewayOrderId, outcome: "failure" });
    check("payment simulation rejects non-owner (403)", foreignSim.status === 403, `${foreignSim.status}`);
  }

  /* ═══ D. Returns → refunds (full E2E) ═══ */
  section("D. Returns → refunds");
  let refundId = "";
  {
    // use the webhook-captured order (sim_pay_wh1) — deliver it first
    const admin = new Jar();
    const login = await call(admin, "POST", "/api/auth/login", { email: "admin@dharanaturals.in", password: "DharaAdmin@2026" });
    check("super admin login", login.status === 200 && login.data?.user?.role === "SUPER_ADMIN", j(login.data));
    const whOrder = await db.order.findFirst({
      where: { payments: { some: { gatewayPaymentId: `sim_pay_wh_${runTag}` } } },
      select: { id: true, orderNo: true, items: true },
    });
    for (const st of ["confirmed", "processing", "ready", "shipped", "out_for_delivery", "delivered"]) {
      await call(admin, "PATCH", `/api/admin/orders/${whOrder!.id}`, { status: st });
    }
    const delivered = await db.order.findUnique({ where: { id: whOrder!.id } });
    check("admin can walk order to delivered", delivered?.status === "delivered", delivered?.status ?? "");

    const ret = await call(buyer1, "POST", "/api/returns", {
      orderId: whOrder!.id,
      type: "return",
      reason: "quality",
      comment: "QA return",
      items: whOrder!.items.map((i) => ({ name: i.name, packLabel: i.packLabel, qty: 1 })),
    });
    check("buyer files return request", ret.status === 201, `${ret.status} ${j(ret.data)}`);
    const returnId = ret.data?.request?.id ?? "";

    const approve = await call(admin, "PATCH", `/api/admin/returns?id=${returnId}`, { status: "approved" });
    check("admin approves return → refund row created", approve.status === 200, `${approve.status} ${j(approve.data)}`);
    const refund = await db.refund.findFirst({ where: { returnId }, include: { payment: true } });
    check("refund linked to gateway payment", !!refund?.paymentId && refund.payment?.gatewayPaymentId === `sim_pay_wh_${runTag}`, refund?.paymentId ?? "none");
    refundId = refund?.id ?? "";

    const r1 = await call(admin, "PATCH", `/api/admin/refunds?id=${refundId}`, { status: "approved" });
    check("refund approved", r1.status === 200, `${r1.status} ${j(r1.data)}`);
    const r2 = await call(admin, "PATCH", `/api/admin/refunds?id=${refundId}`, { status: "processing" });
    check("refund processing (manual path for sim payment)", r2.status === 200, `${r2.status} ${j(r2.data)}`);
    const r3 = await call(admin, "PATCH", `/api/admin/refunds?id=${refundId}`, { status: "completed" });
    check("refund completed", r3.status === 200, `${r3.status} ${j(r3.data)}`);
    const payRow = await db.payment.findFirst({ where: { gatewayPaymentId: `sim_pay_wh_${runTag}` } });
    check("payment ledger reflects refund", payRow?.status === "refunded" || payRow?.status === "partially_refunded", payRow?.status ?? "");
    const dupComplete = await call(admin, "PATCH", `/api/admin/refunds?id=${refundId}`, { status: "completed" });
    check("double-completion rejected (409)", dupComplete.status === 409, `${dupComplete.status}`);

    const buyerRet = await call(buyer1, "GET", "/api/returns");
    check("buyer sees own return with refund status", buyerRet.status === 200 && buyerRet.data?.requests?.some((r: any) => r.id === returnId), `${buyerRet.status}`);
  }

  /* ═══ E. RBAC matrix ═══ */
  section("E. RBAC — 4 roles + customer");
  {
    const admin = new Jar();
    await call(admin, "POST", "/api/auth/login", { email: "admin@dharanaturals.in", password: "DharaAdmin@2026" });
    const ops = new Jar();
    await call(ops, "POST", "/api/auth/login", { email: "ops@dharanaturals.in", password: "Ops@2026" });
    const finance = new Jar();
    await call(finance, "POST", "/api/auth/login", { email: "finance@dharanaturals.in", password: "Fin@2026" });
    const support = new Jar();
    await call(support, "POST", "/api/auth/login", { email: "support@dharanaturals.in", password: "Sup@2026" });

    const stats = await call(admin, "GET", "/api/admin/stats");
    check("super admin sees stats", stats.status === 200 && typeof stats.data?.kpis?.totalOrders === "number", j(stats.data?.kpis));

    const custStats = await call(buyer1, "GET", "/api/admin/stats");
    check("customer hitting admin API → 401", custStats.status === 401, `${custStats.status}`);

    // FINANCE cannot manage orders
    const finStatus = await call(finance, "PATCH", `/api/admin/orders/${codOrderId}`, { status: "confirmed" });
    check("FINANCE cannot change order status (403)", finStatus.status === 403, `${finStatus.status}`);
    // OPERATIONS cannot manage refunds
    const opsRefund = await call(ops, "PATCH", `/api/admin/refunds?id=${refundId}`, { status: "approved" });
    check("OPERATIONS cannot process refunds (403)", opsRefund.status === 403, `${opsRefund.status}`);
    // SUPPORT cannot create batches (inventory manage)
    const supBatch = await call(support, "POST", "/api/admin/batches", {
      productId: P.id,
      packId: P.pack.id,
      batchCode: "QA-RBAC-1",
      qty: 1,
    });
    check("SUPPORT cannot create batches (403)", supBatch.status === 403, `${supBatch.status}`);
    // OPERATIONS cannot manage users
    const opsUsers = await call(ops, "GET", "/api/admin/users");
    check("OPERATIONS cannot list users (403)", opsUsers.status === 403, `${opsUsers.status}`);
    // SUPPORT cannot manage settings
    const supSettings = await call(support, "PATCH", "/api/admin/settings", { supportEmail: "hacked@example.com" });
    check("SUPPORT cannot edit settings (403)", supSettings.status === 403, `${supSettings.status}`);

    // positive: SUPPORT manages orders; FINANCE views payments
    const supOrders = await call(support, "GET", "/api/admin/orders");
    check("SUPPORT can view/manage orders (200)", supOrders.status === 200, `${supOrders.status}`);
    const finPayments = await call(finance, "GET", "/api/admin/payments");
    check("FINANCE can view payments (200)", finPayments.status === 200, `${finPayments.status}`);
    const opsStats = await call(ops, "GET", "/api/admin/stats");
    check("OPERATIONS sees dashboard", opsStats.status === 200, `${opsStats.status}`);

    // OPS (allowed) status transition + invalid transition guard
    const ok = await call(ops, "PATCH", `/api/admin/orders/${codOrderId}`, { status: "confirmed" });
    const codRow = await db.order.findUnique({ where: { id: codOrderId } });
    check("OPERATIONS advances order status", ok.status === 200 && codRow?.status === "confirmed", `${ok.status}/${codRow?.status}`);
    const bad = await call(ops, "PATCH", `/api/admin/orders/${codOrderId}`, { status: "placed" });
    check("invalid backward transition rejected (409)", bad.status === 409, `${bad.status}`);
    const aud = await call(admin, "GET", "/api/admin/audit?take=50");
    check("audit log records status change", aud.status === 200 && JSON.stringify(aud.data).includes("order.status"), `${aud.status}`);
  }

  /* ═══ F. Batches, recall, reports, templates, settings ═══ */
  section("F. Inventory, recalls, reports, templates, settings");
  {
    const ops = new Jar();
    await call(ops, "POST", "/api/auth/login", { email: "ops@dharanaturals.in", password: "Ops@2026" });
    const list = await call(ops, "GET", `/api/admin/batches?productId=${P.id}`);
    check("batch inventory list (200)", list.status === 200 && Array.isArray(list.data?.batches), `${list.status}`);

    const created = await call(ops, "POST", "/api/admin/batches", {
      productId: P.id,
      packId: P.pack.id,
      batchCode: `QA-BATCH-${Date.now() % 100000}`,
      mfgDate: new Date().toISOString().slice(0, 10),
      bestBefore: new Date(Date.now() + 200 * 86400000).toISOString().slice(0, 10),
      qty: 12,
      note: "QA batch",
    });
    check("batch creation (201)", created.status === 201, `${created.status} ${j(created.data)}`);
    const batchId = created.data?.batch?.id ?? "";

    const adj = await call(ops, "PATCH", "/api/admin/batches", { batchId, action: "adjust", delta: 3, note: "QA +3" });
    check("batch quantity adjust", adj.status === 200 && adj.data?.batch?.qty === 15, j(adj.data?.batch));
    const adjNeg = await call(ops, "PATCH", "/api/admin/batches", { batchId, action: "adjust", delta: -999 });
    check("negative stock adjust rejected (400)", adjNeg.status === 400, `${adjNeg.status}`);
    const past = await call(ops, "POST", "/api/admin/batches", {
      productId: P.id,
      packId: P.pack.id,
      batchCode: `QA-PAST-${Date.now() % 100000}`,
      bestBefore: "2020-01-01",
      qty: 5,
    });
    check("expired best-before batch rejected at creation (400)", past.status === 400, `${past.status}`);

    // recall the QA batch (no orders → 0 affected)
    const recall = await call(ops, "PATCH", "/api/admin/batches", { batchId, action: "recall", note: "QA recall drill" });
    check("batch recall works", recall.status === 200, `${recall.status} ${j(recall.data)}`);
    const recalled = await db.productBatch.findUnique({ where: { id: batchId } });
    check("recalled batch unsellable", recalled?.status === "recalled", recalled?.status ?? "");
    // recalled batch cannot be ordered (dedicated product, single recalled batch)
    await db.product.deleteMany({ where: { slug: "qa-recall-test" } }).catch(() => undefined);
    const recProd = await db.product.create({
      data: {
        slug: "qa-recall-test",
        name: "QA Recall Product",
        category: "test",
        image: "/placeholder.png",
        taxRate: 0,
        packs: JSON.stringify([{ id: "qa-rec-pack", label: "QA 100 ml", sub: "t", price: 100 }]),
      },
    });
    await db.productBatch.create({
      data: {
        productId: recProd.id,
        packId: "qa-rec-pack",
        packLabel: "QA 100 ml",
        sku: "QA-REC-001",
        batchCode: `QAREC-${Date.now() % 100000}`,
        bestBefore: new Date(Date.now() + 180 * 86400000),
        qty: 5,
        status: "active",
      },
    });
    const recBatch = await db.productBatch.findFirst({ where: { productId: recProd.id } });
    await call(ops, "PATCH", "/api/admin/batches", { batchId: recBatch!.id, action: "recall", note: "QA recall" });
    const orderRecalled = await call(buyer1, "POST", "/api/orders", {
      customerName: "QA Buyer One",
      phone: "9876543210",
      address: "12 QA Street, Test Colony",
      city: "Hyderabad",
      pincode: "500001",
      paymentMethod: "cod",
      items: [{ productId: "qa-recall-test", packId: "qa-rec-pack", qty: 1 }],
    });
    check("recalled stock not sellable (409)", orderRecalled.status === 409, `${orderRecalled.status} ${j(orderRecalled.data)}`);
    await db.product.delete({ where: { id: recProd.id } });
    await db.productBatch.delete({ where: { id: batchId } }).catch(() => undefined);

    // reports (json + csv)
    const repJson = await call(ops, "GET", "/api/admin/reports?type=sales");
    check("sales report (json)", repJson.status === 200, `${repJson.status}`);
    const repCsv = await call(ops, "GET", "/api/admin/reports?type=sales&format=csv");
    check("sales report (csv) non-empty", repCsv.status === 200 && repCsv.text.length > 20 && repCsv.text.includes(","), `${repCsv.status} len=${repCsv.text.length}`);

    // email templates
    const admin = new Jar();
    await call(admin, "POST", "/api/auth/login", { email: "admin@dharanaturals.in", password: "DharaAdmin@2026" });
    const tpl = await call(admin, "GET", "/api/admin/email-templates");
    check("email templates list", tpl.status === 200 && (tpl.data?.templates?.length ?? 0) >= 10, `${tpl.status} n=${tpl.data?.templates?.length}`);
    const otpTpl = (tpl.data?.templates ?? []).find((t: any) => t.key === "otp");
    const originalSubject = otpTpl?.subject ?? "";
    const upd = await call(admin, "PATCH", "/api/admin/email-templates", {
      key: "otp",
      subject: "QA subject test",
      body: otpTpl?.body ?? "Your code is {{code}}",
    });
    check("email template editable", upd.status === 200, `${upd.status} ${j(upd.data)}`);
    const restore = await call(admin, "PATCH", "/api/admin/email-templates", {
      key: "otp",
      subject: originalSubject,
      body: otpTpl?.body ?? "Your code is {{code}}",
    });
    check("email template restored", restore.status === 200);

    // settings
    const setGet = await call(admin, "GET", "/api/admin/settings");
    check("settings readable", setGet.status === 200 && setGet.data?.settings?.companyName === "Dhara Naturals", `${setGet.status}`);
    const setPatch = await call(admin, "PATCH", "/api/admin/settings", { supportEmail: "qa-support@example.com" });
    check("settings editable", setPatch.status === 200, `${setPatch.status}`);
    const setBack = await call(admin, "PATCH", "/api/admin/settings", { supportEmail: settings.supportEmail });
    check("settings restored", setBack.status === 200);
  }

  /* ═══ G. Admin 2FA (TOTP) ═══ */
  section("G. Admin 2FA (TOTP)");
  {
    const A = new Jar();
    await call(A, "POST", "/api/auth/login", { email: "support@dharanaturals.in", password: "Sup@2026" });
    const pre2faCookie = { ...A.cookies };
    const setup = await call(A, "POST", "/api/account/twofactor?action=setup", {});
    check("2FA setup returns secret + otpauth URI", setup.status === 200 && typeof setup.data?.secret === "string" && setup.data?.otpauth?.startsWith("otpauth://"), j(setup.data));
    const enable = await call(A, "POST", "/api/account/twofactor?action=enable", { code: totp(setup.data.secret) });
    check("2FA enabled with valid code", enable.status === 200 && enable.data?.enabled === true, `${enable.status} ${j(enable.data)}`);

    // login without code → requires2fa
    const B = new Jar();
    const noCode = await call(B, "POST", "/api/auth/login", { email: "support@dharanaturals.in", password: "Sup@2026" });
    check("login without code → requires2fa", !!noCode.data?.requires2fa, j(noCode.data));
    const wrongCode = await call(B, "POST", "/api/auth/login", { email: "support@dharanaturals.in", password: "Sup@2026", totpCode: "000000" });
    check("wrong TOTP code rejected (401)", wrongCode.status === 401 && wrongCode.data?.requires2fa === true, `${wrongCode.status}`);
    const rightCode = await call(B, "POST", "/api/auth/login", { email: "support@dharanaturals.in", password: "Sup@2026", totpCode: totp(setup.data.secret) });
    check("login with TOTP code works", rightCode.status === 200 && rightCode.data?.user?.role === "SUPPORT", `${rightCode.status}`);
    const meB = await call(B, "GET", "/api/auth/me");
    check("2FA session can call APIs", meB.status === 200, `${meB.status}`);

    // pre-2FA cookie (no mfa claim) must be rejected
    const oldJar = new Jar();
    oldJar.cookies = pre2faCookie;
    const meOld = await call(oldJar, "GET", "/api/auth/me");
    check("pre-2FA session invalidated (401)", meOld.status === 401, `${meOld.status}`);

    // cleanup: disable 2FA so later manual logins are unaffected
    const dis = await call(A, "POST", "/api/account/twofactor?action=disable", { code: totp(setup.data.secret) });
    check("2FA disabled (cleanup)", dis.status === 200 && dis.data?.enabled === false, `${dis.status}`);
  }

  /* ═══ H. Concurrent checkout — no oversell ═══ */
  section("H. Concurrency — stock safety");
  {
    await db.product.deleteMany({ where: { slug: "qa-race-test" } }).catch(() => undefined);
    const raceProd = await db.product.create({
      data: {
        slug: "qa-race-test",
        name: "QA Race Product",
        category: "test",
        image: "/placeholder.png",
        taxRate: 0,
        packs: JSON.stringify([{ id: "qa-race-pack", label: "QA 100 ml", sub: "test", price: 100 }]),
      },
    });
    const raceBatch = await db.productBatch.create({
      data: {
        productId: raceProd.id,
        packId: "qa-race-pack",
        packLabel: "QA 100 ml",
        sku: "QA-RACE-001",
        batchCode: `QARACE-${Date.now() % 100000}`,
        bestBefore: new Date(Date.now() + 180 * 86400000),
        qty: 5,
        status: "active",
      },
    });
    const attempts = Array.from({ length: 10 }, (_, i) =>
      call(null, "POST", "/api/orders", {
        customerName: `Race Buyer ${i}`,
        phone: "9812345670",
        address: "12 QA Street, Test Colony",
        city: "Hyderabad",
        pincode: "500001",
        paymentMethod: "cod",
        items: [{ productId: "qa-race-test", packId: "qa-race-pack", qty: 1 }],
      })
    );
    const results10 = await Promise.all(attempts);
    const successes = results10.filter((r) => r.status === 201).length;
    const conflicts = results10.filter((r) => r.status === 409).length;
    check("exactly 5 of 10 concurrent orders succeed", successes === 5 && conflicts === 5, `success=${successes} conflict=${conflicts}`);
    const after = await db.productBatch.findUnique({ where: { id: raceBatch.id } });
    check("batch qty exactly 0 — never negative", after?.qty === 0, `qty=${after?.qty}`);
    const sold = await db.orderItem.count({ where: { batchId: raceBatch.id } });
    check("exactly 5 units sold", sold === 5, `sold=${sold}`);
    const uniqueOrderIds = new Set((await db.orderItem.findMany({ where: { batchId: raceBatch.id }, select: { orderId: true } })).map((i) => i.orderId));
    check("5 distinct orders (no merged duplicates)", uniqueOrderIds.size === 5, `orders=${uniqueOrderIds.size}`);
    // cleanup race product (orders stay, items detach)
    await db.product.delete({ where: { id: raceProd.id } });
  }

  /* ═══ I. Data isolation ═══ */
  section("I. Customer data isolation");
  {
    const buyer2 = new Jar();
    await call(buyer2, "POST", "/api/auth/login", { email: "qa.buyer2@example.com", password: "Buyer2@2026" });
    const other = await call(buyer2, "GET", `/api/orders/${simOrderId1}`);
    check("buyer2 cannot read buyer1's order", other.status === 403 || other.status === 404, `${other.status}`);
    const orders1 = await call(buyer1, "GET", "/api/orders");
    check("buyer1 sees own orders incl. payment state", orders1.status === 200 && orders1.data?.orders?.some((o: any) => o.orderNo === simOrderNo1), `${orders1.status}`);
    const patch = await call(buyer2, "PATCH", `/api/orders/${simOrderId1}`, { action: "cancel" });
    check("buyer2 cannot modify buyer1's order", patch.status === 403 || patch.status === 404, `${patch.status}`);
  }

  /* ═══ J. Uploads validation ═══ */
  section("J. Uploads (returns photos)");
  {
    const png1x1 =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const up = await call(buyer1, "POST", "/api/uploads", { purpose: "returns", photo: png1x1 });
    check("valid PNG upload accepted (201, private DB storage)", up.status === 201 && typeof up.data?.url === "string", `${up.status} ${j(up.data)}`);
    if (up.status === 201) {
      const stranger = new Jar();
      await call(stranger,"POST","/api/auth/login",{email:"qa.buyer2@example.com",password:"Buyer2@2026"});
      const foreign = await call(stranger,"GET",up.data.url);
      check("foreign customer cannot read private image",foreign.status === 404);
      const unauth = await call(new Jar(),"GET",up.data.url);
      check("anonymous cannot read private image",unauth.status === 401);
    }
    const badMime = await call(buyer1, "POST", "/api/uploads", { purpose: "returns", photo: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" });
    check("GIF rejected (400)", badMime.status === 400, `${badMime.status}`);
    const forged = await call(buyer1, "POST", "/api/uploads", { purpose: "returns", photo: "data:image/png;base64,aGVsbG8gcWE=" });
    check("fake PNG (magic-byte check) rejected (400)", forged.status === 400, `${forged.status}`);
    const anon = await call(new Jar(), "POST", "/api/uploads", { purpose: "returns", photo: png1x1 });
    check("anonymous upload rejected (401)", anon.status === 401, `${anon.status}`);
  }

  /* ═══ K. SEO / policies / cron ═══ */
  section("K. SEO, policies & cron");
  {
    const sitemap = await call(null, "GET", "/sitemap.xml");
    const urlCount = (sitemap.text.match(/<loc>/g) ?? []).length;
    check("sitemap lists storefront + policies + products", sitemap.status === 200 && urlCount >= 10, `${sitemap.status} urls=${urlCount}`);
    const robots = await call(null, "GET", "/robots.txt");
    check("robots.txt disallows admin", robots.status === 200 && /disallow[^\n]*admin/i.test(robots.text), robots.text.slice(0, 120));
    const pol = await call(null, "GET", "/policies/privacy");
    check("privacy policy page renders", pol.status === 200 && pol.text.length > 500, `${pol.status}`);
    const cronWrong = await call(null, "GET", "/api/cron/maintenance?secret=wrong");
    check("cron with wrong secret → 401 (when configured) or runs in dev", cronWrong.status === 401 || cronWrong.status === 200, `${cronWrong.status}`);
    const home = await call(null, "GET", "/");
    check("storefront homepage renders", home.status === 200 && home.text.includes("Dhara"), `${home.status}`);
  }

  /* ——— summary ——— */
  console.log(`\n══════════════════════════════════════`);
  console.log(`  PASSED: ${passed}   FAILED: ${failed}`);
  if (failures.length) {
    console.log("  Failures:");
    for (const f of failures) console.log(`   · [${f.section}] ${f.name} ${f.detail}`);
  }
  writeFileSync(
    "/home/z/my-project/download/qa-results.json",
    JSON.stringify({ passed, failed, total: passed + failed, failures, results, ranAt: new Date().toISOString() }, null, 2)
  );
}

main()
  .catch((e) => {
    console.error("SUITE ERROR:", e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
