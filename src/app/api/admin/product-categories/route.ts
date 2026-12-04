import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {catalogueLock,categories} from "@/lib/server/catalogue-management";
import {z} from "zod";
export async function GET(){return guarded(async()=>{await requireRole("products","view");return json({categories:await categories()});});}
const schema=z.object({key:z.string().trim().min(2).max(40),label:z.string().trim().min(2).max(60),description:z.string().trim().max(500),sortOrder:z.number().int().min(0).max(999),active:z.boolean(),revision:z.number().int().nonnegative().optional()});
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("products","manage"),parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid category"},400);const {revision,...data}=parsed.data;
 return db.$transaction(async tx=>{await catalogueLock(tx);const old=await tx.productCategory.findUnique({where:{key:data.key}}),legacy=await tx.product.count({where:{category:data.key}});
 if(old&&revision!==old.revision||!old&&legacy&&revision!==0||!old&&!legacy&&revision!==undefined)throw json({error:"Category changed; reload"},409);
 if(!old&&!legacy&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.key))throw json({error:"Use a lowercase stable category key"},400);
 if(!data.active&&await tx.product.count({where:{category:data.key,isActive:true}}))throw json({error:"Hide or move all visible products before archiving this category"},409);
 if(!old&&await tx.productCategory.count()>=200)throw json({error:"Category register limit reached"},409);
 const next=await tx.productCategory.upsert({where:{key:data.key},create:data,update:{...data,revision:{increment:1}}});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"category.save",entity:"product_category",entityId:data.key,before:old?JSON.stringify(old):null,after:JSON.stringify(next)}});return json({category:next},old||legacy?200:201);
 });});}