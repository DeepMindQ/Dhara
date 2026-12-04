// OTP issue/verify for signup verification and password resets.
// Security envelope (production requirements):
//   • 10-minute expiry, single-use, one active code per email+purpose
//   • resend cooldown (60 s) + max 5 codes per 15 minutes per email
//   • max 5 wrong attempts per code, then the code is dead
//   • real email delivery via Resend; on-screen display only in
//     development builds while no mail provider is configured
import { createHmac, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendTemplateEmail } from "./email";

const OTP_TTL_MIN = 10;
const RESEND_COOLDOWN_SEC = 60;
const MAX_OTP_PER_15MIN = 5;
const MAX_ATTEMPTS_PER_CODE = 5;

const hash = (email: string, purpose: string, code: string) => createHmac("sha256", env.sessionSecret).update(JSON.stringify([email, purpose, code])).digest("hex");

/** On-screen OTP display: development builds only, never in production. */
export const otpDevDisplay = () => env.otpDevDisplay;

export type IssueResult =
  | { ok: true; devCode?: string; expiresInSeconds: number }
  | { ok: false; error: string; retryAfterSeconds?: number };

export async function issueOtp(
  email: string,
  purpose: "signup" | "reset",
  userId?: string
): Promise<IssueResult> {
  const emailLc = email.toLowerCase();

  // Fail fast in production without a mail provider — never leave a user
  // stranded with a code that was never delivered.
  if (env.isProduction && !env.emailEnabled) {
    return {
      ok: false,
      error: "Email delivery is not configured on this store yet — please contact support.",
    };
  }

  // Serialize issuance per email across processes; do not hold a transaction
  // open while contacting the external mail provider.
  const issued = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${emailLc}))`;
    const now = new Date();
    const windowStart = new Date(now.getTime() - 15 * 60 * 1000);
    const count = await tx.otpCode.count({ where: { email: emailLc, createdAt: { gt: windowStart } } });
    if (count >= MAX_OTP_PER_15MIN) return { ok: false as const, error: "Too many codes requested. Please wait a few minutes.", retryAfterSeconds: 900 };
    const last = await tx.otpCode.findFirst({ where: { email: emailLc }, orderBy: { createdAt: "desc" } });
    if (last && now.getTime() - last.createdAt.getTime() < RESEND_COOLDOWN_SEC * 1000)
      return { ok: false as const, error: "Please wait a moment before requesting another code.", retryAfterSeconds: RESEND_COOLDOWN_SEC };
    await tx.otpCode.updateMany({ where: { email: emailLc, purpose, usedAt: null }, data: { usedAt: now } });
    const code = String(randomInt(100000, 1000000));
    const row = await tx.otpCode.create({ data: {
      email: emailLc, purpose, userId: userId ?? null,
      codeHash: hash(emailLc, purpose, code),
      expiresAt: new Date(now.getTime() + OTP_TTL_MIN * 60 * 1000)
    } });
    return { ok: true as const, code, id: row.id };
  });
  if (!issued.ok) return issued;
  const code = issued.code;

  if (env.emailEnabled) {
    const name = emailLc.split("@")[0] ?? "there";
    const delivery = await sendTemplateEmail(
      emailLc,
      purpose === "reset" ? "password_reset" : "otp",
      { code, minutes: OTP_TTL_MIN, name }
    );
    if (!delivery.ok) {
      await db.otpCode.updateMany({ where: { id: issued.id, usedAt: null }, data: { usedAt: new Date() } });
      return { ok: false, error: "Email delivery failed. Please retry in a minute." };
    }
  }

  return {
    ok: true,
    devCode: otpDevDisplay() ? code : undefined,
    expiresInSeconds: OTP_TTL_MIN * 60,
  };
}

export async function verifyOtp(
  email: string,
  purpose: "signup" | "reset",
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const row = await db.otpCode.findFirst({
    where: {
      email: email.toLowerCase(),
      purpose,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return { ok: false, error: "This code has expired — request a new one" };
  if (row.attempts >= MAX_ATTEMPTS_PER_CODE)
    return { ok: false, error: "Too many wrong attempts — request a new code" };
  const eligible = { id: row.id, usedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: MAX_ATTEMPTS_PER_CODE } };
  if (row.codeHash !== hash(email.toLowerCase(), purpose, code)) {
    await db.otpCode.updateMany({ where: eligible, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS_PER_CODE - 1 - row.attempts;
    return {
      ok: false,
      error: left > 0 ? `Wrong code — ${left} attempt${left === 1 ? "" : "s"} left` : "Too many wrong attempts — request a new code",
    };
  }
  const consumed = await db.otpCode.updateMany({ where: eligible, data: { usedAt: new Date() } });
  return consumed.count === 1 ? { ok: true } : { ok: false, error: "This code is no longer valid" };
}
