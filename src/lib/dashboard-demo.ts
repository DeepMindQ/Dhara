// Fictional data only. This adapter cannot call fetch, a database, or a payment/email provider.
// It is used exclusively by static demo pages; changes are held in memory.
import {makeEnterpriseDemo} from "./demo-enterprise";
import {replenishment,inventoryInsights} from "./inventory-insights";
import {contribution} from "@/lib/server/profitability";
export type DemoOrder={id:string;orderNo:string;customer:string;city:string;status:string;total:number;source:string;payment:string;awb:string;product:string;qty:number;createdAt:string};
export const demoOrders:DemoOrder[]=[
 {id:"sample1",orderNo:"DHN-1048",customer:"Sample Customer A",city:"Hyderabad",status:"ready",total:1250,source:"website",payment:"COD",awb:"",product:"Groundnut oil · 1 L",qty:2,createdAt:"2026-12-03T10:00:00Z"},
 {id:"sample2",orderNo:"DHN-1047",customer:"Sample Customer B",city:"Vijayawada",status:"processing",total:849.95,source:"whatsapp",payment:"COD",awb:"",product:"Sesame oil · 1 L",qty:2,createdAt:"2026-12-02T10:00:00Z"},
 {id:"sample3",orderNo:"DHN-1046",customer:"Sample Customer C",city:"Hyderabad",status:"shipped",total:2100,source:"website",payment:"Prepaid",awb:"DEMO-AWB-1046",product:"Groundnut oil · 5 L",qty:1,createdAt:"2026-12-01T10:00:00Z"},
 {id:"sample4",orderNo:"DHN-1045",customer:"Sample Customer D",city:"Guntur",status:"delivered",total:649,source:"phone",payment:"COD",awb:"DEMO-AWB-1045",product:"Coconut oil · 1 L",qty:1,createdAt:"2026-11-29T10:00:00Z"},
 {id:"sample5",orderNo:"DHN-1044",customer:"Sample Customer E",city:"Warangal",status:"placed",total:780,source:"website",payment:"COD",awb:"",product:"Groundnut oil · 1 L",qty:2,createdAt:"2026-12-04T10:00:00Z"}
];
const inventory={
 summary:{sellable:126,allocated:5,remaining:147,notSellable:21,expiring:12,expired:3,quarantined:6,unknownUnits:15,knownValue:2873500},
 packs:[{productId:"p1",product:"Groundnut oil",packId:"1l",pack:"1 L",stock:84,minimum:20},{productId:"p2",product:"Sesame oil",packId:"1l",pack:"1 L",stock:8,minimum:15},{productId:"p3",product:"Coconut oil",packId:"1l",pack:"1 L",stock:34,minimum:12}],
 suppliers:[{id:"s1",name:"Sample mill",contact:"Fictional supplier"},{id:"s2",name:"Sample farm",contact:"Fictional source"}],
 movements:[{id:"m1",batchId:"b1",batchCode:"GO-DEMO-01",kind:"received",delta:100,quantityAfter:100,statusAfter:"active",reference:"DEMO-PUR-01",note:null,createdAt:"2026-11-25"},{id:"m2",batchId:"b1",batchCode:"GO-DEMO-01",kind:"allocated",delta:-16,quantityAfter:84,statusAfter:"active",reference:"Demo orders",note:null,createdAt:"2026-12-04"}],
 receipts:[{id:"r1",batchCode:"GO-DEMO-01",supplier:"Sample mill",reference:"DEMO-PUR-01",receivedQty:100,unitCostPaise:18550,receivedAt:"2026-11-25"},{id:"r2",batchCode:"SO-DEMO-02",supplier:"Sample farm",reference:"DEMO-PUR-02",receivedQty:30,unitCostPaise:22000,receivedAt:"2026-11-20"}],
 ageing:[{id:"b2",batchCode:"SO-DEMO-02",product:"Sesame oil",qty:8,status:"active",daysInStock:14,daysToExpiry:20},{id:"b1",batchCode:"GO-DEMO-01",product:"Groundnut oil",qty:84,status:"active",daysInStock:9,daysToExpiry:96},{id:"b3",batchCode:"CO-DEMO-03",product:"Coconut oil",qty:6,status:"quarantined",daysInStock:25,daysToExpiry:43}]
};
type DemoExpense={id:string;category:string;orderNo:string;amountPaise:number;reference:string;incurredAt:string;reversedAt:string|null};
const initialExpenses:DemoExpense[]=[{id:"e1",category:"courier",orderNo:"DHN-1045",amountPaise:6500,reference:"DEMO-COURIER-01",incurredAt:"2026-12-04",reversedAt:null},{id:"e2",category:"packaging",orderNo:"DHN-1045",amountPaise:2000,reference:"DEMO-PACK-01",incurredAt:"2026-12-04",reversedAt:null}];
export function makeDemoAdapter(getOrders:()=>DemoOrder[]){
 const enterprise=makeEnterpriseDemo(getOrders);const stock=structuredClone(inventory);const expenses=structuredClone(initialExpenses);
 return async <T,>(url:string,init?:RequestInit):Promise<{ok:boolean;data:T}>=>{
  const ok=(data:unknown)=>({ok:true,data:data as T}),fail=(error:string)=>({ok:false,data:{error} as T});
  const u=new URL(url,"https://demo.invalid");const input=init?.body?JSON.parse(String(init.body)):null;
  try{const data=enterprise(u,input,init?.method??"GET");if(data!==undefined)return ok(data);}catch(e){return fail((e as Error).message);}
  if(u.pathname==="/api/admin/stats"){
   const allOrders=getOrders(),days=u.searchParams.get("period")==="all"?0:Number(u.searchParams.get("period")??30),now=Date.now(),end=new Date(new Date(now+19800000).toISOString().slice(0,10)+"T00:00:00+05:30").getTime()+86400000,start=days?end-days*86400000:-Infinity,orders=allOrders.filter(o=>+new Date(o.createdAt)>=start&&+new Date(o.createdAt)<end),confirmed=orders.filter(o=>o.status!=="cancelled"),value=confirmed.reduce((n,o)=>n+Math.round(o.total*100),0)/100,previous=days?allOrders.filter(o=>o.status!=="cancelled"&&+new Date(o.createdAt)>=start-days*86400000&&+new Date(o.createdAt)<start):[];
   const breakdown:Record<string,number>={};for(const o of orders)breakdown[o.status]=(breakdown[o.status]??0)+1;
   const low=stock.packs.filter(p=>p.stock<=p.minimum);
   const daily=Array.from({length:days||90},(_,i)=>{const date=new Date(end-(days||90)*86400000+i*86400000+19800000).toISOString().slice(0,10);const rows=confirmed.filter(o=>new Date(+new Date(o.createdAt)+19800000).toISOString().slice(0,10)===date);return {date,orders:rows.length,value:rows.reduce((n,o)=>n+o.total,0)};});const rank=(key:"city"|"product")=>[...new Set(confirmed.map(o=>o[key]))].map(name=>({name,value:confirmed.filter(o=>o[key]===name).reduce((n,o)=>n+o.total,0),orders:confirmed.filter(o=>o[key]===name).length,units:confirmed.filter(o=>o[key]===name).reduce((n,o)=>n+o.qty,0)}));return ok({intelligence:{confirmedOrders:confirmed.length,averageOrder:confirmed.length?value/confirmed.length:null,recordedCollections:confirmed.filter(o=>o.status==="delivered").reduce((n,o)=>n+o.total,0),daily,products:rank("product"),cities:rank("city"),asOf:new Date().toISOString()},channelSeries:[...new Set(confirmed.map(o=>o.source))].map(name=>({name,orders:confirmed.filter(o=>o.source===name).length,value:confirmed.filter(o=>o.source===name).reduce((n,o)=>n+o.total,0)})),collectionSeries:[{name:"COD",value:confirmed.filter(o=>o.status==="delivered").reduce((n,o)=>n+o.total,0)}],period:{days,from:days?new Date(start+19800000).toISOString().slice(0,10):null,to:new Date(end-86400000+19800000).toISOString().slice(0,10),previousGross:previous.reduce((n,o)=>n+Math.round(o.total*100),0)/100,previousOrders:previous.length},kpis:{grossSales:value,netSales:value,totalOrders:orders.length,customers:orders.length,pendingOrders:orders.filter(o=>["placed","confirmed","processing","ready"].includes(o.status)).length,refundAmount:0,activeProducts:3,lowStockSkus:low.length,pendingSettlements:2100,cancelledOrders:breakdown.cancelled??0,couponUsage:0},salesSeries:[...new Set(allOrders.map(o=>o.createdAt.slice(0,7)))].sort().map(month=>({month,total:allOrders.filter(o=>o.status!=="cancelled"&&o.createdAt.startsWith(month)).reduce((n,o)=>n+o.total,0)})),statusBreakdown:breakdown,actionRequired:{newOrders:breakdown.placed??0,lowStock:low.length,returnRequests:0,pendingRefunds:0,supportTickets:0,paymentExceptions:0,overdue:0,stalePacking:1},lowStockList:low,recentOrders:orders.slice(0,8).map(o=>({...o,items:o.qty}))});
  }
  if(u.pathname==="/api/admin/inventory-intelligence"){
   if(input?.action==="supplier"){if(!input.name||stock.suppliers.some(s=>s.name===input.name))return fail("Enter a unique sample supplier name");stock.suppliers.push({id:"demo-"+crypto.randomUUID(),name:input.name,contact:input.contact??""});}
   if(input?.action==="reorder"){const p=stock.packs.find(p=>p.productId===input.productId&&p.packId===input.packId);if(!p||!Number.isInteger(input.minimum)||input.minimum<0)return fail("Invalid threshold");p.minimum=input.minimum;}
   const batch=u.searchParams.get("batchId"),now=new Date(),target=Number(u.searchParams.get("targetDays")??30);const insights=inventoryInsights(stock.ageing.map((b,i)=>({id:b.id,productId:stock.packs.find(p=>p.product===b.product)?.productId??String(i),qty:b.qty,createdAt:new Date(+now-b.daysInStock*86400000),bestBefore:new Date(+now+b.daysToExpiry*86400000)})),[],stock.movements.map(m=>({...m,createdAt:new Date(m.createdAt)})),stock.packs.map(p=>({id:p.productId,category:"Oils"})),stock.suppliers,now,true);return ok({...stock,insights,packs:stock.packs.map((p,i)=>({...p,...replenishment(p.stock,p.minimum,[16,22,0][i],target),delivered30:[16,22,0][i],coverageDays:i===2?null:Math.ceil(p.stock*30/[16,22][i]),slowMoving:i===2})),movements:stock.movements.filter(m=>!batch||m.batchId===batch)});
  }
  if(u.pathname==="/api/admin/closing"){const date=u.searchParams.get("date")??"2026-12-04";return ok({date,orders:date==="2026-12-04"?1:0,orderValuePaise:date==="2026-12-04"?78000:0,dispatch:0,delivered:0,collectionsPaise:0,codUpiPaise:0,bankPaise:0,refundPaise:0,expensesPaise:expenses.filter(e=>e.incurredAt===date&&!e.reversedAt).reduce((n,e)=>n+e.amountPaise,0),legacyMissingCollectionDate:0,currentDeliveryExceptions:0});}
  if(u.pathname==="/api/admin/profitability"){
   if(input?.action==="record"){
    if(!/^\d+(\.\d{1,2})?$/.test(input.amount)||!input.reference||!input.date)return fail("Complete sample expense evidence");
    if(expenses.some(e=>e.category===input.category&&e.reference===input.reference))return fail("Duplicate sample reference");
    expenses.push({id:"demo-"+crypto.randomUUID(),category:input.category,orderNo:input.orderNo??"",amountPaise:Math.round(Number(input.amount)*100),reference:input.reference,incurredAt:input.date,reversedAt:null});
   }
   if(input?.action==="reverse"){const row=expenses.find(e=>e.id===input.id&&!e.reversedAt);if(!row)return fail("Expense already reversed");row.reversedAt=new Date().toISOString();}
   const month=u.searchParams.get("month")??"2026-12",active=expenses.filter(e=>!e.reversedAt);
   const total=(kind:string)=>{const rows=active.filter(e=>e.orderNo==="DHN-1045"&&e.category===kind);return rows.length?rows.reduce((n,e)=>n+e.amountPaise,0):null;};
   const x={grossPaise:64900,refundPaise:0,itemCostPaise:32500,replacementCostPaise:0,feePaise:0,courierPaise:total("courier"),packagingPaise:total("packaging"),otherPaise:total("order_other")??0,taxPaise:3090};
   const r=contribution(x),rows=month==="2026-12"?[{id:"sample4",orderNo:"DHN-1045",...x,...r,pendingRefund:false,collectionRecorded:true}]:[];
   const overhead=active.filter(e=>!e.orderNo&&e.incurredAt.startsWith(month)).reduce((n,e)=>n+e.amountPaise,0);
   return ok({summary:{delivered:rows.length,grossPaise:rows.length?64900:0,refundPaise:0,knownCostPaise:rows.length?r.knownCost:0,complete:rows.length&&r.afterOutputTax!==null?1:0,overheadPaise:overhead,contributionPaise:rows.length&&r.afterOutputTax!==null?r.afterOutputTax-overhead:null,codOutstandingPaise:125000,unreconciledGrossPaise:210000,legacyMissingDeliveryDate:0},rows,products:rows.length?[{product:"Coconut oil",units:1,grossPaise:64900,knownCostPaise:32500,missingUnits:0,marginPaise:32400}]:[],expenses:expenses.filter(e=>e.incurredAt.startsWith(month))});
  }
  return fail("This operation is not included in the isolated demo");
 };
}
