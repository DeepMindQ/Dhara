// OTP verification + resend + forgot/reset password + change password.
import { db } from "@/lib/db";
import {
  hashPassword,
  json,
  guarded,
  requireUser,
  setSessionCookie,
  signSession,
  verifyPassword,
  SESSION_COOKIE,
} from "@/lib/server/auth";
import { issueOtp, verifyOtp } from "@/lib/server/otp";
import { revokeAllSessions } from "@/lib/server/auth";
import { audit } from "@/lib/server/audit";
import { queueBusinessEmail } from "@/lib/server/outbox";
import { getSettings } from "@/lib/server/settings";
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
      if (!candidate || !candidate.isActive || candidate.role !== "CUSTOMER" || candidate.isVerified) return json({ error: "Invalid verification request" }, 400);
      const result = await verifyOtp(parsed.data.email, "signup", parsed.data.code);
      if (!result.ok) return json({ error: result.error ?? "That code is wrong or has expired" }, 400);
      const user = await db.$transaction(async tx=>{
        const changed=await tx.user.updateMany({where:{id:candidate.id,role:"CUSTOMER",isActive:true,isVerified:false,sessionEpoch:candidate.sessionEpoch},data:{isVerified:true,lastLoginAt:new Date(),loginAttempts:0,lockedUntil:null}});
        if(changed.count!==1)throw json({error:"Account changed; sign in or request a new code"},409);
        return tx.user.findUniqueOrThrow({where:{id:candidate.id}});
      });
      const res = json({
        ok: true,
        user: { name: user.name, email: user.email, phone: user.phone, role: user.role, joinedAt: user.createdAt },
      });
      setSessionCookie(res, signSession(user.id, user.role, user.sessionEpoch));
      return res;
    }

    if (action === "resend" || action === "forgot") {
      const body = z.object({ email: z.string().trim().email() }).safeParse(
        await req.json().catch(() => null)
      );
      if (!body.success) return json({ error: "Email required" }, 400);
      const user = await db.user.findUnique({ where: { email: body.data.email.toLowerCase() } });
      if (!user || !user.isActive || user.role !== "CUSTOMER" || (action === "resend" ? user.isVerified : !user.isVerified)) return json({ ok: true });
      const purpose = action === "resend" ? ("signup" as const) : ("reset" as const);
      const otp = await issueOtp(user.email, purpose, user.id);
      if (!otp.ok)
        return json(
          { error: otp.error, retryAfterSeconds: otp.retryAfterSeconds },
          429
        );
      return json({
        ok: true,
        devCode: otp.devCode,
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
      if (!candidate || !candidate.isActive || candidate.role !== "CUSTOMER" || !candidate.isVerified) return json({ error: "Invalid reset request" }, 400);
      const result = await verifyOtp(body.data.email, "reset", body.data.code);
      if (!result.ok) return json({ error: result.error ?? "That code is wrong or has expired" }, 400);
      const settings=await getSettings();
      const user=await db.$transaction(async tx=>{
        const updated=await tx.user.updateMany({where:{id:candidate.id,role:"CUSTOMER",isActive:true,isVerified:true,sessionEpoch:candidate.sessionEpoch,passwordHash:candidate.passwordHash},data:{passwordHash:hashPassword(body.data.password),sessionEpoch:{increment:1},loginAttempts:0,lockedUntil:null}});
        if(updated.count!==1)throw json({error:"Account changed; request a new password reset code"},409);
        const changed=await tx.user.findUniqueOrThrow({where:{id:candidate.id}});
        await queueBusinessEmail(tx,"security:"+changed.id+":"+changed.sessionEpoch,changed.email,"account_security",{name:changed.name,event:"Your password was reset. If this wasn't you, contact support immediately.",supportEmail:settings.supportEmail});
        return changed;
      });
      await audit(null, "user.password.reset", "user", user.id);
      const res = json({
        ok: true,
        user: { name: user.name, email: user.email, phone: user.phone, role: user.role, joinedAt: user.createdAt },
      });
      setSessionCookie(res, signSession(user.id, user.role, user.sessionEpoch));
      return res;
    }

    if (action === "change-password") {
      const user = await requireUser();
      const body = z
        .object({
          current: z.string().min(1).max(72),
          password: z.string().min(6).max(72),
        })
        .safeParse(await req.json().catch(() => null));
      if (!body.success) return json({ error: "Please check the form" }, 400);
      const row = await db.user.findUnique({ where: { id: user.id } });
      if (!row || !verifyPassword(body.data.current, row.passwordHash))
        return json({ error: "Current password is wrong" }, 400);
      // Bumping the epoch logs out every device except this one (we re-issue
      // a fresh session cookie below).
      const settings=await getSettings();
      const updated=await db.$transaction(async tx=>{
        const changed=await tx.user.updateMany({where:{id:user.id,sessionEpoch:row.sessionEpoch,passwordHash:row.passwordHash},data:{passwordHash:hashPassword(body.data.password),sessionEpoch:{increment:1}}});
        if(changed.count!==1)throw json({error:"Account changed; sign in again"},409);
        const fresh=await tx.user.findUniqueOrThrow({where:{id:user.id}});
        await queueBusinessEmail(tx,"security:"+fresh.id+":"+fresh.sessionEpoch,fresh.email,"account_security",{name:fresh.name,event:"Your password was changed.",supportEmail:settings.supportEmail});
        return fresh;
      });
      await audit(user, "user.password.change", "user", user.id);
      const res = json({ ok: true });
      setSessionCookie(res, signSession(updated.id, updated.role, updated.sessionEpoch, updated.totpEnabled));
      return res;
    }

    if (action === "logout-all") {
      const user = await requireUser();
      // Server-side revocation: bumps the session epoch, so tokens on every
      // other device stop working immediately — not just this browser's cookie.
      await revokeAllSessions(user.id);
      const store = await cookies();
      store.delete(SESSION_COOKIE);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  });
}
