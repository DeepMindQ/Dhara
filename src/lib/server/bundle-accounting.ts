import {paise} from "@/lib/money";
import {orderMoney} from "./order-money";
export type ResolvedLine={productId:string;packId:string;qty:number;unitPrice:number;taxRate:number;lineTotal:number};
export type PurchaseGroup={lines:ResolvedLine[];netPaise?:number};
export function mixedBundleMoney(groups:PurchaseGroup[],shipping:number){
 const merged=new Map<string,ResolvedLine&{discountPaise:number;netPaise:number}>();
 for(const g of groups){
  const gross=g.lines.reduce((n,l)=>n+paise(l.lineTotal),0),net=g.netPaise??gross;
  if(!Number.isSafeInteger(net)||net<=0||net>gross)throw Error("Bundle pricing changed; review the basket");
  const m=orderMoney(g.lines,(gross-net)/100,0);
  g.lines.forEach((line,i)=>{const key=JSON.stringify([line.productId,line.packId]),prev=merged.get(key),allocation=m.items[i];
   if(prev&&(prev.unitPrice!==line.unitPrice||prev.taxRate!==line.taxRate))throw Error("Inconsistent component price");
   const qty=(prev?.qty??0)+line.qty;if(qty>20)throw Error("Combined pack quantity exceeds 20");
   merged.set(key,{...line,qty,lineTotal:paise(line.unitPrice)*qty/100,discountPaise:(prev?.discountPaise??0)+allocation.discountPaise,netPaise:(prev?.netPaise??0)+allocation.netPaise});
  });
 }
 if(merged.size>30)throw Error("Expanded basket exceeds 30 distinct packs");
 const lines=[...merged.values()],subtotalPaise=lines.reduce((n,l)=>n+paise(l.lineTotal),0),discountPaise=lines.reduce((n,l)=>n+l.discountPaise,0),shippingPaise=paise(shipping);
 const items=lines.map(l=>{const net=l.netPaise,d=100+l.taxRate,tax=Number((BigInt(net)*BigInt(l.taxRate)*BigInt(2)+BigInt(d))/(BigInt(d)*BigInt(2)));return {grossPaise:paise(l.lineTotal),discountPaise:l.discountPaise,netPaise:net,taxPaise:tax,taxablePaise:net-tax,taxRate:l.taxRate};});
 return {lines,money:{version:2,subtotalPaise,discountPaise,shippingPaise,totalPaise:subtotalPaise-discountPaise+shippingPaise,merchandiseTaxPaise:items.reduce((n,l)=>n+l.taxPaise,0),items}};
}
export function quantityShare(net:number,totalQty:number,offset:number,qty:number){
 if(![net,totalQty,offset,qty].every(Number.isSafeInteger)||net<0||totalQty<1||offset<0||qty<0||offset+qty>totalQty)throw Error("Invalid quantity allocation");
 return Number(BigInt(net)*BigInt(offset+qty)/BigInt(totalQty)-BigInt(net)*BigInt(offset)/BigInt(totalQty));
}
export type ItemValue={id:string;qty:number;netPaise:number};
export function itemReturnValue(snapshot:ItemValue[],items:{id:string;qty:number;qtyReturned:number;qtyCancelled:number}[],allocations:{id:string;qty:number}[]){
 const values=new Map(snapshot.map(v=>[v.id,v]));
 if(values.size!==snapshot.length)throw Error("Duplicate item value evidence");
 return allocations.reduce((n,a)=>{const v=values.get(a.id),i=items.find(i=>i.id===a.id);if(!v||!i||v.qty!==i.qty||i.qtyReturned+a.qty>i.qty-i.qtyCancelled)throw Error("Missing or inconsistent return value evidence");return n+quantityShare(v.netPaise,v.qty,i.qtyReturned,a.qty);},0);
}
