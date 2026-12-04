import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getSettings} from "@/lib/server/settings";
import {packAvailability} from "@/lib/server/inventory";
import {packsOf} from "@/lib/server/orders";
import {audit} from "@/lib/server/audit";
import {z} from "zod";
import {inventoryInsights,replenishment} from "@/lib/inventory-insights";
import {reportWorkbook} from "@/lib/server/xlsx";
export async function GET(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("inventory","view");
  const q=new URL(req.url).searchParams,batchId=q.get("batchId");
  const targetDays=Number(q.get("targetDays")??30),format=q.get("format")??"json";if(![14,30,60].includes(targetDays)||!["json","xlsx"].includes(format))return json({error:"Invalid inventory report parameters"},400);
  const [products,batches,receipts,rules,suppliers,movements,allocated,delivered,periodMovements,allProducts,allSuppliers]=await Promise.all([
   db.product.findMany({where:{isActive:true}}),db.productBatch.findMany(),
   db.stockReceipt.findMany(),db.reorderRule.findMany(),db.supplier.findMany({where:{active:true},orderBy:{name:"asc"}}),
   db.stockMovement.findMany({where:batchId?{batchId}:{},orderBy:[{createdAt:"desc"},{id:"desc"}],take:200}),
   db.orderItem.findMany({where:{order:{status:{in:["payment_pending","payment_failed","placed","confirmed","processing","ready"]}}},select:{qty:true,qtyCancelled:true}}),
   db.orderItem.findMany({where:{order:{deliveredAt:{gte:new Date(Date.now()-30*86400000)},status:{in:["delivered","returned"]}}},select:{productId:true,qty:true,qtyCancelled:true,batch:{select:{packId:true}}}}),
   db.stockMovement.findMany({where:{createdAt:{gte:new Date(Date.now()-30*86400000)}},select:{createdAt:true,kind:true,delta:true},take:50001}),db.product.findMany({select:{id:true,category:true}}),db.supplier.findMany({select:{id:true,name:true}})]);
  if(periodMovements.length>50000)return json({error:"Stock movement report exceeds supported volume"},422);
  const settings=await getSettings(),now=Date.now(),day=86400000,avail=await packAvailability(products.map(p=>p.id),settings.minShelfLifeDays);
  const receiptMap=new Map(receipts.map(r=>[r.batchId,r])),ruleMap=new Map(rules.map(r=>[r.productId+":"+r.packId,r.minimum]));
  const canCost=["SUPER_ADMIN","OPERATIONS","FINANCE"].includes(actor.role);
  const demand=new Map<string,number>();
  for(const i of delivered){if(!i.productId||!i.batch)continue;const k=i.productId+":"+i.batch.packId;demand.set(k,(demand.get(k)??0)+i.qty-i.qtyCancelled);}
  const packs=products.flatMap(p=>packsOf(p).map(pk=>({productId:p.id,product:p.name,packId:pk.id,pack:pk.label,stock:avail.get(p.id+":"+pk.id)??0,minimum:ruleMap.get(p.id+":"+pk.id)??5}))).map(p=>{const delivered30=demand.get(p.productId+":"+p.packId)??0;return {...p,delivered30,coverageDays:delivered30?Math.floor(p.stock*30/delivered30):null,...replenishment(p.stock,p.minimum,delivered30,targetDays),slowMoving:p.stock>0&&!delivered30&&batches.some(b=>b.productId===p.productId&&b.packId===p.packId&&b.qty>0&&now-+b.createdAt>=30*day)};});
  const sellable=packs.reduce((n,p)=>n+p.stock,0),remaining=batches.reduce((n,b)=>n+b.qty,0);
  let knownValue=0,unknownUnits=0;
  for(const b of batches){const r=receiptMap.get(b.id);if(r)knownValue+=r.unitCostPaise*b.qty;else unknownUnits+=b.qty;}
  const summary={sellable,allocated:allocated.reduce((n,i)=>n+i.qty-i.qtyCancelled,0),remaining,notSellable:remaining-sellable,expiring:batches.filter(b=>b.bestBefore&&+b.bestBefore>now&&+b.bestBefore<=now+30*day).reduce((n,b)=>n+b.qty,0),expired:batches.filter(b=>b.bestBefore&&+b.bestBefore<=now).reduce((n,b)=>n+b.qty,0),quarantined:batches.filter(b=>["recalled","quarantined"].includes(b.status)).reduce((n,b)=>n+b.qty,0),unknownUnits,knownValue:canCost?knownValue:null};
  const productMap=new Map(products.map(p=>[p.id,p.name]));
  const insights=inventoryInsights(batches,receipts,periodMovements,allProducts,allSuppliers,new Date(now),canCost);
  if(format==="xlsx"){const rows=packs.map(p=>({product:p.product,pack:p.pack,available:p.stock,minimum:p.minimum,delivered_30d:p.delivered30,coverage_days:p.coverageDays,target_units:p.target,proposed_units:p.proposed}));const file=reportWorkbook(["product","pack","available","minimum","delivered_30d","coverage_days","target_units","proposed_units"],rows,[["Target days",targetDays],["As of",insights.asOf],["Method","Max(minimum, ceil(delivered30 × targetDays / 30)) less available, floored at zero"],["Known cost coverage %",insights.costCoverage],["Remaining units",summary.remaining],["Known remaining cost INR",summary.knownValue===null?null:summary.knownValue/100],["Limitation","Historical delivery rate is not a forecast; outstanding purchase orders are not deducted"]]);await audit(actor,"inventory.export","report","inventory-reorder");return new Response(new Uint8Array(file),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="inventory-reorder.xlsx"',"Cache-Control":"no-store"}});}
  return json({summary,insights,packs,suppliers:suppliers.map(s=>({id:s.id,name:s.name,...(canCost?{contact:s.contact}:{})})),movements,receipts:canCost?receipts.map(r=>({...r,batchCode:batches.find(b=>b.id===r.batchId)?.batchCode??"Historical batch",supplier:suppliers.find(s=>s.id===r.supplierId)?.name??"Inactive supplier"})):[],ageing:batches.filter(b=>b.qty>0).map(b=>({id:b.id,batchCode:b.batchCode,product:productMap.get(b.productId)??b.sku,qty:b.qty,status:b.status,daysInStock:Math.floor((now-+b.createdAt)/day),daysToExpiry:b.bestBefore?Math.floor((+b.bestBefore-now)/day):null})).sort((a,b)=>(a.daysToExpiry??Infinity)-(b.daysToExpiry??Infinity))});
 });
}
const schema=z.discriminatedUnion("action",[
 z.object({action:z.literal("supplier"),name:z.string().trim().min(2).max(120),contact:z.string().trim().max(150).optional()}),
 z.object({action:z.literal("reorder"),productId:z.string(),packId:z.string(),minimum:z.number().int().min(0).max(100000)})
]);
export async function POST(req:Request){
 return guarded(async()=>{
  const actor=await requireRole("inventory","manage"),p=schema.safeParse(await req.json().catch(()=>null));
  if(!p.success)return json({error:"Invalid inventory configuration"},400);
  const input=p.data;
  if(input.action==="supplier"){
   if(await db.supplier.findFirst({where:{name:{equals:input.name,mode:"insensitive"}}}))return json({error:"Supplier already exists"},409);
   const supplier=await db.supplier.create({data:{name:input.name,contact:input.contact}});
   await audit(actor,"supplier.create","supplier",supplier.id);return json({supplier},201);
  }
  const product=await db.product.findUnique({where:{id:input.productId}});
  if(!product||!packsOf(product).some(pk=>pk.id===input.packId))return json({error:"Pack not found"},404);
  const rule=await db.reorderRule.upsert({where:{productId_packId:{productId:input.productId,packId:input.packId}},create:{productId:input.productId,packId:input.packId,minimum:input.minimum},update:{minimum:input.minimum}});
  await audit(actor,"inventory.reorder_rule","reorderRule",rule.id,{after:{minimum:rule.minimum}});return json({rule});
 });
}
