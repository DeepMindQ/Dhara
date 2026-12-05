import {Prisma} from "@prisma/client";
import {db} from "@/lib/db";
import {guarded,json} from "@/lib/server/auth";
import {requireRole,can} from "@/lib/server/roles";
import {salesRange,istDate,DAY,excludedOrderStatuses} from "@/lib/sales-intelligence";
import {marketingFunnel} from "@/lib/marketing-intelligence";
import {visitEnabled,visitRetention} from "@/lib/server/commerce-visits";
import {getSettings} from "@/lib/server/settings";
import {getProducts} from "@/lib/server/catalogue";
import {feedIssues,variantPath} from "@/lib/merchant-feed";
import {indexingAllowed,siteBase} from "@/lib/seo";
import {paise} from "@/lib/money";
import {reportWorkbook} from "@/lib/server/xlsx";
import {audit} from "@/lib/server/audit";
export async function GET(req:Request){return guarded(async()=>{
 const actor=await requireRole("coupons","view"),q=new URL(req.url).searchParams,now=new Date(),from=q.get("from")??istDate(new Date(+now-29*DAY)),to=q.get("to")??istDate(now),format=q.get("format")??"json";
 if(!["json","channels","campaigns","seo","acquisition"].includes(format))return json({error:"Invalid report format"},400);
 if(format!=="json"&&!can(actor.role,"reports","manage",actor.staffAccess))return json({error:"Report export permission required"},403);
 let range;try{range=salesRange(from,to);if(range.days>30||to>istDate(now))throw Error("Select up to 30 calendar days through today");}catch(e){return json({error:(e as Error).message},400);}
 const scope={gte:range.start,lt:range.end},orderSelect={id:true,userId:true,source:true,createdAt:true,status:true,total:true,discount:true,couponCode:true,payments:{select:{amount:true,status:true}},refunds:{select:{amount:true,status:true}}} as const;
 const [result,products,settings]=await Promise.all([db.$transaction(async tx=>{
 const [visits,orders,campaigns,consented]=await Promise.all([tx.commerceVisit.findMany({where:{startedAt:scope},take:50001}),tx.order.findMany({where:{createdAt:scope,status:{notIn:excludedOrderStatuses}},select:orderSelect,take:20001}),tx.marketingCampaign.findMany({take:501,orderBy:{startsAt:"desc"}}),tx.user.count({where:{role:"CUSTOMER",isActive:true,isVerified:true,marketingOptIn:true,marketingConsentAt:{not:null},deleteRequestAt:null}})]);
 if(visits.length>50000||orders.length>20000||campaigns.length>500)throw json({error:"Marketing evidence exceeds bounded volume; narrow the period"},422);
 const links=await tx.commerceVisitOrder.findMany({where:{visitId:{in:visits.map(v=>v.id)}},take:20001});
 if(links.length>20000)throw json({error:"Attribution evidence exceeds bounded volume"},422);
 const attributed=await tx.order.findMany({where:{id:{in:links.map(l=>l.orderId)}},select:orderSelect}),all=[...new Map([...orders,...attributed].map(o=>[o.id,o])).values()],users=[...new Set(all.flatMap(o=>o.userId?[o.userId]:[]))];
 const first=users.length?await tx.$queryRaw<{id:string}[]>(Prisma.sql`SELECT DISTINCT ON ("userId") "id" FROM "Order" WHERE "userId" IN (${Prisma.join(users)}) AND "status" NOT IN ('cancelled','payment_pending','payment_failed') ORDER BY "userId","createdAt","id"`):[],firstIds=new Set(first.map(o=>o.id)),linkByOrder=new Map(links.map(l=>[l.orderId,l.visitId]));
 const net=(o:typeof all[number])=>o.payments.filter(p=>["success","partially_refunded","refunded"].includes(p.status)).reduce((n,p)=>n+paise(p.amount),0)-o.refunds.filter(r=>r.status==="completed").reduce((n,r)=>n+paise(r.amount),0);
 const funnel=marketingFunnel(visits,attributed.map(o=>({...o,visitId:linkByOrder.get(o.id)!,newBuyer:firstIds.has(o.id)})),now);
 const sources=[...new Set(orders.map(o=>o.source))].sort().map(source=>{const matched=orders.filter(o=>o.source===source);return {source,orders:matched.length,newBuyers:matched.filter(o=>firstIds.has(o.id)).length,linkedBuyers:new Set(matched.flatMap(o=>o.userId?[o.userId]:[])).size,unlinkedOrders:matched.filter(o=>!o.userId).length,orderValuePaise:matched.reduce((n,o)=>n+paise(o.total),0),netCollectedPaise:matched.reduce((n,o)=>n+net(o),0)};});
 const campaignRows=campaigns.filter(c=>c.startsAt<range.end&&c.endsAt>range.start).map(c=>{const matched=orders.filter(o=>o.couponCode===c.couponCode&&o.createdAt>=c.startsAt&&o.createdAt<c.endsAt),value=matched.reduce((n,o)=>n+paise(o.total),0),newBuyers=matched.filter(o=>firstIds.has(o.id)).length,complete=range.start<=c.startsAt&&range.end>=c.endsAt&&now>=c.endsAt,spend=c.spendPaise;return {name:c.name,channel:c.channel,coupon:c.couponCode,orders:matched.length,newBuyers,orderValuePaise:value,netCollectedPaise:matched.reduce((n,o)=>n+net(o),0),discountPaise:matched.reduce((n,o)=>n+paise(o.discount),0),spendPaise:spend,fullWindow:complete?"yes":"no",orderValueToSpend:complete&&spend!==null&&spend>0?value/spend:null,costPerNewBuyerPaise:complete&&spend!==null&&newBuyers>0?Math.round(spend/newBuyers):null};});
 return {funnel,sources,campaigns:campaignRows,consented,confirmedOrders:orders.length,newBuyers:orders.filter(o=>firstIds.has(o.id)).length,linkedBuyers:new Set(orders.flatMap(o=>o.userId?[o.userId]:[])).size};
 },{isolationLevel:"RepeatableRead",timeout:30000,maxWait:10000}),getProducts(),getSettings()]);
 const base=siteBase(),seoRows=products.flatMap(p=>p.packs.map(pk=>({product:p.name,pack:pk.label,path:variantPath(p.slug,pk.id),pricePaise:Number.isFinite(pk.price)?Math.round(pk.price*100):null,stock:pk.stock??null,issues:feedIssues(p,pk,base).join("; "),descriptionPresent:p.description?.trim()||p.tagline?.trim()?"yes":"no",foodLabelIssues:[!p.ingredients?"Ingredients":null,!p.netQty?"Net quantity":null,!p.storageNote?"Storage":null].filter(Boolean).join(", ")})));
 const seo={indexingAllowed:indexingAllowed(),feedApproved:settings.merchantFeedApproved,publicFeedEnabled:indexingAllowed()&&settings.merchantFeedApproved,base,products:products.length,variants:seoRows.length,feedReady:seoRows.filter(r=>!r.issues).length,rows:seoRows};
 const meta={from,to,asOf:now.toISOString(),measurementEnabled:visitEnabled(),retentionDays:visitRetention/DAY,canExport:can(actor.role,"reports","manage",actor.staffAccess),canFeed:can(actor.role,"settings","manage",actor.staffAccess)};
 if(format!=="json"){const rows=format==="channels"?result.funnel.channels:format==="campaigns"?result.campaigns:format==="acquisition"?result.sources:seoRows;const cols=format==="channels"?["channel","visits","viewed","basket","checkout","converted","orders","newBuyerOrders","orderValuePaise","netCollectedPaise","conversion","matureCheckout","unconvertedCheckout","unconvertedCheckoutRate"]:format==="campaigns"?["name","channel","coupon","orders","newBuyers","orderValuePaise","netCollectedPaise","discountPaise","spendPaise","fullWindow","orderValueToSpend","costPerNewBuyerPaise"]:format==="acquisition"?["source","orders","newBuyers","linkedBuyers","unlinkedOrders","orderValuePaise","netCollectedPaise"]:["product","pack","path","pricePaise","stock","issues","descriptionPresent","foodLabelIssues"];
 const workbook=reportWorkbook(cols,rows,[["From IST",from],["To IST",to],["As of",meta.asOf],["Scope","Opt-in visit cohorts only; client telemetry indicative, order conversion server-backed; 30-day retention. Order source and coupon reports independently scoped to order creation dates."],["Money","INR paise; order-value-to-spend is descriptive, not incremental ROI. Full completed campaign window required for cost ratios."],["SEO","Local catalogue/feed validation; no external crawl or ranking verification."]]);await audit(actor,"marketing.export","report",format,{after:{from,to}});return new Response(new Uint8Array(workbook),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":'attachment; filename="marketing-'+format+'.xlsx"',"Cache-Control":"no-store"}});}
 return json({...result,seo:{...seo,rows:seoRows.slice(0,300)},meta});
 });}
