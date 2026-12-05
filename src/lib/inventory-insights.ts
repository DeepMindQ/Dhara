export type Batch={id:string;productId:string;qty:number;createdAt:Date;bestBefore:Date|null};
export type Receipt={batchId:string;supplierId:string;receivedQty:number;unitCostPaise:number;receivedAt:Date};
export type Movement={kind:string;delta:number;createdAt:Date};
const DAY=86400000;
export const expiryBand=(d:number|null)=>d===null?"Unknown":d<0?"Expired":d<7?"0–6 days":d<30?"7–29 days":d<60?"30–59 days":"60+ days";
export function replenishment(stock:number,minimum:number,delivered30:number,targetDays:number){const target=Math.max(minimum,Math.ceil(Math.max(0,delivered30)*targetDays/30));return {target,proposed:Math.max(0,target-stock)};}
export function inventoryInsights(batches:readonly Batch[],receipts:readonly Receipt[],movements:readonly Movement[],products:readonly {id:string;category:string}[],suppliers:readonly {id:string;name:string}[],now:Date,canCost:boolean,batchCosts?:ReadonlyMap<string,number|null>){
 const categories=new Map(products.map(p=>[p.id,p.category])),costs=new Map(receipts.map(r=>[r.batchId,r])),names=new Map(suppliers.map(s=>[s.id,s.name]));
 const bands=["Expired","0–6 days","7–29 days","30–59 days","60+ days","Unknown"];
 const rows=new Map<string,{category:string;units:number;knownUnits:number;unknownUnits:number;knownCost:number;expiry:Record<string,number>;age:Record<string,number>}>();
 for(const b of batches){if(b.qty<=0)continue;const category=categories.get(b.productId)??"Unclassified";const r=rows.get(category)??{category,units:0,knownUnits:0,unknownUnits:0,knownCost:0,expiry:Object.fromEntries(bands.map(k=>[k,0])),age:{"0–29":0,"30–59":0,"60–89":0,"90+":0}};r.units+=b.qty;const cost=batchCosts?.has(b.id)?batchCosts.get(b.id)??null:costs.get(b.id)?.unitCostPaise??null;if(cost!==null){r.knownUnits+=b.qty;r.knownCost+=cost*b.qty;}else r.unknownUnits+=b.qty;r.expiry[expiryBand(b.bestBefore?Math.floor((+b.bestBefore-+now)/DAY):null)]+=b.qty;const age=Math.max(0,Math.floor((+now-+b.createdAt)/DAY));r.age[age<30?"0–29":age<60?"30–59":age<90?"60–89":"90+"]+=b.qty;rows.set(category,r);}
 const start=+now-30*DAY,trend=new Map<string,{date:string;received:number;allocated:number;released:number;otherNet:number;opening:number}>();const ist=(d:number)=>new Date(d+19800000).toISOString().slice(0,10);for(let d=0;d<=30;d++){const date=ist(start+d*DAY);trend.set(date,{date,received:0,allocated:0,released:0,otherNet:0,opening:0});}
 for(const m of movements){if(+m.createdAt<start||+m.createdAt>+now)continue;const r=trend.get(ist(+m.createdAt));if(!r)continue;if(m.kind==="received")r.received+=m.delta;else if(m.kind==="allocated")r.allocated-=m.delta;else if(m.kind==="released")r.released+=m.delta;else if(m.kind==="opening")r.opening+=m.delta;else r.otherNet+=m.delta;}
 const supply=new Map<string,{id:string;name:string;receipts:number;units:number;cost:number;last:string}>();
 for(const receipt of receipts){if(+receipt.receivedAt<start||+receipt.receivedAt>+now)continue;const r=supply.get(receipt.supplierId)??{id:receipt.supplierId,name:names.get(receipt.supplierId)??"Unknown supplier",receipts:0,units:0,cost:0,last:""};r.receipts++;r.units+=receipt.receivedQty;r.cost+=receipt.receivedQty*receipt.unitCostPaise;const date=receipt.receivedAt.toISOString();if(date>r.last)r.last=date;supply.set(r.id,r);}
 const categoryRows=[...rows.values()].sort((a,b)=>b.units-a.units).map(r=>({...r,knownCost:canCost?r.knownCost:null}));
 const total=categoryRows.reduce((n,r)=>n+r.units,0),known=categoryRows.reduce((n,r)=>n+r.knownUnits,0);
 return {bands,categories:categoryRows,trend:[...trend.values()],supplierActivity:[...supply.values()].sort((a,b)=>b.units-a.units).map(s=>({...s,cost:canCost?s.cost:null})),costCoverage:total?known/total*100:null,asOf:now.toISOString()};
}
export type InventoryInsights=ReturnType<typeof inventoryInsights>;
