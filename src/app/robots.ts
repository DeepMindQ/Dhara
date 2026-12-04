import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const isPagesExport = process.env.PAGES_EXPORT === "1";
  const base = isPagesExport ? "https://deepmindq.github.io/Dhara" : env.siteUrl;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/", "/account"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
