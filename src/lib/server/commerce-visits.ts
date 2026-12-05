import {createHash} from "node:crypto";
import type {Prisma} from "@prisma/client";
export const visitEnabled=()=>process.env.PAGES_EXPORT!=="1"&&process.env.FIRST_PARTY_ANALYTICS_ENABLED==="true";
export const visitToken=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const visitId=(token:string)=>createHash("sha256").update("dhara-commerce-visit:"+token).digest("hex");
export const visitLifetime=86400000;
export const visitRetention=30*visitLifetime;
export async function attachVisit(tx:Prisma.TransactionClient,token:string|null,orderId:string){
 if(!visitEnabled()||!token||!visitToken.test(token))return;
 const visits=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "CommerceVisit" WHERE "id"=${visitId(token)} AND "startedAt">=${new Date(Date.now()-visitLifetime)} AND "checkoutAt" IS NOT NULL FOR KEY SHARE`;
 if(visits[0])await tx.commerceVisitOrder.create({data:{orderId,visitId:visits[0].id}});
}
