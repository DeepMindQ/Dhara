// Verify raw HMAC before parsing. Claim events atomically and permit retry
// after errors or expired claims. State transitions themselves are idempotent.
import { db } from "@/lib/db";
import { createHash,randomUUID } from "node:crypto";
import { verifyWebhookSignature,rupeesToPaise } from "@/lib/server/razorpay";
import { markPaymentCaptured,markPaymentFailed } from "@/lib/server/payments";
import { env } from "@/lib/env";
import { Prisma } from "@prisma/client";
import {paise,sumPaise} from "@/lib/money";
import { queueBusinessEmail } from "@/lib/server/outbox";
type Entity={id?:string;order_id?:string;payment_id?:string;method?:string;error_description?:string;amount?:number;currency?:string;status?:string};
type Event={id?:string;event:string;payload?:{payment?:{entity?:Entity};refund?:{entity?:Entity}}};
export async function POST(req:Request){
  if(!env.razorpayWebhookConfigured || (!env.razorpayEnabled && !env.paymentSimulation)) return Response.json({error:"Webhook not configured"},{status:503});
  if(Number(req.headers.get("content-length")??0)>256000) return Response.json({error:"Payload too large"},{status:413});
  const raw=await req.text();
  if(Buffer.byteLength(raw)>256000) return Response.json({error:"Payload too large"},{status:413});
  if(!verifyWebhookSignature(raw,req.headers.get("x-razorpay-signature")??"")) return Response.json({error:"Invalid signature"},{status:400});
  let event:Event;
  try{event=JSON.parse(raw);if(!event || typeof event.event!=="string") throw Error("bad event");}catch{return Response.json({error:"Invalid event"},{status:400});}
  const eventId=req.headers.get("x-razorpay-event-id")??event.id??createHash("sha256").update(raw).digest("hex");
  if(typeof eventId!=="string" || !/^[A-Za-z0-9_-]{1,128}$/.test(eventId)) return Response.json({error:"Invalid event identifier"},{status:400});
  const payloadHash=createHash("sha256").update(raw).digest("hex");
  // Store only selected fields and a hash, not full gateway PII.
  const p=event.payload?.payment?.entity,r=event.payload?.refund?.entity;
  const safePayload=JSON.stringify({payloadHash,event:event.event,paymentId:p?.id,orderId:p?.order_id,refundId:r?.id,amount:p?.amount??r?.amount});
  try{await db.webhookEvent.create({data:{id:eventId,type:event.event,payload:safePayload}});}
  catch(e){if(!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code!=="P2002") return Response.json({error:"Event persistence failed"},{status:500});}
  const prior=await db.webhookEvent.findUniqueOrThrow({where:{id:eventId}});
  if(prior.payload!==safePayload) return Response.json({error:"Event identity conflict"},{status:409});
  if(prior.status==="processed") return Response.json({ok:true,duplicate:true});
  const token=randomUUID(),now=new Date();
  const claim=await db.webhookEvent.updateMany({where:{id:eventId,OR:[{status:{in:["received","error"]}},{status:"processing",claimedAt:{lt:new Date(+now-300000)}}]},data:{status:"processing",claimedAt:now,claimToken:token}});
  if(claim.count!==1) return Response.json({error:"Event processing in progress"},{status:503});
  try{
    if(event.event==="payment.captured" || event.event==="order.paid"){
      if(!p?.id || !p.order_id) throw Error("Missing capture evidence");
      const result=await markPaymentCaptured({gatewayPaymentId:p.id,gatewayOrderId:p.order_id,evidence:p,method:p.method});
      if(!result.ok) throw Error(result.reason);
    }else if(event.event==="payment.failed"){
      if(!p?.id || !p.order_id) throw Error("Missing failure evidence");
      const result=await markPaymentFailed({gatewayPaymentId:p.id,gatewayOrderId:p.order_id,reason:p.error_description});
      if(!result.ok) throw Error(result.reason);
    }else if(event.event==="refund.processed"){
      if(!r?.id || !r.payment_id || r.status!=="processed" || r.currency!=="INR") throw Error("Missing refund evidence");
      const refund=await db.refund.findFirst({where:{gatewayRefundId:r.id},include:{payment:true,order:true}});
      if(!refund?.payment || refund.payment.gatewayPaymentId!==r.payment_id || rupeesToPaise(refund.amount)!==r.amount) throw Error("Unmatched refund evidence");
      await db.$transaction(async tx=>{
        await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${refund.orderId} FOR UPDATE`;
        const current=await tx.refund.findUniqueOrThrow({where:{id:refund.id}});
        if(current.status==="completed")return;
        if(current.status!=="processing")throw Error("Refund has no processing claim");
        await tx.refund.update({where:{id:refund.id},data:{status:"completed",processedAt:new Date(),reference:r.id}});
        const sum=await tx.refund.findMany({where:{paymentId:refund.paymentId,status:"completed"},select:{amount:true}});
        const total=sumPaise(sum.map(r=>r.amount));
        if(total>paise(refund.payment!.amount)) throw Error("Refund exceeds capture");
        await tx.payment.update({where:{id:refund.payment!.id},data:{status:total===paise(refund.payment!.amount)?"refunded":"partially_refunded"}});
        await queueBusinessEmail(tx,"refund:"+refund.id,refund.order.email,"refund_processed",{name:refund.order.customerName,amount:`₹${refund.amount}`,orderNo:refund.order.orderNo,status:"processed",reference:r.id??""});
        await tx.auditLog.create({data:{actorName:"Razorpay webhook",actorRole:"system",action:"refund.completed",entity:"refund",entityId:refund.id,before:JSON.stringify({status:current.status}),after:JSON.stringify({status:"completed",reference:r.id,amount:refund.amount})}});
        if(refund.order.userId)await tx.notification.create({data:{userId:refund.order.userId,type:"refund",title:"Refund "+refund.refundNo+" — completed",body:"Your refund of ₹"+refund.amount+" has been confirmed by the payment provider."}});
      });
    }
    await db.webhookEvent.updateMany({where:{id:eventId,claimToken:token},data:{status:"processed",processedAt:new Date(),error:null,claimToken:null}});
    return Response.json({ok:true});
  }catch(e){
    await db.webhookEvent.updateMany({where:{id:eventId,claimToken:token},data:{status:"error",error:e instanceof Error?e.message.slice(0,180):"Processing failed",claimToken:null}});
    return Response.json({error:"Processing failed; retry or reconcile"},{status:500});
  }
}
