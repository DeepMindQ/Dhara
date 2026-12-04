import {db} from "@/lib/db";
import {json,type SessionUser} from "@/lib/server/auth";
import {catalogueLock,validateCatalogueMedia,ensureCategory,imagePath} from "./catalogue-management";
import {groupCatalogueRows,samePackEvidence,type CatalogueRow} from "@/lib/catalogue-workbook";
import type {Prisma} from "@prisma/client";
import {createHash} from "node:crypto";
type Staff=Pick<SessionUser,"id"|"name"|"role">;
async function inspect(tx:Prisma.TransactionClient,groups:ReturnType<typeof groupCatalogueRows>){
 const existing=await tx.product.findMany({where:{slug:{in:groups.map(g=>g.slug)}},orderBy:{id:"asc"}});
 for(const p of existing)await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id" = ${p.id} FOR UPDATE`;
 const products=await tx.product.findMany({where:{slug:{in:groups.map(g=>g.slug)}}}),versions:{slug:string;product:string|null;categoryRevision:number|null}[]=[],changes:{slug:string;name:string;category:string;variants:number;action:"create"|"update"|"unchanged";fields:string[]}[]=[],writes:{id:string|null;slug:string;data:Prisma.ProductUncheckedCreateInput}[]=[];
 for(const g of groups){const r=g.rows[0],p=products.find(p=>p.slug===g.slug),category=await tx.productCategory.findUnique({where:{key:r.category}});if(!category?.active)throw json({error:"Choose an active registered category: "+r.category},400);
 if(!imagePath.safeParse(r.primary_image).success)throw json({error:"Invalid primary image for "+r.slug},400);await validateCatalogueMedia(tx,r.primary_image,p?.gallery??[]);
 if(p&&(r.visibility!==(p.isActive?"active":"hidden")||r.tax_rate!==p.taxRate||!samePackEvidence(JSON.parse(p.packs),g.rows)))throw json({error:"Existing visibility, tax and variant/price evidence must remain unchanged: "+r.slug+". Use product editor or RD02 price revisions."},409);
 if(!p&&r.visibility!=="draft")throw json({error:"New product must be a draft: "+r.slug},400);
 const data={slug:r.slug,name:r.name,category:r.category,tagline:r.tagline||null,description:r.description||null,material:r.material||null,source:r.source||null,unit:r.unit,image:r.primary_image,taxRate:r.tax_rate,packs:p?.packs??JSON.stringify(g.rows.map(v=>({id:v.pack_id,label:v.pack_label,sub:v.pack_label,sku:v.sku||undefined,price:v.price,mrp:v.mrp??undefined,perUnit:""})))};
 const fields=p?Object.keys(data).filter(k=>data[k as keyof typeof data]!==p[k as keyof typeof data]):["new draft"];const action=p?fields.length?"update":"unchanged":"create";versions.push({slug:r.slug,product:p?.updatedAt.toISOString()??null,categoryRevision:category.revision});changes.push({slug:r.slug,name:r.name,category:r.category,variants:g.rows.length,action,fields});if(action!=="unchanged")writes.push({id:p?.id??null,slug:r.slug,data});
 }
 const fingerprint=createHash("sha256").update(JSON.stringify({groups,versions})).digest("hex");return {fingerprint,changes,writes};
}
export async function catalogueRevision(actor:Staff,rows:CatalogueRow[],fingerprint?:string){
 if(rows.length<1||rows.length>200)throw json({error:"At most 200 variant rows"},400);let groups;try{groups=groupCatalogueRows(rows);}catch(e){throw json({error:(e as Error).message},400);}
 return db.$transaction(async tx=>{await catalogueLock(tx);const check=await inspect(tx,groups);if(fingerprint===undefined)return {fingerprint:check.fingerprint,changes:check.changes};if(check.fingerprint!==fingerprint)throw json({error:"Catalogue changed after preview; import again"},409);
 for(const w of check.writes){const old=w.id?await tx.product.findUniqueOrThrow({where:{id:w.id}}):null;await ensureCategory(tx,w.data.category,old?.isActive??false);const product=old?await tx.product.update({where:{id:old.id},data:{name:w.data.name,category:w.data.category,tagline:w.data.tagline,description:w.data.description,material:w.data.material,source:w.data.source,unit:w.data.unit,image:w.data.image}}):await tx.product.create({data:{...w.data,isActive:false}});await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:old?"product.import_update":"product.import_create",entity:"product",entityId:product.id,before:old?JSON.stringify({name:old.name,category:old.category,updatedAt:old.updatedAt}):null,after:JSON.stringify({slug:product.slug,name:product.name,category:product.category,updatedAt:product.updatedAt})}});}
 return {fingerprint:check.fingerprint,changes:check.changes,applied:check.writes.length};},{timeout:20000,maxWait:10000});
}
