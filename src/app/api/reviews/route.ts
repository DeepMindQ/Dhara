import { db } from "@/lib/db";
import { getSessionUser, json, guarded } from "@/lib/server/auth";
import { z } from "zod";
import { ownedPhotoRefs } from "@/lib/server/attachments";

/** GET /api/reviews?slug=groundnut-oil — approved reviews for a product. */
export async function GET(req: Request) {
  return guarded(async () => {
    const slug = new URL(req.url).searchParams.get("slug");
    if (!slug) return json({ reviews: [] });
    const reviews = await db.review.findMany({
      where: {
        approved: true,
        product: { OR: [{ slug }, { id: slug }] },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        author: true,
        city: true,
        rating: true,
        title: true,
        body: true,
        photos: true,
        verified: true,
        createdAt: true,
      },
    });
    return json({
      reviews: reviews.map((r) => ({
        ...r,
        photos: [], // Customer evidence remains private; public photo publishing requires explicit consent.
      })),
    });
  });
}

const reviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(10).max(800),
  city: z.string().trim().max(40).optional().or(z.literal("")),
  photos: z.array(z.string()).max(4).default([]),
});

/** POST /api/reviews — write a review (requires login). */
export async function POST(req: Request) {
  return guarded(async () => {
    const user = await getSessionUser();
    if (!user)
      return json({ error: "Please log in to write a review" }, 401);

    const parsed = reviewSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Please fill in a rating, title and review" }, 400);
    const input = parsed.data;

    const product = await db.product.findFirst({
      where: { OR: [{ id: input.productId }, { slug: input.productId }] },
    });
    if (!product) return json({ error: "Unknown product" }, 400);

    const photos = await ownedPhotoRefs(user.id, "reviews", input.photos);
    const review = await db.review.create({
      data: {
        productId: product.id,
        userId: user.id,
        author: user.name,
        city: input.city || null,
        rating: input.rating,
        title: input.title,
        body: input.body,
        photos:
          photos.length > 0 ? JSON.stringify(photos) : null,
        verified: false, // becomes verified once an admin approves
        approved: true,
      },
    });

    return json(
      {
        review: {
          id: review.id,
          author: review.author,
          city: review.city,
          rating: review.rating,
          title: review.title,
          body: review.body,
          photos: [],
          verified: review.verified,
          createdAt: review.createdAt,
        },
      },
      201
    );
  });
}
