// Registration with OTP verification. The code is delivered by email via
// Resend; on-screen display happens only in development builds with no
// mail provider configured (never in production).
import { db } from "@/lib/db";
import { hashPassword, json, guarded, setSessionCookie, signSession } from "@/lib/server/auth";
import { issueOtp } from "@/lib/server/otp";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/).optional().or(z.literal("")),
  password: z.string().min(6).max(72),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Please check the form and try again" }, 400);
    const { name, email, phone, password } = parsed.data;
    const cleanEmail = email.toLowerCase();

    const existing = await db.user.findUnique({ where: { email: cleanEmail } });
    if (existing)
      return json({ error: "An account with this email already exists — please log in" }, 409);

    const user = await db.user.create({
      data: {
        name,
        email: cleanEmail,
        phone: phone || null,
        passwordHash: hashPassword(password),
        role: "CUSTOMER",
        isVerified: false,
      },
    });

    const otp = await issueOtp(cleanEmail, "signup", user.id);
    if (!otp.ok)
      return json({ error: otp.error, retryAfterSeconds: otp.retryAfterSeconds }, 429);
    await notify(user.id, "account", "Welcome to Dhara Naturals",
      "Verify your email to activate your account and start ordering.");
    await audit(null, "user.register", "user", user.id, { after: { email: cleanEmail } });

    // Auto-session so the OTP step continues inside a logged-in context,
    // but account features stay gated on verification.
    const res = json(
      {
        ok: true,
        needsVerification: true,
        email: cleanEmail,
        devCode: otp.devCode,
        expiresInSeconds: otp.expiresInSeconds,
      },
      201
    );
    setSessionCookie(res, signSession(user.id, user.role, user.sessionEpoch));
    return res;
  });
}
