import {db} from "@/lib/db";
import type {Prisma} from "@prisma/client";
import {createHash} from "node:crypto";
import {evaluatePromotions,splitDiscount,type PromotionRule,type PromoLine} from "@/lib/promotions-engine";
import {paise} from "@/lib/money";
import {json} from "@/lib/server/auth";
import {validateCoupon,shippingFor,packsOf} from "@/lib/server/orders";
export const PROMOTION_PREFIX="promotion-rule:";
type Reader=Pick<Prisma.TransactionClient,"setting"|"product"|"coupon"|"order">;
export async function promotionRules(client:Pick<Prisma.TransactionClient,"setting">=db){
 const rows=await client.setting.findMany({where:{key:{startsWith:PROMOTION_PREFIX}},take:101});if(rows.length>100)throw Error("Promotion register capacity exceeded");return rows.map(r=>JSON.parse(r.value) as PromotionRule);
}
export async function resolvePromotionLines(items:{productId:string;packId:string;qty:number}[],client:Reader=db){
 const seen=new Set<string>(),lines:PromoLine[]=[];
 for(const i of items){const p=await client.product.findFirst({where:{isActive:true,OR:[{id:i.productId},{slug:i.productId}]}}),pk=p&&packsOf(p).find(pk=>pk.id===i.packId);if(!p||!pk)throw json({error:"Basket item unavailable"},409);const key=JSON.stringify([p.id,pk.id]);if(seen.has(key))throw json({error:"Duplicate basket item"},400);seen.add(key);lines.push({productId:p.id,packId:pk.id,category:p.category,qty:i.qty,unitPrice:pk.price,taxRate:p.taxRate});}
 return lines;
}
export async function promotionPrice(lines:PromoLine[],code:string,customerId:string|null,client:Reader=db,now=new Date()){
 const promo=evaluatePromotions(lines,await promotionRules(client),now),subtotal=promo.gross.reduce((n,v)=>n+v,0),remaining=promo.net.reduce((n,v)=>n+v,0);
 let couponPaise=0,couponId:string|undefined;
 if(code){if(!promo.allowCoupon)throw json({error:"The active promotion does not allow coupons"},400);
 const c=await validateCoupon(code,remaining/100,client,{lines,customerId});if(!c.ok)throw json({error:c.error??"Coupon unavailable"},400);
 couponPaise=paise(c.discount);if(promo.applied.length&&couponPaise>=remaining)throw json({error:"Coupon would reduce merchandise total to zero"},400);couponId=c.couponId;}
 const couponAllocation=splitDiscount(promo.net,couponPaise),net=promo.net.map((v,i)=>v-couponAllocation[i]);
 const fingerprint=createHash("sha256").update(JSON.stringify({lines:lines.map(l=>[l.productId,l.packId,l.category,l.qty,paise(l.unitPrice),l.taxRate]),applied:promo.applied,code,couponId,couponPaise,net})).digest("hex");
 return {...promo,subtotalPaise:subtotal,net,couponPaise,couponId,fingerprint,totalDiscountPaise:promo.discountPaise+couponPaise};
}
export async function publicPromotionQuote(lines:PromoLine[],code:string,customerId:string|null){
 const p=await promotionPrice(lines,code,customerId),shipping=paise(await shippingFor(p.subtotalPaise/100));
 return {lines:lines.map(l=>({unitPrice:l.unitPrice,qty:l.qty})),fingerprint:p.fingerprint,subtotal:p.subtotalPaise/100,promotionDiscount:p.discountPaise/100,couponDiscount:p.couponPaise/100,shipping:shipping/100,total:(p.subtotalPaise-p.totalDiscountPaise+shipping)/100,allowCoupon:p.allowCoupon,offers:p.applied.map(a=>({name:a.name,discount:a.discountPaise/100}))};
}
export function allocatedMoney(lines:PromoLine[],net:number[],shipping:number){
 const items=lines.map((l,i)=>{const gross=paise(l.unitPrice)*l.qty,n=net[i],d=100+l.taxRate;if(!Number.isSafeInteger(n)||n<0||n>gross||!Number.isInteger(l.taxRate)||l.taxRate<0||l.taxRate>100)throw Error("Invalid promotion accounting");const tax=Number((BigInt(n)*BigInt(l.taxRate)*BigInt(2)+BigInt(d))/(BigInt(d)*BigInt(2)));return {grossPaise:gross,discountPaise:gross-n,netPaise:n,taxPaise:tax,taxablePaise:n-tax,taxRate:l.taxRate};});
 const subtotalPaise=items.reduce((n,l)=>n+l.grossPaise,0),discountPaise=items.reduce((n,l)=>n+l.discountPaise,0),shippingPaise=paise(shipping);
 return {version:2,subtotalPaise,discountPaise,shippingPaise,totalPaise:subtotalPaise-discountPaise+shippingPaise,merchandiseTaxPaise:items.reduce((n,l)=>n+l.taxPaise,0),items};
}
