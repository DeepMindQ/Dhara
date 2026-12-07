// Promotions & coupons (Section 2): creation, validity, usage limits,
// minimum order value and discounts.
import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import {lockWebsiteContent,websiteReferencesCoupon} from "@/lib/server/website-cms";

const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+new Date(s))&&new Date(s).toISOString().slice(0,10)===s;
const startDate=(s:string)=>new Date(s+"T00:00:00+05:30");
const endDate=(s:string)=>new Date(+startDate(s)+86400000-1);
const eligibility={minDeliveredOrders:z.number().int().min(0).max(1000).optional(),eligibleCustomerIds:z.array(z.string().min(1).max(100)).max(100).refine(ids=>new Set(ids).size===ids.length,"Duplicate customers").optional(),audience:z.enum(["all","first","repeat"]).optional(),perCustomerLimit:z.number().int().min(1).max(1000).nullable().optional(),eligibleCategory:z.string().trim().min(1).max(40).nullable().optional(),eligibleProductId:z.string().trim().min(1).max(100).nullable().optional()};
const couponSchema = z.object({
  ...eligibility,
  code: z.string().trim().min(3).max(20).regex(/^[A-Z0-9]+$/),
  kind: z.enum(["flat", "pct"]),
  value: z.number().int().min(1).max(100000),
  minSubtotal: z.number().int().min(0).max(1000000).default(0),
  maxDiscount: z.number().int().min(1).max(100000).optional(),
  maxUses: z.number().int().min(1).max(100000).optional(),
  validFrom: z.string().optional(),
  validTo: z.string().optional(),
  active: z.boolean().default(true),
});

export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("coupons", "view");
    const url = new URL(req.url);
    const customerSearch=url.searchParams.get("customerSearch");if(customerSearch!==null){await requireRole("coupons","manage");if(customerSearch.trim().length<2||customerSearch.length>100)return json({customers:[]});const customers=await db.user.findMany({where:{role:"CUSTOMER",isActive:true,isVerified:true,OR:[{name:{contains:customerSearch.trim(),mode:"insensitive"}},{email:{contains:customerSearch.trim(),mode:"insensitive"}}]},select:{id:true,name:true,email:true},orderBy:{name:"asc"},take:20});return json({customers});}
    const q = url.searchParams.get("q")?.trim() ?? "";
    const coupons = await db.coupon.findMany({
      where: q ? { code: { contains: q.toUpperCase() } } : {},
      orderBy: { createdAt: "desc" },
    });
    const products=await db.product.findMany({select:{id:true,name:true,category:true},orderBy:{name:"asc"},take:2000});
    return json({ coupons,products,categories:[...new Set(products.map(p=>p.category))].sort() });
  });
}

export async function POST(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("coupons", "manage");
    const parsed = couponSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: "Coupon needs an uppercase code, value and kind" }, 400);
    }
    const input = parsed.data;
    if((input.kind==="pct"&&input.value>100)||(input.validFrom&&!validDate(input.validFrom))||(input.validTo&&!validDate(input.validTo))||(input.validFrom&&input.validTo&&input.validFrom>input.validTo))return json({error:"Invalid discount or date range"},400);
    if(input.audience==="first"&&(input.minDeliveredOrders??0)>0)return json({error:"First-order offers cannot require previous deliveries"},400);
    if(input.eligibleCustomerIds?.length&&await db.user.count({where:{id:{in:input.eligibleCustomerIds},role:"CUSTOMER",isActive:true,isVerified:true}})!==input.eligibleCustomerIds.length)return json({error:"Choose verified active customer accounts"},400);
    const exists = await db.coupon.findUnique({ where: { code: input.code } });
    if (exists) return json({ error: `Code already exists: ${input.code}` }, 409);
    if(input.eligibleProductId&&!await db.product.findFirst({where:{id:input.eligibleProductId,...(input.eligibleCategory?{category:input.eligibleCategory}:{})}}))return json({error:"Product does not match the selected restriction"},400);
    if(input.eligibleCategory&&!await db.product.count({where:{category:input.eligibleCategory}}))return json({error:"Unknown category"},400);
    const coupon = await db.$transaction(async tx=>{
      const created=await tx.coupon.create({
      data: {
        code: input.code,
        kind: input.kind,
        value: input.value,
        minSubtotal: input.minSubtotal,
        maxDiscount: input.maxDiscount ?? null,
        maxUses: input.maxUses ?? null,
        validFrom: input.validFrom ? startDate(input.validFrom) : null,
        validTo: input.validTo ? endDate(input.validTo) : null,
        active: input.active,
        minDeliveredOrders:input.minDeliveredOrders??0,eligibleCustomerIds:input.eligibleCustomerIds??[],audience:input.audience??"all",perCustomerLimit:input.perCustomerLimit??null,eligibleCategory:input.eligibleCategory??null,eligibleProductId:input.eligibleProductId??null,
      },
    });
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"coupon.create",entity:"coupon",entityId:created.id,after:JSON.stringify(created)}});return created;
    }).catch(e=>{if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==="P2002")throw json({error:"Code already exists: "+input.code},409);throw e;});
    return json({ coupon }, 201);
  });
}

