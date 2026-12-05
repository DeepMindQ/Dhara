// Server-side SEO policy. Indexing is opt-in after merchant approval.
export function indexingAllowed(e: Record<string, string | undefined> = process.env): boolean {
  if (e.PAGES_EXPORT === "1" || e.APP_ENV !== "production" || e.SEO_INDEXING_ENABLED !== "true" || !e.SITE_URL || Boolean(e.PREVIEW_ORIGIN)) return false;
  try {
    const u = new URL(e.SITE_URL);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname !== "localhost" && !["github.io","airoapp.ai","vercel.app","netlify.app","localhost"].some(domain=>u.hostname===domain||u.hostname.endsWith("."+domain)) && u.pathname === "/" && !u.search && !u.hash;
  } catch { return false; }
}
export const siteBase = () => (process.env.PAGES_EXPORT === "1" ? "https://deepmindq.github.io/Dhara" : process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const publicUrl = (path: string) => siteBase() + "/" + path.replace(/^\/+/, "");
export const seoRobots = () => indexingAllowed() ? {index:true,follow:true} : {index:false,follow:false};

type ProductCopy={name:string;description?:string|null;tagline?:string|null;image?:string|null};
const normalized=(text:string)=>text.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase("en-IN");
export function productSearchDescription(p:ProductCopy){return p.description?.trim()||p.tagline?.trim()||p.name.trim();}
export function productSearchImage(path:string|null|undefined,base=siteBase()):string|null{
 if(!path?.trim()||path!==path.trim()||path.startsWith("//"))return null;
 try{
  const root=new URL(base);
  const url=path.startsWith("/")?new URL(base.replace(/\/$/,"")+path):new URL(path);
  if(url.username||url.password||url.hash)return null;
  return url.protocol==="https:"||url.protocol==="http:"&&url.origin===root.origin?url.href:null;
 }catch{return null;}
}
/** Local editorial checks, not external search ranking or rich-result validation. */
export function productSearchAudit(products:ProductCopy[],base=siteBase()){
 const titles=new Map<string,number>(),descriptions=new Map<string,number>();
 for(const p of products){const title=normalized(p.name),description=normalized(p.description?.trim()||p.tagline?.trim()||"");if(title)titles.set(title,(titles.get(title)??0)+1);if(description)descriptions.set(description,(descriptions.get(description)??0)+1);}
 return products.map(p=>{const title=normalized(p.name),description=normalized(p.description?.trim()||p.tagline?.trim()||"");const issues=[!title?"Missing product title":null,title&&(titles.get(title)??0)>1?"Duplicate product title":null,!description?"Missing merchant description":null,description&&(descriptions.get(description)??0)>1?"Duplicate merchant description":null,!productSearchImage(p.image,base)?"Invalid or missing image URL":null].filter((x):x is string=>Boolean(x));return {titleLength:p.name.trim().length,descriptionLength:(p.description?.trim()||p.tagline?.trim()||"").length,issues};});
}
