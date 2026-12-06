// Server-side auth: scrypt password hashing + HMAC-signed session tokens
// stored in an httpOnly cookie. Zero external dependencies (node:crypto).
// Production hardening: SESSION_SECRET from env (no fallback in prod),
// session epochs for server-side revocation, 2FA-aware sessions for staff,
// DB-persisted brute-force lockouts.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { requestOriginAllowed } from "@/lib/request-security";

const SESSION_TTL_DAYS = 30;
const STAFF_TTL_MS = 8 * 3600 * 1000;
export const staffMfaRequired = env.isProduction || env.appEnv === "production";
export const isStaffRole = (role: string) => ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"].includes(role);
export const SESSION_COOKIE = env.isProduction ? "__Host-dhara_session" : "dhara_session";

function secret(): string {
  return env.sessionSecret;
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

type SessionPayload = { uid: string; role: string; epoch: number; mfa?: boolean; exp: number };

const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString("base64url");

export function signSession(uid: string, role: string, epoch: number, mfa = false): string {
  const payload: SessionPayload = {
    uid,
    role,
    epoch,
    mfa: mfa || undefined,
    exp: Date.now() + (isStaffRole(role) ? STAFF_TTL_MS : SESSION_TTL_DAYS * 24 * 3600 * 1000),
  };
  const body = b64u(JSON.stringify(payload));
  const sig = createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const expected = createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SessionPayload;
    if (typeof payload.uid !== "string" || typeof payload.role !== "string" || !Number.isSafeInteger(payload.epoch) || !Number.isFinite(payload.exp)) return null;
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Bumps the session epoch — instantly invalidates every issued token. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { sessionEpoch: { increment: 1 } } });
}

/* ——— brute-force lockout ——— */

const MAX_LOGIN_FAILURES = 5;
const LOCKOUT_MIN = 15;

export async function registerFailedLogin(userId: string): Promise<void> {
  const attempts = await db.user.update({
    where: { id: userId },
    data: { loginAttempts: { increment: 1 } },
    select: { loginAttempts: true },
  });
  if (attempts.loginAttempts >= MAX_LOGIN_FAILURES) {
    await db.user.update({
      where: { id: userId },
      data: { loginAttempts: 0, lockedUntil: new Date(Date.now() + LOCKOUT_MIN * 60 * 1000) },
    });
  }
}

export const isLocked = (lockedUntil: Date | null) => Boolean(lockedUntil && lockedUntil.getTime() > Date.now());

export async function clearLoginFailures(userId: string): Promise<void> {
  await db.user
    .update({ where: { id: userId }, data: { loginAttempts: 0, lockedUntil: null } })
    .catch(() => undefined);
}

/* ——— request helpers ——— */

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  createdAt: Date;
  staffAccess?:string;
};

export async function getSessionUser(allowEnrollment = false): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;
  const user = await db.user.findUnique({ where: { id: payload.uid } });
  if (!user || !user.isActive || (user.role === "CUSTOMER" && !user.isVerified)) return null;
  // Epoch mismatch = token issued before logout-all/password change.
  if (user.sessionEpoch !== payload.epoch || user.role !== payload.role) return null;
  // Staff with 2FA enabled must hold an mfa-verified session.
  const staff = isStaffRole(user.role);
  if (staff && staffMfaRequired && !user.totpEnabled && !allowEnrollment) return null;
  if (staff && user.totpEnabled && (!user.totpSecret || payload.mfa !== true)) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
    staffAccess:user.staffAccess,
  };
}

/** Route-handler guard: any logged-in user (buyer or staff). */
export async function requireUser(allowEnrollment = false): Promise<SessionUser> {
  const user = await getSessionUser(allowEnrollment);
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
      `Max-Age=${Math.max(0, Math.floor(((verifySessionToken(token)?.exp ?? Date.now()) - Date.now()) / 1000))}`,
      env.isProduction ? "Secure" : "",
    ]
      .filter(Boolean)
      .join("; ")
  );
}

export function clearSessionCookie(response: Response) {
  response.headers.append(
    "set-cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${env.isProduction ? "; Secure" : ""}`
  );
}

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status,headers:{"cache-control":"private, no-store"} });

/** Catches the Response thrown by guards and returns it as the route result. */
export async function guarded(fn: () => Promise<Response>): Promise<Response> {
  try {
    const h = await headers();
    const origin = h.get("origin");
    if (!requestOriginAllowed({origin, fetchSite:h.get("sec-fetch-site"), host:h.get("host"), siteUrl:env.siteUrl, previewOrigin:env.previewOrigin, production:env.isProduction})) {
      return json({ error: "Cross-origin request rejected" }, 403);
    }
    return await fn();
  } catch (e) {
    if (e instanceof Response) {e.headers.set("cache-control","private, no-store");return e;}
    console.error("Request failed", e instanceof Error ? e.name : "UnknownError");
    return json({ error: "Server error" }, 500);
  }
}
