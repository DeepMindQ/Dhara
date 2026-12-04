// OTP issue/verify for signup verification and password resets.
// Security envelope (production requirements):
//   • 10-minute expiry, single-use, one active code per email+purpose
//   • resend cooldown (60 s) + max 5 codes per 15 minutes per email
//   • max 5 wrong attempts per code, then the code is dead
//   • real email delivery via Resend; on-screen display only in
//     development builds while no mail provider is configured
import { createHash, randomInt } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendTemplateEmail } from "./email";

const OTP_TTL_MIN = 10;
const RESEND_COOLDOWN_SEC = 60;
const MAX_OTP_PER_15MIN = 5;
const MAX_ATTEMPTS_PER_CODE = 5;

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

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

  // Rate limits — DB-backed so they hold across serverless instances.
  const windowStart = new Date(Date.now() - 15 * 60 * 1000);
  const issued = await db.otpCode.count({ where: { email: emailLc, createdAt: { gt: windowStart } } });
  if (issued >= MAX_OTP_PER_15MIN)
    return {
      ok: false,
      error: "Too many codes requested. Please wait a few minutes before trying again.",
      retryAfterSeconds: 900,
    };
  const last = await db.otpCode.findFirst({
    where: { email: emailLc },
    orderBy: { createdAt: "desc" },
  });
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_SEC * 1000)
    return {
      ok: false,
      error: "Please wait a moment before requesting another code.",
      retryAfterSeconds: RESEND_COOLDOWN_SEC,
    };

  // Invalidate any previous active code for this email+purpose.
  await db.otpCode.updateMany({
    where: { email: emailLc, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  const code = String(randomInt(100000, 999999));
  await db.otpCode.create({
    data: {
      email: emailLc,
      codeHash: hash(code),
      purpose,
      expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60 * 1000),
      userId: userId ?? null,
    },
  });

  if (env.emailEnabled) {
    const name = emailLc.split("@")[0] ?? "there";
    await sendTemplateEmail(
      emailLc,
      purpose === "reset" ? "password_reset" : "otp",
      { code, minutes: OTP_TTL_MIN, name }
    );
  } else {
    console.log(`[otp] ${purpose} code issued for ${emailLc} (no mail provider configured)`);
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
  if (row.codeHash !== hash(code)) {
    await db.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    const left = MAX_ATTEMPTS_PER_CODE - 1 - row.attempts;
    return {
      ok: false,
      error: left > 0 ? `Wrong code — ${left} attempt${left === 1 ? "" : "s"} left` : "Too many wrong attempts — request a new code",
    };
  }
  await db.otpCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  return { ok: true };
}
