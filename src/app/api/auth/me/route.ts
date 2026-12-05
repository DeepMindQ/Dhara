import { db } from "@/lib/db";
import { getSessionUser, json, guarded, staffMfaRequired } from "@/lib/server/auth";
import { allowedModules, MODULES, can } from "@/lib/server/roles";

export async function GET() {
  return guarded(async () => {
    const session = await getSessionUser(true);
    if (!session) return json({ user: null }, 401);
    const row = await db.user.findUnique({ where: { id: session.id } });
    const isStaff = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"].includes(session.role);
    return json({
      user: {
        id: session.id,
        name: session.name,
        email: session.email,
        phone: session.phone,
        role: session.role,
        joinedAt: session.createdAt,
        isVerified: row?.isVerified ?? true,
        deleteRequestedAt: row?.deleteRequestAt ?? null,
      },
      requiresMfaEnrollment: Boolean(isStaff && staffMfaRequired && !row?.totpEnabled),
      modules: isStaff && (!staffMfaRequired || row?.totpEnabled) ? allowedModules(session.role,session.staffAccess) : [],
      manageableModules:isStaff&&(!staffMfaRequired||row?.totpEnabled)?MODULES.filter(m=>can(session.role,m,"manage",session.staffAccess)):[],
    });
  });
}
