import {db} from "@/lib/db";
import {guarded,json,requireUser} from "@/lib/server/auth";
import {getSettings} from "@/lib/server/settings";
import {packAvailability} from "@/lib/server/inventory";
import {packsOf} from "@/lib/server/orders";
import {repeatPurchase} from "@/lib/customer-purchases";
import {env} from "@/lib/env";
const itemSelect={productId:true,name:true,packLabel:true,sku:true,qty:true,qtyCancelled:true,qtyReturned:true,batch:{select:{packId:true}}} as const;
export async function GET(req:Request){return guarded(async()=>{
 const user=await requireUser();if(user.role!=="CUSTOMER")return json({error:"Customer account required"},403);
 const q=new URL(req.url).searchParams,mode=q.get("mode")??"overview",id=q.get("order")??"";
 if(!["overview","repeat","suggestions"].includes(mode)||id.length>120)return json({error:"Invalid purchase request"},400);
 const settings=await getSettings(),now=new Date();
 if(mode==="overview"){
 const [orders,unread]=await db.$transaction([db.order.findMany({where:{userId:user.id},select:{id:true,orderNo:true,status:true,total:true,createdAt:true,deliveredAt:true,invoiceNo:true,payments:{select:{status:true,amount:true}},items:{select:{qty:true,qtyCancelled:true,qtyReturned:true}},refunds:{select:{id:true,refundNo:true,amount:true,status:true,reference:true,processedAt:true}},returnRequests:{select:{status:true}}},orderBy:{createdAt:"desc"},take:5001}),db.notification.count({where:{userId:user.id,read:false}})]);
 if(orders.length>5000)return json({error:"Purchase history exceeds supported dashboard volume; contact support"},422);
 const eligible=orders.filter(o=>o.status==="delivered"&&(!env.isProduction||o.deliveredAt)&&(!o.deliveredAt||+now-+o.deliveredAt<=settings.returnWindowDays*86400000)&&o.items.some(i=>i.qty>i.qtyCancelled+i.qtyReturned)&&!o.returnRequests.some(r=>["requested","approved","picked_up","replacement_shipped"].includes(r.status))).map(o=>o.id);
 const refunds=orders.flatMap(o=>o.refunds.map(r=>({...r,orderNo:o.orderNo,orderId:o.id}))).sort((a,b)=>+(b.processedAt??new Date(0))-+(a.processedAt??new Date(0)));
 return json({returnEligible:eligible,returnWindowDays:settings.returnWindowDays,refunds,unread,asOf:now.toISOString()});
 }
 const orders=mode==="repeat"?await db.order.findMany({where:{userId:user.id,id,status:{in:["delivered","returned"]}},select:{id:true,orderNo:true,items:{select:itemSelect}}}):await db.order.findMany({where:{userId:user.id,status:{in:["delivered","returned"]}},orderBy:{createdAt:"desc"},take:20,select:{id:true,orderNo:true,items:{select:itemSelect}}});
 if(mode==="repeat"&&!orders.length)return json({error:"Delivered purchase not found"},404);
 const lines=orders.flatMap(o=>o.items);if(lines.length>3000)return json({error:"Purchase exceeds supported repeat basket size"},422);
 const productIds=[...new Set(lines.flatMap(l=>l.productId?[l.productId]:[]))],rows=await db.product.findMany({where:{id:{in:productIds}},select:{id:true,slug:true,name:true,image:true,isActive:true,packs:true}}),products=rows.map(p=>({...p,packs:packsOf(p)})),stock=await packAvailability(productIds,settings.minShelfLifeDays),result=repeatPurchase(lines,products,stock);
 return json({orderNo:orders[0]?.orderNo??null,lines:mode==="suggestions"?result.filter(l=>l.item).sort((a,b)=>b.requested-a.requested||a.name.localeCompare(b.name)).slice(0,6).map(l=>({...l,item:{...l.item!,qty:1},quantity:1,reason:null})):result,asOf:now.toISOString(),basis:mode==="suggestions"?"Recent delivered purchase history; current catalogue and stock":"Current catalogue prices and sellable stock; no previous discount, shipping or promotion carried forward"});
 });}
