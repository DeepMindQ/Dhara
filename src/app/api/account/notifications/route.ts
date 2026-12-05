// Notification center: list + mark read (Section 1).
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { z } from "zod";

export async function GET(req:Request) {
  return guarded(async () => {
    const user = await requireUser();
    const q=new URL(req.url).searchParams,page=Number(q.get("page")??1),onlyUnread=q.get("unread")==="1";if(!Number.isSafeInteger(page)||page<1||page>10000)return json({error:"Invalid page"},400);
    const where={userId:user.id,...(onlyUnread?{read:false}:{})};
    const [notifications,total,unread]=await db.$transaction([db.notification.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:50}),db.notification.count({where}),db.notification.count({where:{userId:user.id,read:false}})]);
    return json({notifications,total,unread,page,pageSize:50});
  });
}

export async function PATCH(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = z
      .object({ ids: z.array(z.string().min(1).max(120)).min(1).max(100).optional(), all: z.boolean().optional() })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success||(!parsed.data.all&&!parsed.data.ids?.length)) return json({ error: "Invalid request" }, 400);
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
