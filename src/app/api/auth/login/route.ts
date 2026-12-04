import { db } from "@/lib/db";
import {
  json,
  guarded,
  setSessionCookie,
  signSession,
  verifyPassword,
} from "@/lib/server/auth";
import { z } from "zod";

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(72),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Wrong email or password" }, 400);
    const email = parsed.data.email.toLowerCase();

    const user = await db.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash))
      return json({ error: "Wrong email or password" }, 401);
    if (!user.isActive)
      return json({ error: "This account has been blocked — contact support" }, 403);

    if (!user.isVerified && user.role === "CUSTOMER")
      return json(
        { error: "Please verify your email first — we can resend the code", needsVerification: true, email },
        403
      );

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
    setSessionCookie(res, signSession(user.id, user.role));
    return res;
  });
}
