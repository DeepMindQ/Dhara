/* eslint-disable @typescript-eslint/no-require-imports -- intentional CommonJS maintenance script */

const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();
async function main() {
  await db.review.deleteMany({ where: { user: { isNot: null } } });
  await db.order.deleteMany({});
  await db.user.deleteMany({ where: { role: "CUSTOMER" } });
  const counts = {
    users: await db.user.count(),
    orders: await db.order.count(),
    reviews: await db.review.count(),
    products: await db.product.count(),
  };
  console.log(JSON.stringify(counts));
}
main().finally(() => db.$disconnect());
