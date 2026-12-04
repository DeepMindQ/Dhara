// Email verification and password recovery. Demo OTPs are development-only.
import { createHash, randomInt } from "node:crypto";
import { db } from "@/lib/db";

const OTP_TTL_MIN = 10;
const hash = (code: string) => createHash("sha256").update(code).digest("hex");
const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.OTP_FROM_EMAIL);
export const otpDevMode = () => process.env.NODE_ENV !== "production" && !emailConfigured();

export function requireOtpDelivery() {
  if (!emailConfigured() && !otpDevMode()) {
    throw new Response(JSON.stringify({ error: "Email verification is temporarily unavailable. Please contact support." }), {
      status: 503, headers: { "content-type": "application/json" },
    });
  }
}

export async function issueOtp(
  email: string,
  purpose: "signup" | "reset",
  userId?: string
): Promise<{ devCode?: string; expiresInSeconds: number }> {
  requireOtpDelivery();
  const normalized = email.toLowerCase();
  const recent = await db.otpCode.count({
    where: { email: normalized, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } },
  });
  if (recent >= 3) {
    throw new Response(JSON.stringify({ error: "Too many verification requests. Try again later." }), {
      status: 429, headers: { "content-type": "application/json" },
    });
  }
  const code = String(randomInt(100000, 1000000));
  const row = await db.otpCode.create({
    data: { email: normalized, codeHash: hash(code), purpose, expiresAt: new Date(Date.now() + OTP_TTL_MIN * 60_000), userId: userId ?? null },
  });
  if (emailConfigured()) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.OTP_FROM_EMAIL,
          to: [normalized],
          subject: purpose === "signup" ? "Verify your Dhara Naturals account" : "Reset your Dhara Naturals password",
          text: `Your verification code is ${code}. It expires in 10 minutes. If you did not request this code, ignore this email.`,
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Email provider rejected the request");
    } catch {
      await db.otpCode.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: new Date() } });
      throw new Response(JSON.stringify({ error: "Could not send verification email. Please try again later." }), {
        status: 503, headers: { "content-type": "application/json" },
      });
    }
  }
  return { devCode: otpDevMode() ? code : undefined, expiresInSeconds: OTP_TTL_MIN * 60 };
}

export async function verifyOtp(email: string, purpose: "signup" | "reset", code: string): Promise<boolean> {
  const normalized = email.toLowerCase();
  const row = await db.otpCode.findFirst({
    where: { email: normalized, purpose },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  if (!row || row.usedAt || row.expiresAt <= new Date() || row.codeHash !== hash(code)) return false;
  const consumed = await db.otpCode.updateMany({
    where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return consumed.count === 1;
}
