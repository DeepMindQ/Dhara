import {db} from "@/lib/db";
import {json,guarded} from "@/lib/server/auth";
import {requireRole} from "@/lib/server/roles";
import {getSettings} from "@/lib/server/settings";
import {printDocuments} from "@/lib/server/print-documents";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){
 return guarded(async()=>{
 const actor=await requireRole("orders","manage");
 const q=new URL(req.url).searchParams,kind=q.get("kind"),size=q.get("size")==="thermal"?"thermal":"a4";
 if(kind!=="label"&&kind!=="packing"&&kind!=="picking"&&kind!=="manifest")return json({error:"Invalid document kind"},400);
 const ids=[...new Set((q.get("ids")??"").split(",").filter(Boolean))];
 if(!ids.length||ids.length>30||ids.some(id=>! /^[A-Za-z0-9_-]{1,80}$/.test(id)))return json({error:"Select up to 30 valid orders"},400);
 const orders=await db.order.findMany({where:{id:{in:ids}},include:{items:true,payments:{select:{status:true,amount:true}}}});
 if(orders.length!==ids.length)return json({error:"Order not found"},404);
 if(orders.some(o=>["cancelled","payment_pending","payment_failed"].includes(o.status)))return json({error:"Select confirmed or fulfilled orders only"},409);
 if(kind==="manifest"&&orders.some(o=>!o.trackingNumber||!o.courier))return json({error:"Manifest requires assigned courier and AWB for every order"},409);
 const settings=await getSettings();
 const html=printDocuments(orders,kind,size,{name:settings.companyName,address:settings.dispatchAddress,phone:settings.dispatchPhone});
 await audit(actor,"fulfilment.print_requested","order",ids[0],{after:{ids,kind,size}});
 return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"private, no-store","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'","referrer-policy":"no-referrer"}});
 });
}
