// OTP issue/verify for signup verification and password resets.
// Delivery: when SMTP_PROVIDER is unset (dev/sandbox) the code is returned
// to the client so the flow is testable end-to-end; with a provider
// configured, only the hashed code is stored server-side.
import { createHash, randomInt } from "node:crypto";
import { db } from "@/lib/db";

const OTP_TTL_MIN = 10;

const hash = (code: string) => createHash("sha256").update(code).digest("hex");

export const otpDevMode = () => !process.env.SMTP_PROVIDER;

export async function issueOtp(
  email: string,
  purpose: "signup" | "reset",
  userId?: string
): Promise<{ devCode?: string; expiresInSeconds: number }> {
  const code = String(randomInt(100000, 999999));
  await db.otpCode.create({
    data: {
      email: email.toLowerCase(),
      codeHash: hash(code),
      purpose,
      expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60 * 1000),
      userId: userId ?? null,
    },
  });
  // email/SMS delivery hook — wire a provider here in production
  console.log(`[otp] ${purpose} code issued for ${email}`);
  return {
    devCode: otpDevMode() ? code : undefined,
    expiresInSeconds: OTP_TTL_MIN * 60,
  };
}

export async function verifyOtp(
  email: string,
  purpose: "signup" | "reset",
  code: string
): Promise<boolean> {
  const row = await db.otpCode.findFirst({
    where: {
      email: email.toLowerCase(),
      purpose,
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return false;
  if (row.codeHash !== hash(code)) return false;
  await db.otpCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });
  return true;
}
