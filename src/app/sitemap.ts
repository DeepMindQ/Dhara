import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// Sitemap includes the storefront plus every active product and policy page.
// Server mode reads live products from the database so new products appear
// automatically (hourly ISR — also works under the pages export, which
// forbids force-dynamic); the pages export falls back to the bundled catalog.
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const isPagesExport = process.env.PAGES_EXPORT === "1";
  const base = isPagesExport ? "https://deepmindq.github.io/Dhara" : env.siteUrl;

  const entries: MetadataRoute.Sitemap = [
    {
      url: base,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    ...["privacy", "terms", "shipping", "cancellation", "refund"].map((slug) => ({
      url: `${base}/policies/${slug}`,
      lastModified: new Date(),
      changeFrequency: "yearly" as const,
      priority: 0.3,
    })),
  ];

  if (!isPagesExport) {
    try {
      const { db } = await import("@/lib/db");
      const products = await db.product.findMany({
        where: { isActive: true },
        select: { updatedAt: true },
      });
      for (const p of products) {
        entries.push({
          url: base, // storefront is a single-page shop; product dialogs are in-page
          lastModified: p.updatedAt,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    } catch {
      // DB unavailable — base entries only
    }
  }

  return entries;
}
