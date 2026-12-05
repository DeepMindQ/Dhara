import type {Prisma} from "@prisma/client";
import type {SessionUser} from "./auth";
import {can} from "./roles";
type CostPack={id:string;costPaise?:number|null};
export function canReadPackCost(actor:SessionUser){return can(actor.role,"products","manage",actor.staffAccess)||can(actor.role,"payments","manage",actor.staffAccess);}
export function publicPacks<T extends CostPack>(packs:T[]){return packs.map(({costPaise,...pack})=>{void costPaise;return pack;});}
export async function savePackCosts(tx:Prisma.TransactionClient,actor:SessionUser,productId:string,packs:CostPack[]){
 for(const pack of packs){if(pack.costPaise===undefined)continue;
  const prior=await tx.productPackCost.findUnique({where:{productId_packId:{productId,packId:pack.id}}});
  if(prior&&prior.unitCostPaise===pack.costPaise)continue;
  await tx.productPackCost.upsert({where:{productId_packId:{productId,packId:pack.id}},create:{productId,packId:pack.id,unitCostPaise:pack.costPaise},update:{unitCostPaise:pack.costPaise}});
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"product.pack_cost",entity:"product",entityId:productId,before:JSON.stringify({packId:pack.id,costConfigured:prior?.unitCostPaise!=null}),after:JSON.stringify({packId:pack.id,costConfigured:pack.costPaise!=null})}});
 }
}
export async function batchUnitCost(tx:Prisma.TransactionClient,productId:string,packId:string,batchId:string){
 const row=await tx.productPackCost.findUnique({where:{productId_packId:{productId,packId}}});
 if(row)return row.unitCostPaise;
 return (await tx.stockReceipt.findUnique({where:{batchId}}))?.unitCostPaise??null;
}
