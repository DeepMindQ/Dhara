// Customer management (Section 2): searchable profiles with purchase
// history, activation and blocking.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { audit, snap } from "@/lib/server/audit";
import { z } from "zod";
import {customerMetrics} from "@/lib/server/customer-metrics";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("customers", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "";
    const bounded=(value:string|null,fallback:number,min:number,max:number)=>{const n=Number(value??fallback);return Number.isSafeInteger(n)?Math.min(max,Math.max(min,n)):fallback;};
    const page=bounded(url.searchParams.get("page"),1,1,100000),pageSize=bounded(url.searchParams.get("pageSize"),20,5,100);

    const where: Prisma.UserWhereInput = {
      role: "CUSTOMER",
      ...(q ? { OR: [{ name: { contains: q,mode:"insensitive" } }, { email: { contains: q,mode:"insensitive" } }, { phone: { contains: q } }] } : {}),
      ...(status === "blocked" ? { isActive: false } : status === "active" ? { isActive: true } : {}),
    };

    const [total, customers] = await Promise.all([
      db.user.count({ where }),
      db.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          isActive: true,
          isVerified: true,
          deleteRequestAt: true,
          createdAt: true,
          lastLoginAt: true,
        },
      }),
    ]);

    // purchase aggregates per customer (real transactions only)
    const ids = customers.map((c) => c.id);
    const orders = await db.order.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, total: true, status: true, createdAt: true,payments:{select:{amount:true,status:true}},refunds:{select:{amount:true,status:true}} },
    });
    const byCustomer=new Map<string,typeof orders>();
    for(const o of orders){if(!o.userId)continue;const list=byCustomer.get(o.userId)??[];list.push(o);byCustomer.set(o.userId,list);}
    return json({
      customers:customers.map(c=>({...c,...customerMetrics(byCustomer.get(c.id)??[])})),
      total,
      page,
      pageSize,
    });
  });
}

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("customers", "manage");
    const parsed = z
      .object({ id: z.string().min(1), isActive: z.boolean() })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const user = await db.user.findUnique({ where: { id: parsed.data.id } });
    if (!user || user.role !== "CUSTOMER") return json({ error: "Customer not found" }, 404);
    const updated = await db.user.update({
      where: { id: user.id },
      data: { isActive: parsed.data.isActive,sessionEpoch:{increment:1} },
    });
    await audit(actor, parsed.data.isActive ? "customer.unblock" : "customer.block", "user", user.id, {
      before: { isActive: user.isActive },
      after: { isActive: updated.isActive },
    });
    return json({ ok: true });
  });
}
