import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getProducts} from "@/lib/server/catalogue";
import {bundleMetrics} from "@/lib/bundle-planning";
import {randomUUID} from "node:crypto";
import {z} from "zod";
const prefix="bundle-plan:";
const schema=z.object({id:z.string().uuid().optional(),name:z.string().trim().min(2).max(100),description:z.string().trim().max(1000),price:z.number().positive().max(100000),components:z.array(z.object({productId:z.string().min(1).max(100),packId:z.string().min(1).max(100),qty:z.number().int().min(1).max(20)})).min(2).max(20),archived:z.boolean().default(false)});
async function options(){return (await getProducts()).flatMap(p=>p.packs.map(pk=>({productId:p.id,packId:pk.id,name:p.name+" · "+pk.label,price:pk.price,stock:pk.stock??0})));}
export async function GET(){return guarded(async()=>{await requireRole("products","manage");const packs=await options(),rows=await db.setting.findMany({where:{key:{startsWith:prefix}},orderBy:{key:"asc"},take:200});return json({packs,plans:rows.map(r=>JSON.parse(r.value))});});}
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("products","manage");const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Check bundle fields and include at least two distinct packs"},400);const plan={...parsed.data,id:parsed.data.id??randomUUID(),status:"draft" as const};let metrics:ReturnType<typeof bundleMetrics>|null=null;if(!plan.archived){try{metrics=bundleMetrics(plan.components,await options(),plan.price);}catch(e){return json({error:(e as Error).message},400);}}const key=prefix+plan.id;await db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${prefix}))`;const old=await tx.setting.findUnique({where:{key}});if(!old&&await tx.setting.count({where:{key:{startsWith:prefix}}})>=200)throw json({error:"Bundle draft limit reached"},409);await tx.setting.upsert({where:{key},create:{key,value:JSON.stringify(plan)},update:{value:JSON.stringify(plan)}});await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"bundle.plan.save",entity:"bundle",entityId:plan.id,before:old?.value??null,after:JSON.stringify(plan)}});});return json({plan,metrics});});}
