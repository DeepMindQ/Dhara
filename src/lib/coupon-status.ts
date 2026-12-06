export type CouponStatus="paused"|"scheduled"|"expired"|"exhausted"|"active";
export function couponStatus(c:{active:boolean;validFrom:string|null;validTo:string|null;maxUses:number|null;usedCount:number},now:number):CouponStatus{
 if(!c.active)return "paused";
 if(c.validTo&&Date.parse(c.validTo)<now)return "expired";
 if(c.maxUses!==null&&c.usedCount>=c.maxUses)return "exhausted";
 if(c.validFrom&&Date.parse(c.validFrom)>now)return "scheduled";
 return "active";
}
