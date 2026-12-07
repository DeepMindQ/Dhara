import { db } from "@/lib/db";
import { json, guarded } from "@/lib/server/auth";
import { requireRole } from "@/lib/server/roles";
import {attachmentId} from "@/lib/server/attachments";

/** GET /api/admin/reviews?productId=... — all reviews incl. hidden ones. */
export async function GET(req: Request) {
  return guarded(async () => {
    await requireRole("reviews", "view");
    const productId = new URL(req.url).searchParams.get("productId");
    const reviews = await db.review.findMany({
      where: productId ? { productId } : {},
      orderBy: { createdAt: "desc" },
      include: { product: { select: { name: true, slug: true } } },
    });
    return json({reviews:reviews.map(r=>{let photos:string[]=[];try{const raw:unknown=JSON.parse(r.photos??"[]");if(Array.isArray(raw))photos=raw.filter((v):v is string=>typeof v==="string"&&attachmentId(v)!==null);}catch{}return {...r,photos};})});
  });
}
