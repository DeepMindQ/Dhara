// Seed the database from the catalog constants: products, seeded reviews,
// and the admin account. Idempotent — safe to re-run.
// Usage: bun scripts/seed.ts
import { PrismaClient } from "@prisma/client";
import { CATALOG } from "../src/lib/catalog";
import { REVIEW_SEEDS } from "../src/lib/social";
import { scryptSync, randomBytes } from "node:crypto";

const db = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  /* ——— products ——— */
  for (const c of CATALOG) {
    await db.product.upsert({
      where: { slug: c.slug },
      update: {
        name: c.name,
        tagline: c.tagline,
        description: c.description,
        category: c.category,
        material: c.material,
        source: c.source,
        image: c.image,
        unit: c.unit,
        featured: c.featured,
        sortOrder: c.sortOrder,
        packs: JSON.stringify(c.packs),
        specs: JSON.stringify(c.specs),
      },
      create: {
        slug: c.slug,
        name: c.name,
        tagline: c.tagline,
        description: c.description,
        category: c.category,
        material: c.material,
        source: c.source,
        image: c.image,
        unit: c.unit,
        featured: c.featured,
        sortOrder: c.sortOrder,
        packs: JSON.stringify(c.packs),
        specs: JSON.stringify(c.specs),
      },
    });
  }
  console.log(`Seeded ${CATALOG.length} products`);

  /* ——— seeded reviews (verified, approved) ——— */
  let reviewCount = 0;
  for (const [slug, reviews] of Object.entries(REVIEW_SEEDS)) {
    const product = await db.product.findUnique({ where: { slug } });
    if (!product) continue;
    for (const r of reviews) {
      const exists = await db.review.findFirst({
        where: { productId: product.id, author: r.author, title: r.title },
      });
      if (exists) continue;
      await db.review.create({
        data: {
          productId: product.id,
          author: r.author,
          city: r.city ?? null,
          rating: r.rating,
          title: r.title,
          body: r.body,
          verified: r.verified,
          approved: true,
          createdAt: new Date(r.date),
        },
      });
      reviewCount++;
    }
  }
  console.log(`Seeded ${reviewCount} reviews`);

  /* ——— admin account ——— */
  const adminEmail = (
    process.env.ADMIN_EMAIL || "admin@dharanaturals.in"
  ).toLowerCase();
  const adminPass = process.env.ADMIN_PASSWORD || "DharaAdmin@2026";
  const existing = await db.user.findUnique({ where: { email: adminEmail } });
  if (existing) {
    await db.user.update({
      where: { email: adminEmail },
      data: { role: "ADMIN", passwordHash: hashPassword(adminPass) },
    });
    console.log(`Admin password refreshed: ${adminEmail}`);
  } else {
    await db.user.create({
      data: {
        name: "Dhara Admin",
        email: adminEmail,
        phone: null,
        passwordHash: hashPassword(adminPass),
        role: "ADMIN",
      },
    });
    console.log(`Admin created: ${adminEmail}`);
  }
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
