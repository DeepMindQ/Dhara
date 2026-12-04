import {guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getProducts} from "@/lib/server/catalogue";
import {merchantFeed} from "@/lib/merchant-feed";
import {siteBase} from "@/lib/seo";
export async function GET(){
 return guarded(async()=>{
  await requireRole("settings","manage");
  return new Response(merchantFeed(await getProducts(),siteBase()),{headers:{"Content-Type":"application/xml; charset=utf-8","Content-Disposition":'attachment; filename="dhara-merchant-draft.xml"',"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 });
}
