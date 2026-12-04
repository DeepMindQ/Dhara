import { db } from "@/lib/db";
import { requireAdmin, json, guarded } from "@/lib/server/auth";

/** GET /api/admin/products — full catalog for the editor table. */
export async function GET() {
  return guarded(async () => {
    await requireAdmin();
    const products = await db.product.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    });
    return json({ products });
  });
}
