import {paise} from "./money";
export const CHANNELS=["direct","search","social","email","whatsapp","paid","referral","other"] as const;
export type Channel=typeof CHANNELS[number];
export function acquisitionChannel(medium:string|null,hasReferrer:boolean):Channel{
 const m=(medium??"").trim().toLowerCase();
 if(["cpc","ppc","paid","paid_social","display"].includes(m))return "paid";
 if(["organic","search","seo"].includes(m))return "search";
 if(["social","social_media"].includes(m))return "social";
 if(m==="email"||m==="whatsapp"||m==="referral")return m;
 return m?"other":hasReferrer?"referral":"direct";
}
export type Visit={id:string;channel:string;startedAt:Date;viewedAt:Date|null;basketAt:Date|null;checkoutAt:Date|null};
export type AttributedOrder={visitId:string;status:string;total:number;createdAt:Date;payments:{amount:number;status:string}[];refunds:{amount:number;status:string}[];newBuyer:boolean};
export function marketingFunnel(visits:Visit[],orders:AttributedOrder[],asOf=new Date()) {
 const counts=(scope:Visit[])=>{const ids=new Set(scope.map(v=>v.id)),matched=orders.filter(o=>ids.has(o.visitId)&&!["cancelled","payment_pending","payment_failed"].includes(o.status)),converted=new Set(matched.map(o=>o.visitId)).size,net=matched.reduce((n,o)=>n+o.payments.filter(p=>["success","partially_refunded","refunded"].includes(p.status)).reduce((a,p)=>a+paise(p.amount),0)-o.refunds.filter(r=>r.status==="completed").reduce((a,r)=>a+paise(r.amount),0),0);
 const convertedIds=new Set(matched.map(o=>o.visitId));
 const completedWindow=scope.filter(v=>v.checkoutAt&&+asOf-+v.startedAt>=86400000),unconvertedCheckout=completedWindow.filter(v=>!convertedIds.has(v.id)).length;
 return {matureCheckout:completedWindow.length,unconvertedCheckout,unconvertedCheckoutRate:completedWindow.length?100*unconvertedCheckout/completedWindow.length:null,visits:scope.length,viewed:scope.filter(v=>v.viewedAt).length,basket:scope.filter(v=>v.basketAt).length,checkout:scope.filter(v=>v.checkoutAt).length,converted,orders:matched.length,newBuyerOrders:matched.filter(o=>o.newBuyer).length,orderValuePaise:matched.reduce((n,o)=>n+paise(o.total),0),netCollectedPaise:net,conversion:scope.length?100*converted/scope.length:null};};
 return {summary:counts(visits),channels:CHANNELS.map(channel=>({channel,...counts(visits.filter(v=>v.channel===channel))}))};
}

/** Confirmed order-line snapshots: attribution coverage, not product-view conversion.
 * Original line value is before order-level adjustments; never label it net revenue. */
export type ProductOrderLine={orderId:string;productId:string|null;name:string;packLabel:string;qty:number;qtyCancelled:number;qtyReturned:number;lineTotal:number};
export function productOrderEvidence(lines:ProductOrderLine[],attributedOrderIds:ReadonlySet<string>){
 const grouped=new Map<string,{product:string;pack:string;orders:Set<string>;attributed:Set<string>;orderedUnits:number;retainedUnits:number;originalLineValuePaise:number}>();
 for(const line of lines){
  const key=JSON.stringify([line.productId??line.name,line.packLabel]);
  let row=grouped.get(key);
  if(!row){row={product:line.name,pack:line.packLabel,orders:new Set(),attributed:new Set(),orderedUnits:0,retainedUnits:0,originalLineValuePaise:0};grouped.set(key,row);}
  row.orders.add(line.orderId);if(attributedOrderIds.has(line.orderId))row.attributed.add(line.orderId);
  row.orderedUnits+=line.qty;row.retainedUnits+=Math.max(0,line.qty-line.qtyCancelled-line.qtyReturned);row.originalLineValuePaise+=paise(line.lineTotal);
 }
 return [...grouped.values()].map(row=>({product:row.product,pack:row.pack,orders:row.orders.size,attributedOrders:row.attributed.size,orderedUnits:row.orderedUnits,retainedUnits:row.retainedUnits,originalLineValuePaise:row.originalLineValuePaise,attributionCoverage:row.orders.size?100*row.attributed.size/row.orders.size:null})).sort((a,b)=>b.originalLineValuePaise-a.originalLineValuePaise||a.product.localeCompare(b.product)||a.pack.localeCompare(b.pack));
}
