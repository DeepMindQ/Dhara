import { db } from "@/lib/db";
import { releaseBatches } from "./inventory";
import { queueBusinessEmail } from "./outbox";
export const PRE_DISPATCH = ["payment_pending","payment_failed","placed","confirmed","processing","ready"];
type AdminCancellation={expectedUpdatedAt?:string;actor:{id:string;name:string;role:string}};
export async function cancelUnpaidOrder(orderId:string,reason:string,allowed:string[]=PRE_DISPATCH,admin?:AdminCancellation) {
  return db.$transaction(async tx=>{
    const locked=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
    if (!locked.length) return false;
    const order=await tx.order.findUnique({where:{id:orderId},include:{items:true,payments:true}});
    if (!order || (admin?.expectedUpdatedAt&&order.updatedAt.toISOString()!==admin.expectedUpdatedAt) || !allowed.includes(order.status) || order.payments.some(p=>["success","refunded","partially_refunded"].includes(p.status))) return false;
    if(order.couponCode)await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "code" = ${order.couponCode} FOR UPDATE`;
    await tx.order.update({where:{id:order.id},data:{status:"cancelled",cancelledAt:new Date(),cancelReason:reason}});
    await tx.orderEvent.create({data:{orderId:order.id,kind:"status",status:"cancelled",actorName:admin?.actor.name??"System",detail:reason}});
    await tx.$queryRaw`SELECT set_config('dhara.stock_reference',${order.orderNo},true)`;
    await releaseBatches(tx,order.items.map(i=>({batchId:i.batchId,qty:i.qty-i.qtyCancelled})).sort((a,b)=>(a.batchId??"").localeCompare(b.batchId??"")));
    for (const item of order.items) await tx.orderItem.update({where:{id:item.id},data:{qtyCancelled:item.qty}});
    await tx.payment.updateMany({where:{orderId,status:{in:["created","pending"]}},data:{status:"failed",failureReason:reason}});
    if(order.couponCode) await tx.coupon.updateMany({where:{code:order.couponCode,usedCount:{gt:0}},data:{usedCount:{decrement:1}}});
    await queueBusinessEmail(tx,"cancel:"+order.id,order.email,"cancelled",{name:order.customerName,orderNo:order.orderNo,reason:" — "+reason,refundNote:""});
    if(admin){
      await tx.auditLog.create({data:{actorId:admin.actor.id,actorName:admin.actor.name,actorRole:admin.actor.role,action:"order.admin_cancel",entity:"order",entityId:order.id,before:JSON.stringify({status:order.status}),after:JSON.stringify({status:"cancelled",reason})}});
      if(order.userId)await tx.notification.create({data:{userId:order.userId,type:"cancellation",title:`Order ${order.orderNo} cancelled`,body:`Cancelled by the store (${reason}). No payment refund was initiated.`}});
    }
    return true;
  });
}
