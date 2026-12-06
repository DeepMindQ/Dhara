// Order management list (Section 2): search, filter, sort, paginate.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { ORDER_STATUSES } from "@/lib/server/orders";
import type { Prisma } from "@prisma/client";

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("orders", "view");
    const url = new URL(req.url);
    const q = url.searchParams.get("q")?.trim() ?? "";
    const status = url.searchParams.get("status") ?? "";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const requestedSort=url.searchParams.get("sort")??"-createdAt";
    const sort=["createdAt","-createdAt","total","-total","orderNo","-orderNo"].includes(requestedSort)?requestedSort:"-createdAt";
    const rawPage=Number(url.searchParams.get("page")??1);
    const page=Number.isSafeInteger(rawPage)?Math.min(100000,Math.max(1,rawPage)):1;
    const source=url.searchParams.get("source");
    const payment=url.searchParams.get("payment");
    const rawSize=Number(url.searchParams.get("pageSize")??20);
    const pageSize=Number.isSafeInteger(rawSize)?Math.min(100,Math.max(5,rawSize)):20;
    if([from,to].some(d=>d&&(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(+new Date(d))||new Date(d).toISOString().slice(0,10)!==d)))return json({error:"Invalid date range"},400);
    if(from&&to&&from>to)return json({error:"Invalid date range"},400);

    const where: Prisma.OrderWhereInput = {
      ...(q
        ? {
            OR: [
              { orderNo: { contains: q,mode:"insensitive" } },
              { customerName: { contains: q,mode:"insensitive" } },
              { phone: { contains: q } },
              { email: { contains: q,mode:"insensitive" } },
              { city: { contains: q,mode:"insensitive" } },
              { invoiceNo: { contains: q,mode:"insensitive" } },
              { trackingNumber:{contains:q,mode:"insensitive"} },
            ],
          }
        : {}),
      ...(["website","phone","whatsapp","walk_in"].includes(source??"")?{source:source!}:{}),
      ...(["cod","upi","razorpay"].includes(payment??"")?{paymentMethod:payment!}:{}),
      ...(status==="pending_fulfilment"?{status:{in:["placed","confirmed","processing","ready"]}}:status==="overdue"?{status:{in:["shipped","out_for_delivery","delivery_failed"]},expectedDelivery:{lt:new Date()}}:status==="stale_packing"?{status:{in:["placed","confirmed","processing","ready"]},createdAt:{lt:new Date(Date.now()-2*86400000)}}:status==="exceptions"?{status:{in:["delivery_failed","returned_to_origin","partially_delivered"]}}:status && status !== "all" ? { status } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from+"T00:00:00+05:30") } : {}),
              ...(to ? { lt: new Date(+new Date(to+"T00:00:00+05:30")+86400000) } : {}),
              ...(status==="stale_packing"?{lt:new Date(Math.min(to?+new Date(to+"T00:00:00+05:30")+86400000:Infinity,Date.now()-2*86400000))}:{}),
            },
          }
        : {}),
    };

    const [total, orders] = await db.$transaction(async tx=>Promise.all([
      tx.order.count({ where }),
      tx.order.findMany({
        where,
        orderBy: [sort.startsWith("-") ? { [sort.slice(1)]: "desc" } : { [sort]: "asc" },{id:"asc"}],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          items: { select: { name: true, packLabel: true, qty: true } },
          payments: { select: { method: true, status: true, gatewayPaymentId: true } },
          returnRequests: { select: { returnNo: true, status: true } },
        },
      }),
    ]),{isolationLevel:"RepeatableRead",timeout:20000,maxWait:10000});

    return json({
      orders,
      total,
      page,
      pageSize,
      statuses: ORDER_STATUSES,
    });
  });
}
