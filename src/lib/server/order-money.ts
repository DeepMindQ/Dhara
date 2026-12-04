// Exact merchandise accounting in paise for whole-rupee catalogue inputs.
import {paise} from "@/lib/money";
export type MoneyLine={lineTotal:number;taxRate:number};
export function orderMoney(lines:MoneyLine[],discount:number,shipping:number){
 const gross=lines.map(l=>paise(l.lineTotal));
 const subtotal=gross.reduce((a,b)=>a+b,0),discountPaise=paise(discount),shippingPaise=paise(shipping);
 if(![...gross,subtotal,discountPaise,shippingPaise].every(n=>Number.isSafeInteger(n)&&n>=0)||subtotal<=0||discountPaise>subtotal) throw Error("Invalid money inputs");
 const fractions=gross.map((g,i)=>({i,base:Number(BigInt(g)*BigInt(discountPaise)/BigInt(subtotal)),rem:BigInt(g)*BigInt(discountPaise)%BigInt(subtotal)}));
 let remaining=discountPaise-fractions.reduce((n,x)=>n+x.base,0);
 const ranked=[...fractions].sort((a,b)=>a.rem===b.rem?a.i-b.i:a.rem>b.rem?-1:1);
 for(const x of ranked) if(remaining>0){x.base++;remaining--;}
 const items=lines.map((l,i)=>{
   if(!Number.isSafeInteger(l.taxRate)||l.taxRate<0||l.taxRate>100) throw Error("Invalid tax rate");
   const net=gross[i]-fractions[i].base;
   const divisor=100+l.taxRate;
   const tax=Number((BigInt(net)*BigInt(l.taxRate)*BigInt(2)+BigInt(divisor))/(BigInt(2)*BigInt(divisor)));
   return {grossPaise:gross[i],discountPaise:fractions[i].base,netPaise:net,taxPaise:tax,taxablePaise:net-tax,taxRate:l.taxRate};
 });
 return {version:1,subtotalPaise:subtotal,discountPaise,shippingPaise,totalPaise:subtotal-discountPaise+shippingPaise,merchandiseTaxPaise:items.reduce((n,x)=>n+x.taxPaise,0),items};
}
