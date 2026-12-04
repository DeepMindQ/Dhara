// Notification center: list + mark read (Section 1).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { z } from "zod";

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const notifications = await db.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return json({ notifications, unread: notifications.filter((n) => !n.read).length });
  });
}

export async function PATCH(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = z
      .object({ ids: z.array(z.string()).optional(), all: z.boolean().optional() })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    if (parsed.data.all) {
      await db.notification.updateMany({
        where: { userId: user.id, read: false },
        data: { read: true },
      });
    } else if (parsed.data.ids?.length) {
      await db.notification.updateMany({
        where: { userId: user.id, id: { in: parsed.data.ids } },
        data: { read: true },
      });
    }
    return json({ ok: true });
  });
}
