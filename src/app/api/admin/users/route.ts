// User & role management (Section 2/5): create staff accounts and assign
// module-level permissions via the four roles. Super Admin only.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole, ADMIN_ROLES } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { hashPassword } from "@/lib/server/auth";
import { z } from "zod";

export async function GET() {
  return guarded(async () => {
    await requireRole("users", "manage");
    const staff = await db.user.findMany({
      where: { role: { in: ADMIN_ROLES as unknown as string[] } },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        totpEnabled:true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    return json({ staff });
  });
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  role: z.enum(["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"]),
});

export async function POST(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("users", "manage");
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Name, email, 8+ char password and role are required" }, 400);
    const input = parsed.data;
    const email = input.email.toLowerCase();
    const exists = await db.user.findUnique({ where: { email } });
    if (exists) return json({ error: "Email already in use" }, 409);
    const user = await db.user.create({
      data: {
        name: input.name,
        email,
        passwordHash: hashPassword(input.password),
        role: input.role,
        isVerified: true,
      },
      select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true, createdAt: true },
    });
    await audit(actor, "staff.create", "user", user.id, { after: { email, role: input.role } });
    return json({ staff: user }, 201);
  });
}

const patchSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"]).optional(),
  isActive: z.boolean().optional(),
  resetMfa:z.literal(true).optional(),
  revokeSessions:z.literal(true).optional(),
  unlock:z.literal(true).optional(),
  reason:z.string().trim().min(8).max(300).optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("users", "manage");
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid update" }, 400);
    const input = parsed.data;
    const user = await db.user.findUnique({ where: { id: input.id } });
    if (!user || !(ADMIN_ROLES as readonly string[]).includes(user.role))
      return json({ error: "Staff member not found" }, 404);
    if((input.resetMfa||input.revokeSessions||input.unlock)&&!input.reason)return json({error:"Provide a reason for this security action"},400);
    if (user.id === actor.id && (input.role || input.isActive === false||input.resetMfa||input.revokeSessions||input.unlock))
      return json({ error: "You cannot change your own role or disable yourself" }, 400);
    const updated = await db.user.update({
      where: { id: user.id },
      data: {
        ...(input.role ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.resetMfa?{totpEnabled:false,totpSecret:null,totpLastStep:-1}:{}),
        ...(input.unlock?{loginAttempts:0,lockedUntil:null}:{}),
        sessionEpoch: { increment: 1 },
      },
    });
    await audit(actor, "staff.update", "user", user.id, {
      before: snap(user as unknown as Record<string, unknown>),
      after: { role: updated.role, isActive: updated.isActive,resetMfa:input.resetMfa??false,revokeSessions:input.revokeSessions??false,unlock:input.unlock??false,reason:input.reason },
    });
    return json({ ok: true });
  });
}
