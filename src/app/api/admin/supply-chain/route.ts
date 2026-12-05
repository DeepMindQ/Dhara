import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getSettings} from "@/lib/server/settings";
import {packsOf} from "@/lib/server/orders";
import {demandPlan,outstanding,supplierPerformance} from "@/lib/procurement";
import {purchaseInclude} from "@/lib/server/procurement";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
import {env} from "@/lib/env";
import {z} from "zod";
const DAY=86400000;
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("inventory","view");if(!["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(actor.role))return json({error:"Supply chain reporting access required"},403);
 const q=new URL(req.url).searchParams,parsed=z.object({lead:z.coerce.number().int().min(0).max(90),cover:z.coerce.number().int().min(1).max(90),safety:z.coerce.number().int().min(0).max(10000),format:z.enum(["json","replenishment","suppliers","ageing"])}).safeParse({lead:q.get("lead")??7,cover:q.get("cover")??30,safety:q.get("safety")??0,format:q.get("format")??"json"});
 if(!parsed.success)return json({error:"Invalid planning assumptions"},400);
 const {lead,cover,safety,format}=parsed.data,now=new Date(),recent=new Date(+now-30*DAY),prior=new Date(+now-60*DAY),settings=await getSettings();
 const result=await db.$transaction(async tx=>{
 const [products,batches,receipts,rules,orders,suppliers,demand]=await Promise.all([
 tx.product.findMany({orderBy:{name:"asc"},take:2001}),tx.productBatch.findMany({where:{qty:{gt:0}},take:10001}),tx.stockReceipt.findMany({take:20001}),tx.reorderRule.findMany({take:10001}),tx.purchaseOrder.findMany({include:purchaseInclude,take:501}),tx.supplier.findMany({select:{id:true,name:true,active:true},take:501}),
 tx.orderItem.findMany({where:{order:{deliveredAt:{gte:prior,lte:now},status:{in:["delivered","returned"]}}},select:{productId:true,qty:true,qtyCancelled:true,batch:{select:{packId:true}},order:{select:{deliveredAt:true}}},take:50001})
 ]);
 if(products.length>2000||batches.length>10000||receipts.length>20000||rules.length>10000||orders.length>500||suppliers.length>500||demand.length>50000)throw json({error:"Supply chain report exceeds bounded volume"},422);
 const key=(p:string,k:string)=>JSON.stringify([p,k]),stock=new Map<string,number>(),incoming=new Map<string,number>(),overdue=new Map<string,number>(),activity=new Map<string,{recent:number;prior:number}>(),receiptMap=new Map(receipts.map(r=>[r.batchId,r])),productMap=new Map(products.map(p=>[p.id,p])),minimum=new Map(rules.map(r=>[key(r.productId,r.packId),r.minimum]));
 const cutoff=+now+settings.minShelfLifeDays*DAY;
 for(const b of batches){if(b.status==="active"&&(b.bestBefore?+b.bestBefore>cutoff:!env.isProduction)){const k=key(b.productId,b.packId);stock.set(k,(stock.get(k)??0)+b.qty);}}
 for(const po of orders.filter(o=>["approved","partial"].includes(o.status)))for(const l of po.lines){const k=key(l.productId,l.packId),qty=outstanding(l.orderedQty,l.receipts);if(po.expectedAt<now||!po.supplier.active)overdue.set(k,(overdue.get(k)??0)+qty);else incoming.set(k,(incoming.get(k)??0)+qty);}
 let unlinkedDemand=0;for(const d of demand){const qty=d.qty-d.qtyCancelled;if(!d.productId||!d.batch){unlinkedDemand+=qty;continue;}const k=key(d.productId,d.batch.packId),r=activity.get(k)??{recent:0,prior:0};if(d.order.deliveredAt&&d.order.deliveredAt>=recent)r.recent+=qty;else r.prior+=qty;activity.set(k,r);}
 const plan=products.filter(p=>p.isActive).flatMap(p=>packsOf(p).map(pk=>{const k=key(p.id,pk.id),d=activity.get(k)??{recent:0,prior:0},available=stock.get(k)??0,open=incoming.get(k)??0,overdueUnits=overdue.get(k)??0,min=minimum.get(k)??5;return {productId:p.id,product:p.name,category:p.category,packId:pk.id,pack:pk.label,available,open,overdueUnits,minimum:min,recent30:d.recent,prior30:d.prior,...demandPlan(available,open,min,d.recent,d.prior,lead,cover,safety)};})).sort((a,b)=>b.proposed-a.proposed||a.product.localeCompare(b.product));
 if(plan.length>10000)throw json({error:"Too many pack rows"},422);
 const ageing=batches.map(b=>{const receipt=receiptMap.get(b.id),age=Math.max(0,Math.floor((+now-+(receipt?.receivedAt??b.createdAt))/DAY)),expiry=b.bestBefore?Math.floor((+b.bestBefore-+now)/DAY):null;return {batchCode:b.batchCode,product:productMap.get(b.productId)?.name??b.sku,pack:b.packLabel,qty:b.qty,status:b.status,age,ageBasis:receipt?"Recorded receipt":"Batch creation proxy",expiry,cost:receipt?receipt.unitCostPaise*b.qty/100:null};}).sort((a,b)=>(a.expiry??Infinity)-(b.expiry??Infinity)||b.age-a.age);
 const performance=supplierPerformance(orders,suppliers,now);
 const summary={openOrders:orders.filter(o=>["approved","partial"].includes(o.status)).length,overdueOrders:orders.filter(o=>["approved","partial"].includes(o.status)&&o.expectedAt<now).length,approvedInbound:plan.reduce((n,p)=>n+p.open,0),overdueInbound:plan.reduce((n,p)=>n+p.overdueUnits,0),recommendedUnits:plan.reduce((n,p)=>n+p.proposed,0),reorderPacks:plan.filter(p=>p.proposed>0).length,aged90:ageing.filter(a=>a.age>=90).reduce((n,a)=>n+a.qty,0),expiring30:ageing.filter(a=>a.expiry!==null&&a.expiry>=0&&a.expiry<30).reduce((n,a)=>n+a.qty,0),unlinkedDemand};
 return {plan,ageing,performance,summary,scope:{lead,cover,safety,asOf:now.toISOString(),minShelfDays:settings.minShelfLifeDays}};
 },{isolationLevel:"RepeatableRead",timeout:25000,maxWait:10000});
 if(format!=="json"){
 const columns=format==="replenishment"?["product","category","pack","available","open","overdueUnits","minimum","recent30","prior30","forecast30","target","proposed","coverageDays","demandChange"]:format==="suppliers"?["name","active","orders","ordered","accepted","rejected","open","overdue","completed","onTime","onTimePercent","acceptancePercent","acceptedCost"]:["batchCode","product","pack","qty","status","age","ageBasis","expiry","cost"];
 const rows=format==="replenishment"?result.plan:format==="suppliers"?result.performance:result.ageing;
 const wb=reportWorkbook(columns,rows.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==="number"||typeof v==="string"||v===null?v:String(v)]))),[["As of",result.scope.asOf],["Lead days",lead],["Cover days",cover],["Safety units per pack",safety],["Forecast","Weighted delivered rate (2 × recent 30d + prior 30d)/90. No lost-demand or seasonality estimate."],["Inbound","Approved open quantities not overdue; overdue/inactive supplier inbound separately flagged."],["Supplier","All recorded approved/received/partially closed PO evidence; receipt acceptance not consumer quality."],["Age","Receipt date where known, otherwise batch creation proxy. Cost excludes unknowns."]]);await audit(actor,"supply_chain.export","report",format,{after:result.scope});
 return new Response(new Uint8Array(wb),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="supply-chain-'+format+'.xlsx"',"Cache-Control":"no-store"}});
 }
 return json({...result,ageing:result.ageing.slice(0,300),ageingCount:result.ageing.length});
 });}
