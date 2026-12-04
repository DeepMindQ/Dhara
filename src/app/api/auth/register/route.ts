import { db } from "@/lib/db";
import { hashPassword, signSession, setSessionCookie, json, guarded } from "@/lib/server/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  return guarded(async () => {
    const body = await req.json().catch(() => null);
    const name = String(body?.name ?? "").trim();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const phone = body?.phone ? String(body.phone).trim() : null;

    if (name.length < 2) return json({ error: "Please enter your full name" }, 400);
    if (!EMAIL_RE.test(email)) return json({ error: "Enter a valid email address" }, 400);
    if (password.length < 6)
      return json({ error: "Password must be at least 6 characters" }, 400);
    if (phone && !/^[6-9]\d{9}$/.test(phone))
      return json({ error: "Enter a valid 10-digit Indian mobile number" }, 400);

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) return json({ error: "An account with this email already exists" }, 409);

    const user = await db.user.create({
      data: {
        name,
        email,
        phone,
        passwordHash: hashPassword(password),
        role: "CUSTOMER",
      },
    });

    const res = json(
      { user: { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role } },
      201
    );
    setSessionCookie(res, signSession(user.id, user.role));
    return res;
  });
}
