// Seed the Dhara Naturals catalog from src/lib/catalog.ts (data: Excel sheet)
import { PrismaClient } from "@prisma/client";
import { CATALOG } from "../src/lib/catalog";

const db = new PrismaClient();

async function main() {
  console.log(`Seeding ${CATALOG.length} products...`);
  await db.orderItem.deleteMany({});
  await db.order.deleteMany({});
  await db.product.deleteMany({});
  for (const item of CATALOG) {
    await db.product.create({
      data: {
        slug: item.slug,
        name: item.name,
        tagline: item.tagline,
        description: item.description,
        category: item.category,
        material: item.material,
        source: item.source,
        image: item.image,
        unit: item.unit,
        featured: item.featured,
        sortOrder: item.sortOrder,
        packs: JSON.stringify(item.packs),
      },
    });
    console.log(`  ✓ ${item.name}`);
  }
  const count = await db.product.count();
  console.log(`Done. ${count} products in catalog.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