const patchSchema = z.object({
  ...eligibility,
  active: z.boolean().optional(),
  value: z.number().int().min(1).max(100000).optional(),
  minSubtotal: z.number().int().min(0).max(1000000).optional(),
  validTo: z.string().optional(),
  validFrom:z.string().optional(),
  maxDiscount:z.number().int().min(1).max(100000).nullable().optional(),
  maxUses:z.number().int().min(1).max(100000).nullable().optional(),
});

export async function PATCH(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("coupons", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Coupon id required" }, 400);
    const coupon = await db.coupon.findUnique({ where: { id } });
    if (!coupon) return json({ error: "Coupon not found" }, 404);
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid coupon update" }, 400);
    const input = parsed.data;
    const from=input.validFrom===undefined?coupon.validFrom:input.validFrom?startDate(input.validFrom):null;const to=input.validTo===undefined?coupon.validTo:input.validTo?endDate(input.validTo):null;
    if((coupon.kind==="pct"&&input.value!==undefined&&input.value>100)||(input.validFrom&&!validDate(input.validFrom))||(input.validTo&&!validDate(input.validTo))||(from&&to&&from>to)||(input.maxUses!=null&&input.maxUses<coupon.usedCount))return json({error:"Invalid discount or date range"},400);
    if((input.audience??coupon.audience)==="first"&&(input.minDeliveredOrders??coupon.minDeliveredOrders)>0)return json({error:"First-order offers cannot require previous deliveries"},400);
    if(input.eligibleCustomerIds?.length&&await db.user.count({where:{id:{in:input.eligibleCustomerIds},role:"CUSTOMER",isActive:true,isVerified:true}})!==input.eligibleCustomerIds.length)return json({error:"Choose verified active customer accounts"},400);
    const productId=input.eligibleProductId===undefined?coupon.eligibleProductId:input.eligibleProductId;const category=input.eligibleCategory===undefined?coupon.eligibleCategory:input.eligibleCategory;
    if(productId&&!await db.product.findFirst({where:{id:productId,...(category?{category}:{})}}))return json({error:"Product does not match category restriction"},400);
    if(category&&!await db.product.count({where:{category}}))return json({error:"Unknown category"},400);
    const updated = await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${id} FOR UPDATE`;
      const fresh=await tx.coupon.findUnique({where:{id}});if(!fresh)throw json({error:"Coupon not found"},404);
      if(input.maxUses!=null&&input.maxUses<fresh.usedCount)throw json({error:"Limit cannot be below existing redemptions"},409);
      if(JSON.stringify(fresh)!==JSON.stringify(coupon))throw json({error:"Coupon changed; refresh and retry"},409);
      const changed=await tx.coupon.update({
      where: { id },
      data: {
        ...(input.minDeliveredOrders!==undefined?{minDeliveredOrders:input.minDeliveredOrders}:{}),
        ...(input.eligibleCustomerIds!==undefined?{eligibleCustomerIds:input.eligibleCustomerIds}:{}),
        ...(input.audience!==undefined?{audience:input.audience}:{}),
        ...(input.perCustomerLimit!==undefined?{perCustomerLimit:input.perCustomerLimit}:{}),
        ...(input.eligibleCategory!==undefined?{eligibleCategory:input.eligibleCategory}:{}),
        ...(input.eligibleProductId!==undefined?{eligibleProductId:input.eligibleProductId}:{}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.value !== undefined ? { value: input.value } : {}),
        ...(input.minSubtotal !== undefined ? { minSubtotal: input.minSubtotal } : {}),
        ...(input.validTo !== undefined ? { validTo: to } : {}),
        ...(input.validFrom!==undefined?{validFrom:from}:{}),
        ...(input.maxDiscount!==undefined?{maxDiscount:input.maxDiscount}:{}),
        ...(input.maxUses!==undefined?{maxUses:input.maxUses}:{}),
      },
    });await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"coupon.update",entity:"coupon",entityId:id,before:JSON.stringify(fresh),after:JSON.stringify(changed)}});return changed;});
    return json({ coupon: updated });
  });
}

export async function DELETE(req: Request) {
  return guarded(async () => {
    const actor = await requireRole("coupons", "manage");
    const url = new URL(req.url);
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "Coupon id required" }, 400);
    return db.$transaction(async tx=>{
      await lockWebsiteContent(tx);
      await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${id} FOR UPDATE`;
      const coupon=await tx.coupon.findUnique({where:{id}});
      if(!coupon)throw json({error:"Coupon not found"},404);
      const historical=await tx.order.count({where:{couponCode:coupon.code}});
      const campaign=await tx.marketingCampaign.findUnique({where:{couponCode:coupon.code}});
      const websiteReferenced=await websiteReferencesCoupon(tx,coupon.code);
      const deactivated=coupon.usedCount>0||historical>0||Boolean(campaign)||websiteReferenced;
      if(deactivated)await tx.coupon.update({where:{id},data:{active:false}});
      else await tx.coupon.delete({where:{id}});
      await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:deactivated?"coupon.deactivate":"coupon.delete",entity:"coupon",entityId:id,before:JSON.stringify({code:coupon.code,active:coupon.active,usedCount:coupon.usedCount}),after:JSON.stringify({active:false,deleted:!deactivated})}});
      return json(deactivated?{ok:true,deactivated:true}:{ok:true,deleted:true});
    });
  });
}
