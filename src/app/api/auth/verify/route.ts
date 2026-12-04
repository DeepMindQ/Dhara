// OTP verification + resend + forgot/reset password + change password.
import { db } from "@/lib/db";
import {
  getSessionUser,
  hashPassword,
  json,
  guarded,
  requireUser,
  setSessionCookie,
  signSession,
  verifyPassword,
  SESSION_COOKIE,
} from "@/lib/server/auth";
import { issueOtp, otpDevMode, verifyOtp } from "@/lib/server/otp";
import { audit } from "@/lib/server/audit";
import { z } from "zod";
import { cookies } from "next/headers";

const codeSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().regex(/^\d{6}$/),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "verify";

    if (action === "verify") {
      const parsed = codeSchema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return json({ error: "Enter the 6-digit code" }, 400);
      const candidate = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
      if (!candidate || !candidate.isActive || candidate.role !== "CUSTOMER" || candidate.isVerified)
        return json({ error: "That code is wrong or has expired" }, 400);
      const ok = await verifyOtp(parsed.data.email, "signup", parsed.data.code);
      if (!ok) return json({ error: "That code is wrong or has expired" }, 400);
      const user = await db.user.update({
        where: { email: parsed.data.email.toLowerCase() },
        data: { isVerified: true, lastLoginAt: new Date() },
      });
      const res = json({
        ok: true,
        user: { name: user.name, email: user.email, phone: user.phone, role: user.role, joinedAt: user.createdAt },
      });
      setSessionCookie(res, signSession(user.id, user.role));
      return res;
    }

    if (action === "resend") {
      const body = z.object({ email: z.string().trim().email() }).safeParse(
        await req.json().catch(() => null)
      );
      if (!body.success) return json({ error: "Email required" }, 400);
      const user = await db.user.findUnique({ where: { email: body.data.email.toLowerCase() } });
      if (!user || !user.isActive || user.role !== "CUSTOMER" || user.isVerified) return json({ ok: true });
      const otp = await issueOtp(user.email, "signup", user.id);
      return json({
        ok: true,
        devCode: otpDevMode() ? otp.devCode : undefined,
        expiresInSeconds: otp.expiresInSeconds,
      });
    }

    if (action === "forgot") {
      const body = z.object({ email: z.string().trim().email() }).safeParse(
        await req.json().catch(() => null)
      );
      if (!body.success) return json({ error: "Enter your email" }, 400);
      const user = await db.user.findUnique({ where: { email: body.data.email.toLowerCase() } });
      if (!user || !user.isActive || user.role !== "CUSTOMER" || !user.isVerified) return json({ ok: true });
      const otp = await issueOtp(user.email, "reset", user.id);
      return json({
        ok: true,
        devCode: otpDevMode() ? otp.devCode : undefined,
        expiresInSeconds: otp.expiresInSeconds,
      });
    }

    if (action === "reset") {
      const body = z
        .object({
          email: z.string().trim().email(),
          code: z.string().trim().regex(/^\d{6}$/),
          password: z.string().min(6).max(72),
        })
        .safeParse(await req.json().catch(() => null));
      if (!body.success) return json({ error: "Please check the form" }, 400);
      const candidate = await db.user.findUnique({ where: { email: body.data.email.toLowerCase() } });
      if (!candidate || !candidate.isActive || candidate.role !== "CUSTOMER" || !candidate.isVerified)
        return json({ error: "That code is wrong or has expired" }, 400);
      const ok = await verifyOtp(body.data.email, "reset", body.data.code);
      if (!ok) return json({ error: "That code is wrong or has expired" }, 400);
      const user = await db.user.update({
        where: { email: body.data.email.toLowerCase() },
        data: { passwordHash: hashPassword(body.data.password), isVerified: true },
      });
      await audit(null, "user.password.reset", "user", user.id);
      const res = json({
        ok: true,
        user: { name: user.name, email: user.email, phone: user.phone, role: user.role, joinedAt: user.createdAt },
      });
      setSessionCookie(res, signSession(user.id, user.role));
      return res;
    }

    if (action === "change-password") {
      const user = await requireUser();
      const body = z
        .object({
          current: z.string().min(1),
          password: z.string().min(6).max(72),
        })
        .safeParse(await req.json().catch(() => null));
      if (!body.success) return json({ error: "Please check the form" }, 400);
      const row = await db.user.findUnique({ where: { id: user.id } });
      if (!row || !verifyPassword(body.data.current, row.passwordHash))
        return json({ error: "Current password is wrong" }, 400);
      await db.user.update({
        where: { id: user.id },
        data: { passwordHash: hashPassword(body.data.password) },
      });
      await audit(user, "user.password.change", "user", user.id);
      return json({ ok: true });
    }

    if (action === "logout-all") {
      await requireUser();
      const store = await cookies();
      store.delete(SESSION_COOKIE);
      return json({ ok: true });
    }

    void getSessionUser;
    return json({ error: "Unknown action" }, 400);
  });
}
