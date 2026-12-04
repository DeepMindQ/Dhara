// Server-side SEO policy. Indexing is opt-in after merchant approval.
export function indexingAllowed(e: Record<string, string | undefined> = process.env): boolean {
  if (e.PAGES_EXPORT === "1" || e.APP_ENV !== "production" || e.SEO_INDEXING_ENABLED !== "true" || !e.SITE_URL) return false;
  try {
    const u = new URL(e.SITE_URL);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname !== "localhost" && !u.hostname.endsWith(".github.io") && u.pathname === "/" && !u.search && !u.hash;
  } catch { return false; }
}
export const siteBase = () => (process.env.PAGES_EXPORT === "1" ? "https://deepmindq.github.io/Dhara" : process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const publicUrl = (path: string) => siteBase() + "/" + path.replace(/^\/+/, "");
export const seoRobots = () => indexingAllowed() ? {index:true,follow:true} : {index:false,follow:false};
