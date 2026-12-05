import {indexingAllowed,siteBase} from "@/lib/seo";
import {getProducts} from "@/lib/server/catalogue";
import {getSettings} from "@/lib/server/settings";
import {merchantFeed,feedIssues} from "@/lib/merchant-feed";
export const dynamic="force-dynamic";
export async function GET(){
 if(!indexingAllowed()||!(await getSettings()).merchantFeedApproved)return new Response("Not enabled",{status:404,headers:{"Cache-Control":"no-store"}});
 const products=await getProducts();
 if(!products.some(p=>p.packs.some(pk=>!feedIssues(p,pk,siteBase()).length)))return new Response("Catalogue unavailable",{status:503,headers:{"Cache-Control":"no-store"}});
 return new Response(merchantFeed(products,siteBase()),{headers:{"Content-Type":"application/xml; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
}
