// Shared checkout policy; no database or browser dependencies.
export type CheckoutPolicy={shippingFee:number;freeShippingThreshold:number;codEnabled:boolean;deliveryPinPrefixes:string;deliverySlaDays:number;minShelfLifeDays:number};
export function shippingForPolicy(subtotal:number,policy:Pick<CheckoutPolicy,"shippingFee"|"freeShippingThreshold">){return subtotal===0||subtotal>=policy.freeShippingThreshold?0:policy.shippingFee;}
export function sameCheckoutPolicy(a:CheckoutPolicy,b:CheckoutPolicy){
 return a.shippingFee===b.shippingFee&&a.freeShippingThreshold===b.freeShippingThreshold&&a.codEnabled===b.codEnabled&&a.deliveryPinPrefixes===b.deliveryPinPrefixes&&a.deliverySlaDays===b.deliverySlaDays&&a.minShelfLifeDays===b.minShelfLifeDays;
}
export const BUYER_CANCEL_STATUSES=["placed","confirmed","processing","ready","payment_pending"];
export const buyerCancelEligible=(status:string)=>BUYER_CANCEL_STATUSES.includes(status);
