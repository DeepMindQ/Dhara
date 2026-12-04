import {z} from "zod";
import {paise,validMoney} from "./money";
const amount=z.number().min(0).max(1000000).refine(validMoney);
const percent=z.number().int().min(1).max(100);
export const promotionRuleSchema=z.object({
 name:z.string().trim().min(2).max(80),enabled:z.boolean(),kind:z.enum(["bogo","tiered","percent","fixed"]),scope:z.enum(["all","category","product"]),target:z.string().trim().max(120),
 minSpend:amount,priority:z.number().int().min(1).max(1000),stackable:z.boolean(),allowCoupon:z.boolean(),
 startsAt:z.string().datetime({offset:true}).nullable(),endsAt:z.string().datetime({offset:true}).nullable(),maxDiscount:amount.nullable(),
 percent:percent,amount:amount,buyQty:z.number().int().min(1).max(20),getQty:z.number().int().min(1).max(20),
 tiers:z.array(z.object({minSpend:amount,percent})).max(10),
}).superRefine((r,ctx)=>{if(r.scope!=="all"&&!r.target)ctx.addIssue({code:"custom",message:"Choose a target",path:["target"]});if(r.startsAt&&r.endsAt&&+new Date(r.startsAt)>=+new Date(r.endsAt))ctx.addIssue({code:"custom",message:"End must follow start",path:["endsAt"]});if(r.kind==="fixed"&&r.amount<=0)ctx.addIssue({code:"custom",message:"Enter a positive discount",path:["amount"]});if(r.kind==="tiered"&&(!r.tiers.length||new Set(r.tiers.map(t=>t.minSpend)).size!==r.tiers.length))ctx.addIssue({code:"custom",message:"Enter unique tier thresholds",path:["tiers"]});if(r.maxDiscount!==null&&r.maxDiscount<=0)ctx.addIssue({code:"custom",message:"Discount cap must be positive",path:["maxDiscount"]});});
export type RuleInput=z.infer<typeof promotionRuleSchema>;
export type PromotionRule=RuleInput&{id:string;revision:number};
export type PromoLine={productId:string;packId:string;category:string;qty:number;unitPrice:number;taxRate:number};
export type AppliedPromotion={id:string;revision:number;name:string;discountPaise:number;allocations:number[];allowCoupon:boolean};
export function splitDiscount(weights:number[],discount:number){
 const sum=weights.reduce((a,b)=>a+b,0);if(!weights.every(x=>Number.isSafeInteger(x)&&x>=0)||!Number.isSafeInteger(discount)||discount<0||discount>sum)throw Error("Invalid discount allocation");if(!sum)return weights.map(()=>0);
 const parts=weights.map((w,i)=>({i,n:Number(BigInt(w)*BigInt(discount)/BigInt(sum)),r:BigInt(w)*BigInt(discount)%BigInt(sum)}));let remaining=discount-parts.reduce((n,p)=>n+p.n,0);
 for(const p of [...parts].sort((a,b)=>a.r===b.r?a.i-b.i:a.r>b.r?-1:1)){if(remaining>0){p.n++;remaining--;}}
 return parts.map(p=>p.n);
}
const pct=(n:number,p:number)=>Number((BigInt(n)*BigInt(p)+BigInt(50))/BigInt(100));
export function evaluatePromotions(lines:PromoLine[],rules:PromotionRule[],now:Date){
 const gross=lines.map(l=>paise(l.unitPrice)*l.qty),net=[...gross],applied:AppliedPromotion[]=[];
 if(!lines.every(l=>Number.isSafeInteger(l.qty)&&l.qty>0&&l.qty<=20)||gross.some(v=>!Number.isSafeInteger(v)||v<=0))throw Error("Invalid promotion basket");
 const ordered=rules.filter(r=>r.enabled&&(!r.startsAt||+new Date(r.startsAt)<=+now)&&(!r.endsAt||+new Date(r.endsAt)>+now)).sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
 let exclusive=false;
 for(const rule of ordered){
  if(exclusive||(!rule.stackable&&applied.length))continue;
  const eligible=lines.map((l,i)=>rule.scope==="all"||rule.scope==="category"&&l.category===rule.target||rule.scope==="product"&&l.productId===rule.target?i:-1).filter(i=>i>=0);
  const spend=eligible.reduce((n,i)=>n+gross[i],0),remaining=eligible.reduce((n,i)=>n+net[i],0);
  if(!remaining||spend<paise(rule.minSpend))continue;
  let allocations=lines.map(()=>0);
  if(rule.kind==="bogo"){
   const units=eligible.reduce((n,i)=>n+lines[i].qty,0),free=Math.floor(units/(rule.buyQty+rule.getQty))*rule.getQty;let left=free;
   for(const i of [...eligible].sort((a,b)=>paise(lines[a].unitPrice)-paise(lines[b].unitPrice)||a-b)){const qty=Math.min(left,lines[i].qty);allocations[i]=Math.min(net[i],pct(Math.floor(net[i]*qty/lines[i].qty),rule.percent));left-=qty;if(!left)break;}
  }else{
   const tier=rule.kind==="tiered"?[...rule.tiers].filter(t=>spend>=paise(t.minSpend)).sort((a,b)=>b.minSpend-a.minSpend)[0]:undefined;
   if(rule.kind==="tiered"&&!tier)continue;
   const total=rule.kind==="fixed"?Math.min(remaining,paise(rule.amount)):pct(remaining,tier?.percent??rule.percent);
   allocations=splitDiscount(lines.map((_,i)=>eligible.includes(i)?net[i]:0),total);
  }
  let discount=allocations.reduce((n,v)=>n+v,0);
  if(rule.maxDiscount!==null&&discount>paise(rule.maxDiscount)){discount=paise(rule.maxDiscount);allocations=splitDiscount(allocations,discount);}
  if(!discount)continue;
  // Never reduce the payable merchandise total to zero; zero-price checkout is not supported.
  const max=Math.max(0,net.reduce((n,v)=>n+v,0)-1);
  if(discount>max){discount=max;allocations=splitDiscount(allocations,discount);}
  if(!discount)continue;
  allocations.forEach((v,i)=>net[i]-=v);
  applied.push({id:rule.id,revision:rule.revision,name:rule.name,discountPaise:discount,allocations,allowCoupon:rule.allowCoupon});exclusive=!rule.stackable;
 }
 return {gross,net,applied,discountPaise:gross.reduce((n,v,i)=>n+v-net[i],0),allowCoupon:applied.every(p=>p.allowCoupon)};
}
