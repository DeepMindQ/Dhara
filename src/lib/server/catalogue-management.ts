import {db} from "@/lib/db";
import type {Prisma} from "@prisma/client";
import {json} from "@/lib/server/auth";
import {z} from "zod";
import {CATEGORY_LABELS} from "@/lib/catalog";
export const CATALOGUE_LOCK="catalogue-management";
export const imagePath=z.string().max(200).regex(/^\/(?:api\/catalogue-media\/[a-z0-9]{20,40}|(?:products|brand)\/[a-zA-Z0-9_.-]+\.(?:png|webp|jpe?g)|logo\.png)$/,"Choose a catalogue image or bundled asset");
export const gallerySchema=z.array(imagePath).max(7).refine(a=>new Set(a).size===a.length,"Duplicate gallery images");
export async function catalogueLock(tx:Prisma.TransactionClient){await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${CATALOGUE_LOCK}))`;}
export async function ensureCategory(tx:Prisma.TransactionClient,key:string,active:boolean){
 const category=await tx.productCategory.findUnique({where:{key}});if(category&&!category.active&&active)throw json({error:"Archived category cannot contain a visible product"},409);
 if(!category)await tx.productCategory.create({data:{key,label:CATEGORY_LABELS[key]??key}});
}
export async function validateCatalogueMedia(tx:Prisma.TransactionClient,image:string,gallery:string[]){
 if(gallery.includes(image))throw json({error:"Primary image must not be duplicated in gallery"},400);
 const ids=[...new Set([image,...gallery].filter(s=>s.startsWith("/api/catalogue-media/")).map(s=>s.split("/").pop()!))];if(ids.length&&await tx.privateAttachment.count({where:{id:{in:ids},purpose:"catalogue"}})!==ids.length)throw json({error:"Catalogue image not found"},400);
}
export async function categories(client:Pick<Prisma.TransactionClient,"productCategory"|"product">=db){
 const [registry,counts,visible]=await Promise.all([client.productCategory.findMany({orderBy:[{sortOrder:"asc"},{label:"asc"}]}),client.product.groupBy({by:["category"],_count:{_all:true}}),client.product.groupBy({by:["category"],where:{isActive:true},_count:{_all:true}})]);
 const map=new Map(registry.map(c=>[c.key,c]));for(const c of counts)if(!map.has(c.category))map.set(c.category,{key:c.category,label:CATEGORY_LABELS[c.category]??c.category,description:"",sortOrder:50,active:true,revision:0,updatedAt:new Date(0)});
 return [...map.values()].map(c=>({...c,total:counts.find(x=>x.category===c.key)?._count._all??0,visible:visible.find(x=>x.category===c.key)?._count._all??0})).sort((a,b)=>a.sortOrder-b.sortOrder||a.label.localeCompare(b.label));
}