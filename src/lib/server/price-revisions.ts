import {db} from "@/lib/db";
import {createHash,randomUUID} from "node:crypto";
import type {Prisma} from "@prisma/client";
import {json,type SessionUser} from "@/lib/server/auth";
import {validMoney} from "@/lib/money";
import {parsePriceRows} from "@/lib/catalogue-admin";
export const PRICE_PREFIX="price-revision:";
type Row=ReturnType<typeof parsePriceRows>[number];
type Pack={id:string;label:string;price:number;mrp?:number;sku?:string};
type Staff=Pick<SessionUser,"id"|"name"|"role">;
type Change={productId:string;packId:string;product:string;pack:string;sku?:string;before:number;after:number;mrp:number|null};
export type PriceRevision={id:string;status:"submitted"|"approved"|"applied"|"conflict"|"cancelled";rows:Row[];changes:Change[];fingerprint:string;reason:string;effectiveAt:string;createdAt:string;createdBy:Staff;approvedBy?:Staff;approvedAt?:string;appliedAt?:string;closedAt?:string;note?:string};
export const priceFingerprint=(changes:Change[])=>createHash("sha256").update(JSON.stringify(changes.map(c=>[c.productId,c.packId,c.product,c.pack,c.sku??"",c.before,c.after,c.mrp]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))))).digest("hex");
function staff(a:Staff):Staff{return {id:a.id,name:a.name,role:a.role};}
async function inspect(tx:Prisma.TransactionClient,rows:Row[]){
 const updates:{id:string;packs:string;before:string}[]=[],changes:Change[]=[];
 for(const id of [...new Set(rows.map(r=>r.productId))].sort()){
  await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${id} FOR UPDATE`;
  const product=await tx.product.findUnique({where:{id}});if(!product)throw json({error:"Unknown product "+id},400);
  const packs=JSON.parse(product.packs) as Pack[];
  for(const row of rows.filter(r=>r.productId===id)){
   const pk=packs.find(p=>p.id===row.packId);if(!pk||!validMoney(pk.price)||!validMoney(row.price)||row.price<0.01||row.price>100000||(pk.mrp!==undefined&&row.price>pk.mrp))throw json({error:"Invalid pack or price above MRP: "+row.packId},400);
   changes.push({productId:id,packId:pk.id,product:product.name,pack:pk.label,sku:pk.sku??"",before:pk.price,after:row.price,mrp:pk.mrp??null});pk.price=row.price;
  }
  updates.push({id,packs:JSON.stringify(packs),before:product.packs});
 }
 return {changes,updates,fingerprint:priceFingerprint(changes)};
}
async function event(tx:Prisma.TransactionClient,actor:Staff,action:string,id:string,before:unknown,after:unknown){await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action,entity:"price_revision",entityId:id,before:before==null?null:JSON.stringify(before),after:JSON.stringify(after)}});}
export async function previewRevision(rows:Row[]){return db.$transaction(async tx=>{const {changes,fingerprint}=await inspect(tx,rows);return {changes,fingerprint};});}
export async function submitRevision(actor:Staff,rows:Row[],fingerprint:string,reason:string,effectiveAt:Date){
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${PRICE_PREFIX}))`;
  if(await tx.setting.count({where:{key:{startsWith:PRICE_PREFIX}}})>=1000)throw json({error:"Price revision register capacity reached; contact owner"},409);
  const current=await inspect(tx,rows);if(current.fingerprint!==fingerprint)throw json({error:"Catalogue changed after preview; validate again"},409);
  if(current.changes.every(c=>c.before===c.after))throw json({error:"No prices changed"},400);
  const id=randomUUID(),plan:PriceRevision={id,status:"submitted",rows,changes:current.changes,fingerprint,reason,effectiveAt:effectiveAt.toISOString(),createdAt:new Date().toISOString(),createdBy:staff(actor)};
  await tx.setting.create({data:{key:PRICE_PREFIX+id,value:JSON.stringify(plan)}});await event(tx,actor,"price.submit",id,null,plan);return plan;
 });
}
export async function listRevisions(){const rows=await db.setting.findMany({where:{key:{startsWith:PRICE_PREFIX}},take:1000});return rows.map(r=>JSON.parse(r.value) as PriceRevision).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
async function lockedPlan(tx:Prisma.TransactionClient,id:string){const key=PRICE_PREFIX+id;await tx.$queryRaw`SELECT "key" FROM "Setting" WHERE "key" = ${key} FOR UPDATE`;const row=await tx.setting.findUnique({where:{key}});if(!row)throw json({error:"Price revision not found"},404);return JSON.parse(row.value) as PriceRevision;}
async function save(tx:Prisma.TransactionClient,p:PriceRevision){await tx.setting.update({where:{key:PRICE_PREFIX+p.id},data:{value:JSON.stringify(p)}});}
async function applyLocked(tx:Prisma.TransactionClient,p:PriceRevision,now:Date){
 if(p.status!=="approved"||new Date(p.effectiveAt)>now)return p;
 let checked:Awaited<ReturnType<typeof inspect>>|null=null;
 try{checked=await inspect(tx,p.rows);}catch(e){if(!(e instanceof Response)||e.status!==400)throw e;}
 const actor=p.approvedBy;if(!actor)throw Error("Approved price revision has no owner evidence");
 // Revalidate approving owner at execution, preventing scheduled edits from a revoked owner.
 const owner=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});
 if(!checked||checked.fingerprint!==p.fingerprint||!owner?.isActive||owner.role!=="SUPER_ADMIN"){
  const next:PriceRevision={...p,status:"conflict",closedAt:now.toISOString(),note:"Catalogue changed or approving owner no longer authorized; submit a fresh revision"};await save(tx,next);await event(tx,actor,"price.conflict",p.id,p,next);return next;
 }
 for(const u of checked.updates){await tx.product.update({where:{id:u.id},data:{packs:u.packs}});await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"product.bulk_price",entity:"product",entityId:u.id,before:u.before,after:u.packs}});}
 const next:PriceRevision={...p,status:"applied",appliedAt:now.toISOString()};await save(tx,next);await event(tx,actor,"price.apply",p.id,p,next);return next;
}
export async function decideRevision(actor:Staff,id:string,action:"approve"|"cancel"){
 if(actor.role!=="SUPER_ADMIN")throw json({error:"Owner approval required"},403);
 return db.$transaction(async tx=>{const p=await lockedPlan(tx,id),now=new Date();
  const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});if(!current?.isActive||current.role!=="SUPER_ADMIN")throw json({error:"Owner access no longer valid"},403);
  if(action==="cancel"){if(!["submitted","approved"].includes(p.status))throw json({error:"Revision cannot be cancelled"},409);const next:PriceRevision={...p,status:"cancelled",closedAt:now.toISOString()};await save(tx,next);await event(tx,actor,"price.cancel",id,p,next);return next;}
  if(p.status!=="submitted")throw json({error:"Revision already reviewed"},409);
  const fresh=await inspect(tx,p.rows);if(fresh.fingerprint!==p.fingerprint)throw json({error:"Catalogue changed since submission; cancel and create a fresh revision"},409);
  const next:PriceRevision={...p,status:"approved",approvedBy:staff(actor),approvedAt:now.toISOString()};await save(tx,next);await event(tx,actor,"price.approve",id,p,next);return applyLocked(tx,next,now);
 });
}
export async function processDuePriceRevisions(now=new Date()){
 const due=(await listRevisions()).filter(p=>p.status==="approved"&&new Date(p.effectiveAt)<=now).sort((a,b)=>a.effectiveAt.localeCompare(b.effectiveAt)||a.id.localeCompare(b.id)).slice(0,20);
 const results={applied:0,conflict:0,skipped:0};
 for(const candidate of due){const result=await db.$transaction(async tx=>{const p=await lockedPlan(tx,candidate.id);if(p.status!=="approved")return null;return applyLocked(tx,p,now);});if(result?.status==="applied")results.applied++;else if(result?.status==="conflict")results.conflict++;else results.skipped++;}
 return results;
}
