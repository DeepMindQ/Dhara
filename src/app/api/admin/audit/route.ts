// Audit log view (Section 2): who changed what, when, with old/new values.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("audit", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const entity = url.searchParams.get("entity") ?? "";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const pageSize = Math.min(200, Math.max(10, Number(url.searchParams.get("pageSize") ?? 50)));

    const where: Prisma.AuditLogWhereInput = {
      ...(q
        ? {
            OR: [
              { actorName: { contains: q } },
              { action: { contains: q } },
              { entityId: { contains: q } },
            ],
          }
        : {}),
      ...(entity && entity !== "all" ? { entity } : {}),
    };

    const [total, logs, entities] = await Promise.all([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      db.auditLog.groupBy({ by: ["entity"] }),
    ]);

    return json({
      logs,
      total,
      page,
      pageSize,
      entities: entities.map((e) => e.entity),
    });
  });
}
