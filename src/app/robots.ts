import type { MetadataRoute } from "next";

const SITE = "https://deepmindq.github.io/Dhara";
const isPagesExport = process.env.PAGES_EXPORT === "1";
const siteUrl = isPagesExport ? SITE : (process.env.SITE_URL || "http://localhost:3000");

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
