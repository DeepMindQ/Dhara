import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { createHmac } from "node:crypto";
import { verifyPaymentSignature, verifyWebhookSignature } from "../src/lib/server/razorpay";
import { hashPassword, verifyPassword, signSession, verifySessionToken } from "../src/lib/server/auth";
import { canTransition, buyerCancelEligible, taxIncluded } from "../src/lib/server/orders";
import { can } from "../src/lib/server/roles";
import { issueOtp, verifyOtp, otpDevMode } from "../src/lib/server/otp";
import { db } from "../src/lib/db";
if (!/^postgresql:\/\/dhara_ci:dhara_ci@(?:127\.0\.0\.1|localhost):5432\/dhara_(?:ci|test)(?:\?schema=public)?$/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Baseline tests require an isolated local PostgreSQL test database.");
}
const env: Record<string, string | undefined> = process.env;
const keys = ["SESSION_SECRET", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "NODE_ENV", "RESEND_API_KEY", "OTP_FROM_EMAIL"] as const;
let original: Record<string, string | undefined>;
beforeEach(() => {
  original = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  process.env.SESSION_SECRET = "test-only-session-secret-not-for-production-123";
  process.env.RAZORPAY_KEY_ID = "test-only-key";
  process.env.RAZORPAY_KEY_SECRET = "test-only-signing-key";
  process.env.RAZORPAY_WEBHOOK_SECRET = "test-only-webhook-key";
});
afterEach(() => {
  for (const key of keys) {
    if (original[key] === undefined) delete env[key];
    else env[key] = original[key];
  }
});
describe("baseline authentication", () => {
  test("salted password hashes verify only the correct password", () => {
    const a = hashPassword("example-test-password");
    expect(a).not.toBe(hashPassword("example-test-password"));
    expect(verifyPassword("example-test-password", a)).toBe(true);
    expect(verifyPassword("incorrect", a)).toBe(false);
  });
  test("session accepts valid signature and rejects tampering", () => {
    const token = signSession("test-user", "CUSTOMER");
    expect(verifySessionToken(token)?.uid).toBe("test-user");
    const [body, sig] = token.split(".");
    expect(verifySessionToken(body + "." + (sig[0] === "A" ? "B" : "A") + sig.slice(1))).toBeNull();
  });
  test("OTP production never exposes a demo code", async () => {
    Object.assign(process.env, { NODE_ENV: "production" });
    delete process.env.RESEND_API_KEY;
    delete process.env.OTP_FROM_EMAIL;
    expect(otpDevMode()).toBe(false);
    await expect(issueOtp("test@example.invalid", "signup")).rejects.toBeInstanceOf(Response);
  });
  test("OTP can be consumed only once in a disposable DB", async () => {
    Object.assign(process.env, { NODE_ENV: "test" });
    delete process.env.RESEND_API_KEY;
    delete process.env.OTP_FROM_EMAIL;
    const email = "ci-" + crypto.randomUUID() + "@example.invalid";
    try {
      const issued = await issueOtp(email, "signup");
      expect(issued.devCode).toMatch(/^\d{6}$/);
      expect(await verifyOtp(email, "signup", issued.devCode!)).toBe(true);
      expect(await verifyOtp(email, "signup", issued.devCode!)).toBe(false);
    } finally { await db.otpCode.deleteMany({ where: { email } }); }
  });
});
describe("payment signatures (mock credentials only)", () => {
  test("valid callback HMAC is accepted, altered payment rejected", () => {
    const signature = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!).update("order_demo|pay_demo").digest("hex");
    expect(verifyPaymentSignature("order_demo", "pay_demo", signature)).toBe(true);
    expect(verifyPaymentSignature("order_demo", "pay_other", signature)).toBe(false);
  });
  test("webhook signature binds the exact request body", () => {
    const body = '{"event":"payment.captured"}';
    const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET!).update(body).digest("hex");
    expect(verifyWebhookSignature(body, signature)).toBe(true);
    expect(verifyWebhookSignature(body + " ", signature)).toBe(false);
  });
});
describe("existing business rules", () => {
  test("order lifecycle prevents backwards and terminal transitions", () => {
    expect(canTransition("placed", "confirmed")).toBe(true);
    expect(canTransition("delivered", "placed")).toBe(false);
    expect(canTransition("cancelled", "shipped")).toBe(false);
    expect(buyerCancelEligible("shipped")).toBe(false);
  });
  test("baseline tax-inclusive calculation", () => {
    expect(taxIncluded(1050, 5)).toBe(50);
    expect(taxIncluded(1000, 0)).toBe(0);
  });
  test("staff permissions reject customer and restrict finance/staff settings", () => {
    expect(can("CUSTOMER", "orders", "view")).toBe(false);
    expect(can("FINANCE", "refunds", "manage")).toBe(true);
    expect(can("SUPPORT", "refunds", "manage")).toBe(false);
    expect(can("OPERATIONS", "users", "manage")).toBe(false);
    expect(can("SUPER_ADMIN", "users", "manage")).toBe(true);
  });
});
