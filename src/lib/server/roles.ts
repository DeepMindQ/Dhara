// Role-based access control. Roles map to the four admin personas from the
// requirements (Section 5): Super Admin, Operations, Finance, Support.
// Enforcement happens in every admin API route via requireRole().
import {restricted} from "@/lib/staff-governance";
import { db } from "@/lib/db";
import { getSessionUser, json, type SessionUser } from "./auth";

export const ADMIN_ROLES = ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const MODULES = [
  "dashboard",
  "products",
  "inventory",
  "orders",
  "payments",
  "refunds",
  "returns",
  "customers",
  "coupons",
  "reviews",
  "support",
  "reports",
  "users",
  "audit",
  "settings",
] as const;
export type Module = (typeof MODULES)[number];
export type Level = "view" | "manage";

// matrix[module][level] = roles allowed. "manage" implies "view".
const MATRIX: Record<Module, Record<Level, AdminRole[]>> = {
  dashboard: { manage: ["SUPER_ADMIN", "OPERATIONS", "FINANCE"], view: ["SUPPORT"] },
  products: { manage: ["SUPER_ADMIN", "OPERATIONS"], view: ["SUPPORT", "FINANCE"] },
  inventory: { manage: ["SUPER_ADMIN", "OPERATIONS"], view: ["SUPPORT", "FINANCE"] },
  orders: { manage: ["SUPER_ADMIN", "OPERATIONS", "SUPPORT"], view: ["FINANCE"] },
  payments: { manage: ["SUPER_ADMIN", "FINANCE"], view: ["OPERATIONS", "SUPPORT"] },
  refunds: { manage: ["SUPER_ADMIN", "FINANCE"], view: ["OPERATIONS", "SUPPORT"] },
  returns: { manage: ["SUPER_ADMIN", "OPERATIONS", "FINANCE", "SUPPORT"], view: [] },
  customers: { manage: ["SUPER_ADMIN", "OPERATIONS"], view: ["SUPPORT", "FINANCE"] },
  coupons: { manage: ["SUPER_ADMIN", "OPERATIONS", "FINANCE"], view: ["SUPPORT"] },
  reviews: { manage: ["SUPER_ADMIN", "OPERATIONS", "SUPPORT"], view: ["FINANCE"] },
  support: { manage: ["SUPER_ADMIN", "OPERATIONS", "SUPPORT"], view: ["FINANCE"] },
  reports: { manage: ["SUPER_ADMIN", "FINANCE"], view: ["OPERATIONS", "SUPPORT"] },
  users: { manage: ["SUPER_ADMIN"], view: [] },
  audit: { manage: ["SUPER_ADMIN"], view: ["OPERATIONS", "FINANCE", "SUPPORT"] },
  settings: { manage: ["SUPER_ADMIN"], view: ["OPERATIONS", "FINANCE", "SUPPORT"] },
};

export function can(role: string, module: Module, level: Level = "view",staffAccess?:string): boolean {
  if (role === "SUPER_ADMIN") return true;
  const m = MATRIX[module];
  const all: readonly string[] = [...m.view, ...m.manage];
  // "manage" implies "view": the view check unions both lists.
  return restricted(level === "view" ? all.includes(role) : (m.manage as readonly string[]).includes(role),role,module,level,staffAccess);
}

export function allowedModules(role: string,staffAccess?:string): Module[] {
  return MODULES.filter((m) => can(role, m,"view",staffAccess));
}

/** Route-handler guard: any admin role, returns the staff user. */
export async function requireStaff(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user || !(ADMIN_ROLES as readonly string[]).includes(user.role)) {
    throw new Response(JSON.stringify({ error: "Admin access required" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }
  if (user.role !== "SUPER_ADMIN") {
    const row = await db.user.findUnique({ where: { id: user.id } });
    if (!row || !row.isActive)
      throw new Response(JSON.stringify({ error: "Account disabled" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      });
  }
  return user;
}

/** Route-handler guard: module-level permission. */
export async function requireRole(
  module: Module,
  level: Level = "view"
): Promise<SessionUser> {
  const user = await requireStaff();
  if (!can(user.role, module, level,user.staffAccess)) {
    throw new Response(
      JSON.stringify({
        error: `Your role (${user.role}) does not have ${level} access to ${module}`,
      }),
      {
        status: 403,
        headers: { "content-type": "application/json" },
      }
    );
  }
  return user;
}
