import type { MetadataRoute } from "next";
import { indexingAllowed, publicUrl } from "@/lib/seo";
export const revalidate = 3600;
export default function robots(): MetadataRoute.Robots {
  if (!indexingAllowed()) return {rules:{userAgent:"*",disallow:"/"}};
  return {rules:{userAgent:"*",allow:["/","/api/merchant-feed","/api/catalogue-media/"],disallow:["/api/"]},sitemap:publicUrl("/sitemap.xml")};
}
