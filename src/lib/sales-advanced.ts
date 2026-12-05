import {paise} from "./money";
import {istDate,excludedOrderStatuses} from "./sales-intelligence";
import {splitDiscount} from "./promotions-engine";
export type SalesItem={id:string;productId:string|null;name:string;packLabel:string;qty:number;qtyCancelled:number;lineTotal:number;product?:{category:string;name:string}|null};
export type SalesRefund={amount:number;returnReq:{type:string;status:string;allocationSnapshot:string|null}|null};
export type AdvancedOrder={orderNo:string;createdAt:Date;source:string;city:string;status:string;subtotal:number;discount:number;financialSnapshot:string|null;items:SalesItem[];refunds:SalesRefund[]};
type Evidence={id:string;qty:number;netPaise:number};
const safe=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const share=(net:number,qty:number,units:number)=>Number(BigInt(net)*BigInt(units)/BigInt(qty));
// v2 and new v1 orders include a direct immutable mapping. Older v1 records
// have no item mapping; proportional allocation is explicitly an estimate.
export function merchandiseEvidence(o:AdvancedOrder):{values:Map<string,number>;quality:"exact"|"estimated"|"unknown"}{
 const unknown={values:new Map<string,number>(),quality:"unknown" as const};
 try{
 const gross=o.items.map(i=>paise(i.lineTotal)),total=paise(o.subtotal),discount=paise(o.discount);
 if(!o.items.length||!o.items.every(i=>Number.isSafeInteger(i.qty)&&i.qty>0&&safe(i.qtyCancelled)&&i.qtyCancelled<=i.qty)||!gross.every(safe)||!safe(total)||!safe(discount)||discount>total||gross.reduce((a,b)=>a+b,0)!==total)return unknown;
 const s=o.financialSnapshot?JSON.parse(o.financialSnapshot):null;
 if(s?.itemValues!==undefined){
  const entries=s.itemValues as Evidence[];if(!Array.isArray(entries)||entries.length!==o.items.length||new Set(entries.map(x=>x.id)).size!==entries.length||!o.items.every((i,j)=>entries.some(v=>v.id===i.id&&v.qty===i.qty&&safe(v.netPaise)&&v.netPaise<=gross[j]))||entries.reduce((a,b)=>a+b.netPaise,0)!==total-discount)return unknown;
  return {values:new Map(entries.map(v=>[v.id,v.netPaise])),quality:"exact"};
 }
 if(s?.version===2)return unknown;
 if(s&&(s.version!==1||s.subtotalPaise!==total||s.discountPaise!==discount))return unknown;
 const allocated=splitDiscount(gross,discount);
 return {values:new Map(o.items.map((i,j)=>[i.id,gross[j]-allocated[j]])),quality:discount===0?"exact":"estimated"};
 }catch{return unknown;}
}
// Refunds are actual completed financial records only. A refund with no valid
// product allocation remains unallocated; do not guess a SKU for manual refunds.
function refundEvidence(o:AdvancedOrder,values:Map<string,number>){
 const attributed=new Map<string,number>();let unallocated=0,completed=0;
 for(const r of o.refunds){
  const amount=paise(r.amount);if(!safe(amount))continue;completed+=amount;
  try{
   const a=JSON.parse(r.returnReq?.allocationSnapshot??"null") as {id:string;qty:number}[];
   if(r.returnReq?.type!=="return"||r.returnReq.status!=="completed"||!Array.isArray(a)||!a.length||new Set(a.map(x=>x.id)).size!==a.length)throw Error("Missing return allocation");
   const weights=a.map(x=>{const i=o.items.find(i=>i.id===x.id),v=values.get(x.id);if(!i||v===undefined||!safe(x.qty)||x.qty<1||x.qty>i.qty-i.qtyCancelled)throw Error("Invalid allocation");return share(v,i.qty,x.qty);});
   // Rounding can be one paise above a floor share; use exact gross weights
   // for proportional distribution of recorded refunds, not estimated amounts.
   const sum=weights.reduce((a,b)=>a+b,0);if(!sum||amount>sum+a.length)throw Error("Refund exceeds allocated merchandise evidence");
   const available=a.map((x,j)=>Math.min(weights[j]+1,Math.max(0,share(values.get(x.id)??0,o.items.find(i=>i.id===x.id)!.qty,o.items.find(i=>i.id===x.id)!.qty-o.items.find(i=>i.id===x.id)!.qtyCancelled)-(attributed.get(x.id)??0))));
   if(available.reduce((a,b)=>a+b,0)<amount)throw Error("Cumulative refund exceeds item value");
   const parts=splitDiscount(available,amount);
   a.forEach((x,j)=>attributed.set(x.id,(attributed.get(x.id)??0)+parts[j]));
  }catch{unallocated+=amount;}
 }
 return {attributed,unallocated,completed};
}
type Metric={key:string;label:string;category:string;productId:string|null;pack:string|null;level:"category"|"product"|"pack";gross:number;discount:number;refund:number;net:number;units:number;orders:Set<string>;exact:number;estimated:number;unknown:number};
function aggregate(orders:AdvancedOrder[],productFilter:string){
 const groups=new Map<string,Metric>();let unallocated=0,completed=0,excluded=0,unknownOrders=0,exactOrders=0,estimatedOrders=0;
 const add=(m:Pick<Metric,"key"|"label"|"category"|"productId"|"pack"|"level">,o:AdvancedOrder,i:SalesItem,gross:number,net:number|null,refund:number,quality:string)=>{
  const r=groups.get(m.key)??{...m,gross:0,discount:0,refund:0,net:0,units:0,orders:new Set<string>(),exact:0,estimated:0,unknown:0};
  r.orders.add(o.orderNo);r.units+=i.qty-i.qtyCancelled;r.gross+=gross;
  if(net===null)r.unknown++;else{r.discount+=gross-net;r.refund+=refund;r.net+=net-refund;if(quality==="exact")r.exact++;else r.estimated++;}
  groups.set(m.key,r);
 };
 const totals={gross:0,discount:0,attributedRefund:0,net:0,units:0,orders:0,unknownGross:0};
 for(const o of orders){
  if(excludedOrderStatuses.includes(o.status)){excluded++;continue;}
  const selected=o.items.filter(i=>!productFilter||i.productId===productFilter);if(!selected.length)continue;
  const ev=merchandiseEvidence(o),r=refundEvidence(o,ev.values);unallocated+=r.unallocated;completed+=r.completed;
  if(ev.quality==="exact")exactOrders++;else if(ev.quality==="estimated")estimatedOrders++;else unknownOrders++;
  totals.orders++;
  for(const i of selected){const qty=i.qty-i.qtyCancelled;if(qty<=0)continue;
   const gross=share(paise(i.lineTotal),i.qty,qty),value=ev.values.get(i.id),net=value===undefined?null:share(value,i.qty,qty),refund=r.attributed.get(i.id)??0;
   // Current category classification; immutable product name and pack label from order.
   const category=i.product?.category??"Unclassified",id=i.productId??"legacy:"+i.name,productLabel=i.product?.name??i.name;
   const catKey=JSON.stringify([category]),productKey=JSON.stringify([category,id]),packKey=JSON.stringify([category,id,i.packLabel]);
   add({key:catKey,label:category,category,productId:null,pack:null,level:"category"},o,i,gross,net,refund,ev.quality);
   add({key:productKey,label:productLabel,category,productId:id,pack:null,level:"product"},o,i,gross,net,refund,ev.quality);
   add({key:packKey,label:i.packLabel,category,productId:id,pack:i.packLabel,level:"pack"},o,i,gross,net,refund,ev.quality);
   totals.gross+=gross;totals.units+=qty;if(net===null)totals.unknownGross+=gross;else{totals.discount+=gross-net;totals.attributedRefund+=refund;totals.net+=net-refund;}
  }
 }
 return {groups,totals,unallocated,completed,excluded,unknownOrders,exactOrders,estimatedOrders};
}
export function comparativeMerchandise(current:AdvancedOrder[],prior:AdvancedOrder[],product=""){
 const a=aggregate(current,product),b=aggregate(prior,product);
 const money=(m:Metric|undefined)=>m?{gross:m.gross/100,discount:m.discount/100,refund:m.refund/100,net:m.net/100,units:m.units,orders:m.orders.size,exact:m.exact,estimated:m.estimated,unknown:m.unknown}:{gross:0,discount:0,refund:0,net:0,units:0,orders:0,exact:0,estimated:0,unknown:0};
 const keys=new Set([...a.groups.keys(),...b.groups.keys()]);
 const rows=[...keys].map(key=>{const m=(a.groups.get(key)??b.groups.get(key))!,now=money(a.groups.get(key)),previous=money(b.groups.get(key));return {key,label:m.label,level:m.level,category:m.category,productId:m.productId,pack:m.pack,...now,previousNet:previous.net,previousOrders:previous.orders,delta:now.net-previous.net,change:previous.net>0?(now.net-previous.net)/previous.net*100:null};}).sort((x,y)=>y.net-x.net||x.label.localeCompare(y.label));
 const summary=(x:ReturnType<typeof aggregate>)=>({...x.totals,gross:x.totals.gross/100,discount:x.totals.discount/100,attributedRefund:x.totals.attributedRefund/100,net:x.totals.net/100,unknownGross:x.totals.unknownGross/100,unallocatedRefund:x.unallocated/100,completedRefund:x.completed/100,exactOrders:x.exactOrders,estimatedOrders:x.estimatedOrders,unknownOrders:x.unknownOrders});
 return {current:summary(a),previous:summary(b),rows,change:b.totals.net>0?(a.totals.net-b.totals.net)/b.totals.net*100:null};
}
const month=(d:Date)=>istDate(d).slice(0,7);
const monthNo=(s:string)=>Number(s.slice(0,4))*12+Number(s.slice(5,7))-1;
const fromNo=(n:number)=>String(Math.floor(n/12)).padStart(4,"0")+"-"+String(n%12+1).padStart(2,"0");
export function retentionCohorts(activity:{userId:string;createdAt:Date}[],firstPurchases:Map<string,Date>,asOf:Date,months=12){
 const last=monthNo(month(asOf)),start=last-months+1,groups=new Map<string,{size:number;sets:Set<string>[]}>();
 for(let n=start;n<=last;n++)groups.set(fromNo(n),{size:0,sets:Array.from({length:months},()=>new Set<string>())});
 for(const [id,first] of firstPurchases){if(+first>+asOf)continue;const row=groups.get(month(first));if(row){row.size++;row.sets[0].add(id);}}
 for(const o of activity){if(+o.createdAt>+asOf)continue;const first=firstPurchases.get(o.userId);if(!first||+o.createdAt<+first)continue;const row=groups.get(month(first)),offset=monthNo(month(o.createdAt))-monthNo(month(first));if(row&&offset>=0&&offset<months)row.sets[offset].add(o.userId);}
 return [...groups].map(([cohort,r])=>({cohort,size:r.size,months:r.sets.map((ids,i)=>monthNo(cohort)+i>last?null:{customers:ids.size,percent:r.size?ids.size/r.size*100:null,partial:monthNo(cohort)+i===last})}));
}
