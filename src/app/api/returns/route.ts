// Returns & replacement requests (Section 1): buyer raises request with
// reason, selected items and optional photographs.
import { db } from "@/lib/db";
import { json, guarded, requireUser } from "@/lib/server/auth";
import { notify } from "@/lib/server/notify";
import { audit } from "@/lib/server/audit";
import { z } from "zod";
import { ownedPhotoRefs, readUploadBody, storePhoto } from "@/lib/server/attachments";
import {itemReturnValue} from "@/lib/server/bundle-accounting";
import { allocateReturn } from "@/lib/server/return-allocation";
import { getSettings } from "@/lib/server/settings";
import {withinReturnWindow,ACTIVE_RETURN_STATES} from "@/lib/return-policy";
import { env } from "@/lib/env";
import { randomUUID } from "node:crypto";
import {sumPaise,proratedReturnPaise} from "@/lib/money";

const returnSchema = z.object({
  orderId: z.string().min(1),
  type: z.enum(["return", "replacement"]),
  reason: z.enum([
    "damaged",
    "wrong_item",
    "quality",
    "expired",
    "delivery_too_late",
    "changed_mind",
    "other",
  ]),
  comment: z.string().trim().max(500).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        name: z.string(),
        packLabel: z.string(),
        qty: z.number().int().min(1).max(20),
      })
    )
    .min(1)
    .max(30),
  photos: z.array(z.string().max(160)).max(8).default([]), // upload paths
});

const REASON_LABEL: Record<string, string> = {
  damaged: "Item arrived damaged",
  wrong_item: "Wrong item delivered",
  quality: "Quality not as expected",
  expired: "Product expired / near expiry",
  delivery_too_late: "Delivery took too long",
  changed_mind: "Changed my mind",
  other: "Other reason",
};

export async function GET() {
  return guarded(async () => {
    const user = await requireUser();
    const requests = await db.returnRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        order: { select: { orderNo: true, status: true, total: true, createdAt: true } },
        refunds: true,
      },
    });
    return json({ requests });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = returnSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Please check the return form" }, 400);
    const input = parsed.data;

    const settings=await getSettings();
    const photos=await ownedPhotoRefs(user.id,"returns",input.photos);
    const returnNo="RET-"+randomUUID();
    const {order,request}=await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${input.orderId} FOR UPDATE`;
      const order=await tx.order.findFirst({where:{id:input.orderId,userId:user.id},include:{items:true}});
      if(!order)throw json({error:"Order not found"},404);
      if(order.status!=="delivered")throw json({error:"Returns can be raised after delivery"},409);
      if(!withinReturnWindow(order.status,order.deliveredAt,settings.returnWindowDays,env.isProduction))throw json({error:"Return window closed or delivery date unavailable; contact support"},409);
      if(await tx.returnRequest.findFirst({where:{orderId:order.id,status:{in:ACTIVE_RETURN_STATES}}}))throw json({error:"A request for this order is already open"},409);
      let allocations;
      try{allocations=allocateReturn(order.items,input.items);}catch(e){throw json({error:(e as Error).message},400);}
      const gross=sumPaise(allocations.map(x=>x.gross))/100;
      const prior=await tx.returnRequest.findMany({where:{orderId:order.id,type:"return",status:"completed"}});
      let previousGross=0;
      for(const row of prior){
        if(!row.allocationSnapshot)throw json({error:"Historical return requires finance review"},409);
        previousGross+=sumPaise((JSON.parse(row.allocationSnapshot) as {gross:number}[]).map(x=>x.gross));
      }
      const previousRefund=sumPaise(prior.map(r=>r.refundable));
      let refundable=0;
      if(input.type==="return"){
        const snapshot=order.financialSnapshot?JSON.parse(order.financialSnapshot):null;
        if(snapshot?.version===2){try{refundable=itemReturnValue(snapshot.itemValues,order.items,allocations)/100;}catch{throw json({error:"Return value evidence requires finance review"},409);}}
        else refundable=proratedReturnPaise(gross,order.subtotal,order.discount,previousGross/100,previousRefund/100)/100;
      }
      const request=await tx.returnRequest.create({data:{returnNo,orderId:order.id,userId:user.id,type:input.type,reason:REASON_LABEL[input.reason]??input.reason,comment:input.comment||null,photos:photos.length?JSON.stringify(photos):null,items:JSON.stringify(input.items),allocationSnapshot:JSON.stringify(allocations),status:"requested",refundable}});
      for(const item of allocations)await tx.orderItem.update({where:{id:item.id},data:{qtyReturned:{increment:item.qty}}});
      return {order,request};
    });

    await notify(
      user.id,
      "return",
      `Request ${returnNo} raised`,
      `Your ${input.type} request for order ${order.orderNo} has been received. We review it within 24 hours.`
    );
    await audit(user, "return.create", "return", request.id, {
      after: { returnNo, orderId: order.id, type: input.type, reason: input.reason },
    });

    return json({ request: { ...request, photos } }, 201);
  });
}

/** Backward-compatible private upload endpoint for the existing return dialog. */
export async function PUT(req: Request) {
  return guarded(async()=>{
    const user=await requireUser();
    const body=z.object({photo:z.string().max(7_000_000)}).safeParse(await readUploadBody(req));
    if (!body.success) return json({error:"Invalid photo"},400);
    return json(await storePhoto(user,"returns",body.data.photo),201);
  });
}
