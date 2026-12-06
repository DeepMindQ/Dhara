import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getSettings} from "@/lib/server/settings";
import {env} from "@/lib/env";
import {catalogueLock} from "@/lib/server/catalogue-management";
import {packsOf} from "@/lib/server/orders";
import {audit} from "@/lib/server/audit";
import {z} from "zod";
import {inventoryInsights,replenishment} from "@/lib/inventory-insights";
import {reportWorkbook} from "@/lib/server/xlsx";
export async function GET(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("inventory","view");
  const q=new URL(req.url).searchParams,batchId=q.get("batchId");
  const targetDays=Number(q.get("targetDays")??30),format=q.get("format")??"json";if(![14,30,60].includes(targetDays)||!["json","xlsx","reconciliation"].includes(format))return json({error:"Invalid inventory report parameters"},400);
  const now=Date.now(),day=86400000;
  const snapshot=await db.$transaction(async tx=>{
  const [products,batches,receipts,rules,movements,allocated,delivered,periodMovements,allProducts,packCosts]=await Promise.all([
   tx.product.findMany({where:{isActive:true}}),tx.productBatch.findMany({take:10001}),
   tx.stockReceipt.findMany({select:{batchId:true,unitCostPaise:true},take:20001}),tx.reorderRule.findMany(),
   tx.stockMovement.findMany({where:batchId?{batchId}:{},orderBy:[{createdAt:"desc"},{id:"desc"}],take:200}),
   tx.orderItem.findMany({where:{order:{status:{in:["payment_pending","payment_failed","placed","confirmed","processing","ready"]}}},select:{qty:true,qtyCancelled:true}}),
   tx.orderItem.findMany({where:{order:{deliveredAt:{gte:new Date(now-30*day)},status:{in:["delivered","returned"]}}},select:{productId:true,qty:true,qtyCancelled:true,batch:{select:{packId:true}}}}),
   tx.stockMovement.findMany({where:{createdAt:{gte:new Date(now-30*day)}},select:{createdAt:true,kind:true,delta:true},take:50001}),tx.product.findMany({select:{id:true,category:true}}),tx.productPackCost.findMany()]);
  const journal=await tx.stockMovement.groupBy({by:["batchId"],_sum:{delta:true},_count:{_all:true},where:{batchId:{in:batches.map(b=>b.id)}}});
  const settings=await getSettings(tx);
  return {products,batches,receipts,rules,movements,allocated,delivered,periodMovements,allProducts,packCosts,settings,journal};
  },{isolationLevel:"RepeatableRead",timeout:25000,maxWait:10000});
  const {products,batches,receipts,rules,movements,allocated,delivered,periodMovements,allProducts,packCosts,settings,journal}=snapshot;
  if(batches.length>10000||receipts.length>20000)return json({error:"Inventory report exceeds supported batch or receipt volume"},422);
  if(periodMovements.length>50000)return json({error:"Stock movement report exceeds supported volume"},422);
  const avail=new Map<string,number>(),cutoff=now+settings.minShelfLifeDays*day;
  for(const b of batches){if(b.status==="active"&&(b.bestBefore?+b.bestBefore>cutoff:!env.isProduction)){const key=b.productId+":"+b.packId;avail.set(key,(avail.get(key)??0)+b.qty);}}
  const receiptMap=new Map(receipts.map(r=>[r.batchId,r])),ruleMap=new Map(rules.map(r=>[r.productId+":"+r.packId,r.minimum]));
  const canCost=["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(actor.role);
  const demand=new Map<string,number>();
  for(const i of delivered){if(!i.productId||!i.batch)continue;const k=i.productId+":"+i.batch.packId;demand.set(k,(demand.get(k)??0)+i.qty-i.qtyCancelled);}
  const packs=products.flatMap(p=>packsOf(p).map(pk=>({productId:p.id,product:p.name,packId:pk.id,pack:pk.label,stock:avail.get(p.id+":"+pk.id)??0,minimum:ruleMap.get(p.id+":"+pk.id)??5}))).map(p=>{const delivered30=demand.get(p.productId+":"+p.packId)??0;return {...p,delivered30,coverageDays:delivered30?Math.floor(p.stock*30/delivered30):null,...replenishment(p.stock,p.minimum,delivered30,targetDays),slowMoving:p.stock>0&&!delivered30&&batches.some(b=>b.productId===p.productId&&b.packId===p.packId&&b.qty>0&&now-+b.createdAt>=30*day)};});
  const sellable=packs.reduce((n,p)=>n+p.stock,0),remaining=batches.reduce((n,b)=>n+b.qty,0);
  const currentCosts=new Map(packCosts.map(c=>[JSON.stringify([c.productId,c.packId]),c.unitCostPaise]));
  const batchCosts=new Map<string,number|null>();let knownValue=0,unknownUnits=0;
  for(const b of batches){const key=JSON.stringify([b.productId,b.packId]),cost=currentCosts.has(key)?currentCosts.get(key)??null:receiptMap.get(b.id)?.unitCostPaise??null;batchCosts.set(b.id,cost);if(cost!==null)knownValue+=cost*b.qty;else unknownUnits+=b.qty;}
  const summary={sellable,allocated:allocated.reduce((n,i)=>n+i.qty-i.qtyCancelled,0),remaining,notSellable:remaining-sellable,expiring:batches.filter(b=>b.bestBefore&&+b.bestBefore>now&&+b.bestBefore<=now+30*day).reduce((n,b)=>n+b.qty,0),expired:batches.filter(b=>b.bestBefore&&+b.bestBefore<=now).reduce((n,b)=>n+b.qty,0),quarantined:batches.filter(b=>["recalled","quarantined"].includes(b.status)).reduce((n,b)=>n+b.qty,0),unknownUnits,knownValue:canCost?knownValue:null};
  const productMap=new Map(products.map(p=>[p.id,p.name]));
  const insights=inventoryInsights(batches,receipts,periodMovements,allProducts,new Date(now),canCost,batchCosts);
  const journalMap=new Map(journal.map(j=>[j.batchId,j]));
  const reconciliation=batches.map(b=>{const j=journalMap.get(b.id),balance=j?j._sum.delta??0:null;return {batchId:b.id,batch:b.batchCode,sku:b.sku,quantity:b.qty,journalBalance:balance,difference:balance===null?null:b.qty-balance,movements:j?j._count._all:0,status:balance===null?"Missing journal":balance===b.qty?"Matched":"Review difference"};});
  if(format==="reconciliation"){const file=reportWorkbook(["batch","sku","quantity","journalBalance","difference","movements","status"],reconciliation,[["As of",new Date(now).toISOString()],["Scope","Current batch balance against cumulative recorded movement deltas, including opening movements. Missing journal or differences require review. This is not a physical stock count."]]);await audit(actor,"inventory.export","report","inventory-reconciliation");return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="inventory-reconciliation.xlsx"',"Cache-Control":"no-store"}});}
  if(format==="xlsx"){const rows=packs.map(p=>({product:p.product,pack:p.pack,available:p.stock,minimum:p.minimum,delivered_30d:p.delivered30}));const file=reportWorkbook(["product","pack","available","minimum","delivered_30d"],rows,[["As of",insights.asOf],["Known cost coverage %",insights.costCoverage],["Remaining units",summary.remaining],["Known remaining cost INR",summary.knownValue===null?null:summary.knownValue/100],["Scope","Online allocated inventory only"]]);await audit(actor,"inventory.export","report","inventory-reorder");return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="online-stock.xlsx"',"Cache-Control":"no-store"}});}
  return json({summary,insights,packs,reconciliation:{total:reconciliation.length,matched:reconciliation.filter(r=>r.status==="Matched").length,review:reconciliation.filter(r=>r.status!=="Matched").length,rows:reconciliation.slice(0,500)},movements,ageing:batches.filter(b=>b.qty>0).map(b=>({id:b.id,batchCode:b.batchCode,product:productMap.get(b.productId)??b.sku,qty:b.qty,status:b.status,daysInStock:Math.floor((now-+b.createdAt)/day),daysToExpiry:b.bestBefore?Math.floor((+b.bestBefore-now)/day):null})).sort((a,b)=>(a.daysToExpiry??Infinity)-(b.daysToExpiry??Infinity))});
 });
}
const schema=z.object({action:z.literal("reorder"),productId:z.string(),packId:z.string(),minimum:z.number().int().min(0).max(100000)});
export async function POST(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("inventory","manage"),p=schema.safeParse(await req.json().catch(()=>null));
  if(!p.success)return json({error:"Invalid inventory configuration"},400);
  const input=p.data;
  return db.$transaction(async tx=>{
  await catalogueLock(tx);
  const product=await tx.product.findUnique({where:{id:input.productId}});
  if(!product||!packsOf(product).some(pk=>pk.id===input.packId))return json({error:"Pack not found"},404);
  const rule=await tx.reorderRule.upsert({where:{productId_packId:{productId:input.productId,packId:input.packId}},create:{productId:input.productId,packId:input.packId,minimum:input.minimum},update:{minimum:input.minimum}});
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"inventory.reorder_rule",entity:"reorderRule",entityId:rule.id,after:JSON.stringify({minimum:rule.minimum})}});return json({rule});
  });
 });
}
