import { db } from "@/lib/db";
import { getSessionUser, json, guarded } from "@/lib/server/auth";
import { createCommerceOrder } from "@/lib/server/checkout";
import { env } from "@/lib/env";
export async function POST(req:Request){
 return guarded(async()=>{
 const user=await getSessionUser();
 if(env.isProduction&&(!user||user.role!=="CUSTOMER"))return json({error:"Sign in with a verified customer account before checkout"},401);
 return createCommerceOrder(req,user);
 });
}
export async function GET() {
  return guarded(async () => {
    const user = await getSessionUser();
    if (!user) return json({ error: "Please log in to view your orders" }, 401);
    const orders = await db.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        items: {include:{product:{select:{image:true,isActive:true}}}},
        payments: { orderBy: { createdAt: "desc" },select:{id:true,method:true,status:true,gatewayPaymentId:true,amount:true} },
        returnRequests: { select: { id: true, returnNo: true, status: true, type: true } },
        refunds:{select:{id:true,refundNo:true,amount:true,status:true,reference:true}},
        events:{where:{kind:{in:["created","status","payment"]}},select:{kind:true,status:true,createdAt:true},orderBy:{createdAt:"asc"},take:100},
      },
    });
    return json({orders:orders.map(({packingEvidence,handoverReference,deliveryReference,offlineKey,checkoutHash,checkoutKey,...order})=>{void packingEvidence;void handoverReference;void deliveryReference;void offlineKey;void checkoutHash;void checkoutKey;return {...order,items:order.items.map(({product,...item})=>({...item,image:product?.isActive?product.image:null}))};})});
  });
}
