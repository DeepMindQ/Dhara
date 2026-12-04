// Registration with OTP verification (Section 1). In dev (no SMTP provider)
// the code is returned so the flow is fully testable.
import { db } from "@/lib/db";
import { hashPassword, json, guarded } from "@/lib/server/auth";
import { issueOtp, otpDevMode, requireOtpDelivery } from "@/lib/server/otp";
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

    requireOtpDelivery();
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
    await notify(user.id, "account", "Welcome to Dhara Naturals",
      "Verify your email to activate your account and start ordering.");
    await audit(null, "user.register", "user", user.id, { after: { email: cleanEmail } });

    // A session is issued only after successful email verification.
    return json(
      {
        ok: true,
        needsVerification: true,
        email: cleanEmail,
        devCode: otpDevMode() ? otp.devCode : undefined,
        expiresInSeconds: otp.expiresInSeconds,
      },
      201
    );

  });
}
