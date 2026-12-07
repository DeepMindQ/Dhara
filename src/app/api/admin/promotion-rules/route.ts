import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {promotionRuleSchema,type PromotionRule} from "@/lib/promotions-engine";
import {PROMOTION_PREFIX,promotionRules} from "@/lib/server/promotions";
import {randomUUID} from "node:crypto";
import {z} from "zod";
export async function GET(){return guarded(async()=>{await requireRole("coupons","manage");const products=await db.product.findMany({where:{isActive:true},select:{id:true,name:true,category:true},orderBy:{name:"asc"},take:2000});return json({rules:await promotionRules(),products,categories:[...new Set(products.map(p=>p.category))].sort()});});}
const input=z.object({id:z.string().uuid().optional(),revision:z.number().int().positive().optional(),rule:promotionRuleSchema});
export async function POST(req:Request){return guarded(async()=>{const actor=await requireRole("coupons","manage"),parsed=input.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:parsed.error.issues[0]?.message??"Invalid promotion rule"},400);const data=parsed.data;
 return db.$transaction(async tx=>{await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${PROMOTION_PREFIX}))`;
 const id=data.id??randomUUID(),key=PROMOTION_PREFIX+id,row=await tx.setting.findUnique({where:{key}}),prior=row?JSON.parse(row.value) as PromotionRule:null;
 if(data.id&&(!prior||prior.revision!==data.revision))throw json({error:"Promotion changed; reload"},409);
 if(!prior&&await tx.setting.count({where:{key:{startsWith:PROMOTION_PREFIX}}})>=100)throw json({error:"Promotion register limit reached"},409);
 if(data.rule.enabled&&data.rule.scope==="product"&&!await tx.product.findFirst({where:{id:data.rule.target,isActive:true}}))throw json({error:"Select an active product"},400);
 if(data.rule.enabled&&data.rule.scope==="category"&&!await tx.product.findFirst({where:{category:data.rule.target,isActive:true}}))throw json({error:"Select an active category"},400);
 const rule:PromotionRule={...data.rule,id,revision:(prior?.revision??0)+1};
 await tx.setting.upsert({where:{key},create:{key,value:JSON.stringify(rule)},update:{value:JSON.stringify(rule)}});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:prior?"promotion.update":"promotion.create",entity:"promotion",entityId:id,before:prior?JSON.stringify(prior):null,after:JSON.stringify(rule)}});
 return json({rule},prior?200:201);});
 });}
