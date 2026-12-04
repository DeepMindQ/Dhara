// Staff two-factor authentication (TOTP): setup, enable, disable.
// Once enabled, login requires a 6-digit code; sessions issued after
// enabling carry an mfa claim enforced by getSessionUser.
import { db } from "@/lib/db";
import { json, guarded, requireUser, setSessionCookie, signSession } from "@/lib/server/auth";
import {
  generateTotpSecret,
  verifyTotp,
  otpauthUri,
  encryptSecret,
  decryptSecret,
} from "@/lib/server/totp";
import { audit } from "@/lib/server/audit";
import { env } from "@/lib/env";
import { z } from "zod";

const STAFF_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"];

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const row = await db.user.findUnique({ where: { id: user.id } });
    return json({
      enabled: row?.totpEnabled ?? false,
      available: STAFF_ROLES.includes(user.role),
    });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    if (!STAFF_ROLES.includes(user.role))
      return json({ error: "Two-factor authentication is for administrator accounts" }, 403);

    const url = new URL(req.url);
    const action = url.searchParams.get("action") ?? "setup";
    const body = z
      .object({ code: z.string().trim().regex(/^\d{6}$/) })
      .safeParse(await req.json().catch(() => null));

    const row = await db.user.findUnique({ where: { id: user.id } });
    if (!row) return json({ error: "Account not found" }, 404);

    if (action === "setup") {
      if (row.totpEnabled) return json({ error: "2FA is already enabled" }, 409);
      const secret = generateTotpSecret();
      await db.user.update({
        where: { id: user.id },
        data: { totpSecret: encryptSecret(secret) },
      });
      return json({
        secret,
        otpauth: otpauthUri(secret, user.email),
        note: "Add this secret to your authenticator app (Google Authenticator, Authy, 1Password…), then confirm with a code.",
      });
    }

    if (!body.success) return json({ error: "Enter the 6-digit code" }, 400);
    const secret = row.totpSecret ? decryptSecret(row.totpSecret) : null;
    if (!secret) return json({ error: "Run setup first" }, 400);

    if (action === "enable") {
      if (row.totpEnabled) return json({ error: "2FA is already enabled" }, 409);
      if (!verifyTotp(secret, body.data.code))
        return json({ error: "Wrong code — check your authenticator and try again" }, 400);
      await db.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
      await audit(user, "admin.2fa.enable", "user", user.id);
      // Re-issue this session with the mfa claim so the user stays logged in.
      const res = json({ ok: true, enabled: true });
      setSessionCookie(res, signSession(row.id, row.role, row.sessionEpoch, true));
      return res;
    }

    if (action === "disable") {
      if (!row.totpEnabled) return json({ error: "2FA is not enabled" }, 400);
      if (!verifyTotp(secret, body.data.code))
        return json({ error: "Wrong code — check your authenticator and try again" }, 400);
      await db.user.update({
        where: { id: user.id },
        data: { totpEnabled: false, totpSecret: null },
      });
      await audit(user, "admin.2fa.disable", "user", user.id);
      const res = json({ ok: true, enabled: false });
      setSessionCookie(res, signSession(row.id, row.role, row.sessionEpoch, false));
      return res;
    }

    return json({ error: "Unknown action" }, 400);
  });
}
