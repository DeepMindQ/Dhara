// Login with brute-force lockout and TOTP 2FA challenge for staff roles.
import { db } from "@/lib/db";
import {
  json,
  guarded,
  setSessionCookie,
  signSession,
  verifyPassword,
  registerFailedLogin,
  isLocked,
  clearLoginFailures,
} from "@/lib/server/auth";
import { consumeLoginTotp } from "@/lib/server/totp";
import { z } from "zod";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72),
  totpCode: z.string().trim().regex(/^\d{6}$/).optional(),
});

const STAFF_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"];

export async function POST(req: Request) {
  return guarded(async () => {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Wrong email or password" }, 400);
    const email = parsed.data.email.toLowerCase();

    const user = await db.user.findUnique({ where: { email } });
    if (user && isLocked(user.lockedUntil)) return json({ error: "Too many failed attempts — this account is locked. Try again later." }, 423);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      if (user) await registerFailedLogin(user.id);
      return json({ error: "Wrong email or password" }, 401);
    }
    if (!user.isActive)
      return json({ error: "This account has been blocked — contact support" }, 403);
    if (isLocked(user.lockedUntil)) {
      const mins = Math.ceil((user.lockedUntil!.getTime() - Date.now()) / 60000);
      return json(
        { error: `Too many failed attempts — this account is locked for ${mins} more minute${mins === 1 ? "" : "s"}` },
        423
      );
    }
    if (!user.isVerified && user.role === "CUSTOMER")
      return json(
        { error: "Please verify your email first — we can resend the code", needsVerification: true, email },
        403
      );

    // Two-factor authentication for administrator roles.
    const needs2fa = STAFF_ROLES.includes(user.role) && user.totpEnabled;
    if (needs2fa && !user.totpSecret) return json({ error: "Two-factor configuration invalid. Contact an administrator." }, 403);
    if (needs2fa && user.totpSecret) {
      if (!parsed.data.totpCode)
        return json({ requires2fa: true, email: user.email });
      if (!await consumeLoginTotp(user.id, user.totpSecret, user.sessionEpoch, parsed.data.totpCode)) {
        await registerFailedLogin(user.id);
        return json({ error: "Wrong two-factor code", requires2fa: true }, 401);
      }
    }

    await clearLoginFailures(user.id);
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    const res = json({
      user: {
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        joinedAt: user.createdAt,
      },
    });
    setSessionCookie(res, signSession(user.id, user.role, user.sessionEpoch, needs2fa));
    return res;
  });
}
