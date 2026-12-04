// Server-side auth: scrypt password hashing + HMAC-signed session tokens
// stored in an httpOnly cookie. Zero external dependencies (node:crypto).
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const SESSION_COOKIE = "dhara_session";
const SESSION_TTL_DAYS = 30;

function secret(): string {
  const configured = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production" && (!configured || configured.length < 32 || configured === "dhara-dev-secret-do-not-use-in-production")) {
    throw new Error("A unique SESSION_SECRET of at least 32 characters is required in production");
  }
  return configured || "dhara-dev-secret-do-not-use-in-production";
}

/* ——— passwords ——— */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return (
    candidate.length === expected.length &&
    timingSafeEqual(candidate, expected)
  );
}

/* ——— sessions (compact HMAC-signed token: base64url(payload).sig) ——— */

type SessionPayload = { uid: string; role: string; exp: number };

const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64url");

export function signSession(uid: string, role: string): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Date.now() + SESSION_TTL_DAYS * 24 * 3600 * 1000,
  };
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SessionPayload;
    if (typeof payload.uid !== "string" || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/* ——— request helpers ——— */

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  createdAt: Date;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user || !user.isActive || (user.role === "CUSTOMER" && !user.isVerified)) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/** Route-handler guard: any logged-in user (buyer or staff). */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user)
    throw new Response(JSON.stringify({ error: "Please log in" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  return user;
}

/** Route-handler guard: returns the admin user or throws a Response. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (
    !user ||
    !(["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"] as string[]).includes(user.role)
  ) {
    throw new Response(JSON.stringify({ error: "Admin access required" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  return user;
}

export function setSessionCookie(response: Response, token: string) {
  response.headers.append(
    "set-cookie",
    [
      `${SESSION_COOKIE}=${token}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${SESSION_TTL_DAYS * 24 * 3600}`,
      // Secure omitted so it also works over plain http in local dev;
      // add Secure when served over https.
      process.env.NODE_ENV === "production" ? "Secure" : "",
    ]
      .filter(Boolean)
      .join("; ")
  );
}

export function clearSessionCookie(response: Response) {
  response.headers.append(
    "set-cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
  );
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status });

/** Catches the Response thrown by guards and returns it as the route result. */
export async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Response) return e;
    console.error(e);
    return json({ error: "Server error" }, 500);
  }
}
