import { db } from "@/lib/db";
import { verifyPassword, signSession, setSessionCookie, json, guarded } from "@/lib/server/auth";

export async function POST(req: Request) {
  return guarded(async () => {
    const body = await req.json().catch(() => null);
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    const user = await db.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(password, user.passwordHash))
      return json({ error: "Wrong email or password" }, 401);

    const res = json({
      user: {
        id: user.id,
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
