import {paise} from "@/lib/money";
type Item={id:string;name:string;packLabel:string;qty:number;qtyCancelled:number;qtyReturned:number;unitPrice:number};
type Requested={name:string;packLabel:string;qty:number};
export function allocateReturn(items:Item[],requested:Requested[]){
 const groups=new Map<string,Requested>();
 for(const line of requested){
  const key=JSON.stringify([line.name,line.packLabel]);
  if(groups.has(key)) throw Error("Combine duplicate return items");
  groups.set(key,line);
 }
 const allocations:{id:string;qty:number;gross:number}[]=[];
 for(const line of groups.values()){
  let left=line.qty;
  if(!Number.isSafeInteger(left)||left<=0) throw Error("Invalid return quantity");
  for(const item of items.filter(i=>i.name===line.name&&i.packLabel===line.packLabel).sort((a,b)=>a.id.localeCompare(b.id))){
   const available=Math.max(0,item.qty-item.qtyCancelled-item.qtyReturned);
   const qty=Math.min(left,available);
   if(qty>0){allocations.push({id:item.id,qty,gross:qty*paise(item.unitPrice)/100});left-=qty;}
   if(!left)break;
  }
  if(left)throw Error("Return quantity exceeds remaining delivered units");
 }
 return allocations;
}
