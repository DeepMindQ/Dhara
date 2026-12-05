// Shared return eligibility and completed-return evidence. Replacement units do not count as refunded returns.
export const ACTIVE_RETURN_STATES=["requested","approved","picked_up","replacement_shipped"];
export function withinReturnWindow(status:string,deliveredAt:Date|null,days:number,production:boolean,now=Date.now()){
 if(status!=="delivered"||!Number.isInteger(days)||days<1)return false;
 if(!deliveredAt)return !production;
 const age=now-deliveredAt.getTime();
 return Number.isFinite(age)&&age>=0&&age<=days*86400000;
}
export function canRequestReturn(order:{status:string;deliveredAt:Date|null;items:{qty:number;qtyCancelled:number;qtyReturned:number}[];returnRequests:{status:string}[]},days:number,production:boolean,now=Date.now()){
 return withinReturnWindow(order.status,order.deliveredAt,days,production,now)&&order.items.some(i=>i.qty>i.qtyCancelled+i.qtyReturned)&&!order.returnRequests.some(r=>ACTIVE_RETURN_STATES.includes(r.status));
}
export function fullyReturned(items:{id:string;qty:number;qtyCancelled:number}[],completed:{type:string;allocationSnapshot:string|null}[]){
 const totals=new Map<string,number>();
 for(const r of completed){
  if(r.type!=="return")continue;
  if(!r.allocationSnapshot)return false;
  try{
   const rows:unknown=JSON.parse(r.allocationSnapshot);
   if(!Array.isArray(rows)||!rows.length)return false;
   for(const row of rows){
    if(!row||typeof row.id!=="string"||!Number.isSafeInteger(row.qty)||row.qty<1||!items.some(i=>i.id===row.id))return false;
    totals.set(row.id,(totals.get(row.id)??0)+row.qty);
   }
  }catch{return false;}
 }
 return items.length>0&&items.some(i=>i.qty>i.qtyCancelled)&&items.every(i=>(totals.get(i.id)??0)===i.qty-i.qtyCancelled);
}
