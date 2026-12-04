import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// Static content — safe for both the Vercel server deployment and the
// GitHub-Pages static export (output: export forbids force-dynamic here).
export const revalidate = 3600;

export default function robots(): MetadataRoute.Robots {
  const isPagesExport = process.env.PAGES_EXPORT === "1";
  if (isPagesExport) return { rules: { userAgent: "*", disallow: "/" } };
  const base = isPagesExport ? "https://deepmindq.github.io/Dhara" : env.siteUrl;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/account", "/demo/"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
