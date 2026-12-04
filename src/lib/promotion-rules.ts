export type PromotionRule={audience:string;perCustomerLimit:number|null;eligibleCategory:string|null;eligibleProductId:string|null;minDeliveredOrders?:number;eligibleCustomerIds?:string[]};
export type PromotionLine={productId:string;category:string};
export type PromotionContext={lines:PromotionLine[];customerId:string|null;previousOrders?:number;deliveredOrders?:number;previousRedemptions?:number};
export function promotionRejection(rule:PromotionRule,ctx?:PromotionContext):string|null{
 if(!["all","first","repeat"].includes(rule.audience))return "Invalid promotion configuration";
 if(rule.eligibleCategory||rule.eligibleProductId){if(!ctx?.lines.length)return "Validate this offer against your basket";if(ctx.lines.some(l=>Boolean(rule.eligibleCategory&&l.category!==rule.eligibleCategory||rule.eligibleProductId&&l.productId!==rule.eligibleProductId)))return "Every item in the basket must qualify for this offer";}
 if(rule.audience!=="all"||rule.perCustomerLimit!==null||(rule.minDeliveredOrders??0)>0||rule.eligibleCustomerIds?.length){
 if(!ctx?.customerId)return "Sign in with an eligible customer account";
 if(rule.eligibleCustomerIds?.length&&!rule.eligibleCustomerIds.includes(ctx.customerId))return "This offer is not available to your account";
 if((rule.minDeliveredOrders??0)>0&&(ctx.deliveredOrders??-1)<rule.minDeliveredOrders!)return "This offer requires more completed deliveries";
 if(rule.audience==="first"&&(ctx.previousOrders===undefined||ctx.previousOrders>0))return "This offer is for first orders only";
 if(rule.audience==="repeat"&&!(ctx.deliveredOrders&&ctx.deliveredOrders>0))return "This offer requires a previous delivered order";
 if(rule.perCustomerLimit!==null&&(ctx.previousRedemptions===undefined||ctx.previousRedemptions>=rule.perCustomerLimit))return "Your redemption limit has been reached";
 }
 return null;
}
