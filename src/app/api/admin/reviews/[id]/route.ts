import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {z} from "zod";
const state=z.object({approved:z.boolean(),verified:z.boolean()});
const schema=z.object({approved:z.boolean().optional(),verified:z.boolean().optional(),expected:state.optional()}).refine(v=>v.approved!==undefined||v.verified!==undefined,"Review action required");
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
 const actor=await requireRole("reviews","manage"),{id}=await params;
 const parsed=schema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return json({error:"Invalid review update"},400);
 const input=parsed.data;
 return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id"=${id} FOR UPDATE`;
 const prior=await tx.review.findUnique({where:{id}});if(!prior)throw json({error:"Review not found"},404);
 if(input.expected&&(prior.approved!==input.expected.approved||prior.verified!==input.expected.verified))throw json({error:"Review changed; refresh before editing"},409);
 if(input.verified===true&&!prior.verified){
 const purchases=prior.userId?await tx.orderItem.findMany({where:{productId:prior.productId,order:{userId:prior.userId,status:"delivered"},qty:{gt:0}},select:{qty:true,qtyCancelled:true}}):[];
 if(!purchases.some(p=>p.qty>p.qtyCancelled))throw json({error:"Verified purchase evidence required"},409);
 }
 const next={approved:input.approved??prior.approved,verified:input.verified??prior.verified};
 if(next.approved===prior.approved&&next.verified===prior.verified)return json({review:prior,unchanged:true});
 const review=await tx.review.update({where:{id},data:next});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"review.moderate",entity:"review",entityId:id,before:JSON.stringify({approved:prior.approved,verified:prior.verified}),after:JSON.stringify(next)}});
 return json({review});
 });
 });
}
export async function DELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 return guarded(async()=>{
 const actor=await requireRole("reviews","manage"),{id}=await params;
 return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT "id" FROM "Review" WHERE "id"=${id} FOR UPDATE`;
 const prior=await tx.review.findUnique({where:{id}});if(!prior)throw json({error:"Review not found"},404);
 await tx.review.delete({where:{id}});
 await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"review.delete",entity:"review",entityId:id,before:JSON.stringify({approved:prior.approved,verified:prior.verified,productId:prior.productId})}});
 return json({ok:true});
 });
 });
}
