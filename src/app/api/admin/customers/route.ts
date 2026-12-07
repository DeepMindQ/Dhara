// Customer management (Section 2): searchable profiles with purchase
// history, activation and blocking.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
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

    const [total, customers,orders] = await db.$transaction(async tx=>{
      const [total,customers]=await Promise.all([
      tx.user.count({ where }),
      tx.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" },{id:"asc"}],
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
          sessionEpoch:true,
        },
      }),
    ]);

    // purchase aggregates per customer (real transactions only)
    const ids = customers.map((c) => c.id);
    const orders = await tx.order.findMany({
      where: { userId: { in: ids } },
      select: { userId: true, total: true, status: true, createdAt: true,payments:{select:{amount:true,status:true}},refunds:{select:{amount:true,status:true}} },
    });
    return [total,customers,orders] as const;
    },{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});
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
      .object({ id: z.string().min(1), isActive: z.boolean(), expectedSessionEpoch:z.number().int().nonnegative().optional() })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid request" }, 400);
    const input=parsed.data;
    return db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${input.id} FOR UPDATE`;
      const user=await tx.user.findUnique({where:{id:input.id}});
      if(!user||user.role!=="CUSTOMER")throw json({error:"Customer not found"},404);
      if(input.expectedSessionEpoch!==undefined&&input.expectedSessionEpoch!==user.sessionEpoch)throw json({error:"Customer state changed; refresh before editing"},409);
      if(user.isActive===input.isActive)return json({ok:true,unchanged:true});
      const updated=await tx.user.update({where:{id:user.id},data:{isActive:input.isActive,sessionEpoch:{increment:1}}});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:input.isActive?"customer.unblock":"customer.block",entity:"user",entityId:user.id,before:JSON.stringify({isActive:user.isActive}),after:JSON.stringify({isActive:updated.isActive})}});
      return json({ok:true});
    });
  });
}
