// Audit trail: records who changed what, when, and the previous/new values
// for critical changes (Section 2 + Section 8).
import { db } from "@/lib/db";
import type { SessionUser } from "./auth";

export async function audit(
  actor: SessionUser | null,
  action: string,
  entity: string,
  entityId: string,
  opts: { before?: unknown; after?: unknown; ip?: string } = {}
): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? "system",
        actorRole: actor?.role ?? "system",
        action,
        entity,
        entityId,
        before: opts.before === undefined ? null : JSON.stringify(opts.before),
        after: opts.after === undefined ? null : JSON.stringify(opts.after),
        ip: opts.ip ?? null,
      },
    });
  } catch (e) {
    // audit failures must never break the business action
    console.error("audit log failed", e);
  }
}

/** Compact snapshot for audit diffs (drops noisy fields). */
export function snap(o: Record<string, unknown> | null | undefined) {
  if (!o) return undefined;
  const { id, createdAt, passwordHash, totpSecret, ...rest } = o as Record<string, unknown>;
  void id;
  void createdAt;
  void passwordHash;
  void totpSecret;
  return rest;
}
