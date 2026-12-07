import {db} from "@/lib/db";
import type {Prisma} from "@prisma/client";
import {createHash,randomUUID} from "node:crypto";
import {DEFAULT_WEBSITE,websiteSchema,mediaIds,visibleBanner,type WebsiteDocument} from "@/lib/website-cms";
import {DEFAULT_CONTENT,publicCouponStatus,type StoreContent} from "@/lib/store-content";
import {json,type SessionUser} from "@/lib/server/auth";
export const CMS_KEY="website-cms",CORE_KEY="website-content";
type Actor=Pick<SessionUser,"id"|"name"|"role">;
type Revision={id:string;publishedAt:string;actor:Actor;document:WebsiteDocument};
type Scheduled={document:WebsiteDocument;at:string;baseHash:string;actor:Actor};
export type CmsState={version:number;draft:WebsiteDocument;published:WebsiteDocument;history:Revision[];scheduled:Scheduled|null;lastIssue:string|null};
type Reader=Pick<Prisma.TransactionClient,"setting">;
const hash=(s:unknown)=>createHash("sha256").update(JSON.stringify(s)).digest("hex");
const staff=(actor:Actor):Actor=>({id:actor.id,name:actor.name,role:actor.role});
async function core(client:Reader):Promise<StoreContent>{const r=await client.setting.findUnique({where:{key:CORE_KEY}});return r?{...DEFAULT_CONTENT,...JSON.parse(r.value)}:DEFAULT_CONTENT;}
async function state(client:Reader):Promise<CmsState>{const [row,current]=await Promise.all([client.setting.findUnique({where:{key:CMS_KEY}}),core(client)]);if(!row){const initial={...structuredClone(DEFAULT_WEBSITE),core:current};return {version:0,draft:initial,published:initial,history:[],scheduled:null,lastIssue:null};}const saved=JSON.parse(row.value) as CmsState;return {...saved,published:{...saved.published,core:current}};}
export async function cmsState(){return db.$transaction(tx=>state(tx),{isolationLevel:"RepeatableRead"});}
export async function lockWebsiteContent(tx:Prisma.TransactionClient){await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${CORE_KEY}))`;}
async function validate(tx:Prisma.TransactionClient,d:WebsiteDocument){const checked=websiteSchema.safeParse(d);if(!checked.success)throw json({error:checked.error.issues[0]?.message??"Invalid content"},400);const ids=mediaIds(d);if(ids.length&&await tx.privateAttachment.count({where:{id:{in:ids},purpose:"website"}})!==ids.length)throw json({error:"An image is missing from the media library"},400);const codes=[...new Set([d.core.campaignEnabled?d.core.couponCode:"",...d.banners.map(b=>b.couponCode)].filter(Boolean))];if(codes.length&&await tx.coupon.count({where:{code:{in:codes}}})!==codes.length)throw json({error:"A linked coupon does not exist"},400);}
async function save(tx:Prisma.TransactionClient,s:CmsState,actor:Actor,action:string){await tx.setting.upsert({where:{key:CMS_KEY},create:{key:CMS_KEY,value:JSON.stringify(s)},update:{value:JSON.stringify(s)}});await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"website."+action,entity:"settings",entityId:CMS_KEY,after:JSON.stringify({version:s.version,scheduledAt:s.scheduled?.at??null,latestPublication:s.history[0]?.id??null,issue:s.lastIssue})}});}
async function publish(tx:Prisma.TransactionClient,s:CmsState,d:WebsiteDocument,actor:Actor,now:Date){await validate(tx,d);const revision={id:randomUUID(),publishedAt:now.toISOString(),actor:staff(actor),document:d};await tx.setting.upsert({where:{key:CORE_KEY},create:{key:CORE_KEY,value:JSON.stringify(d.core)},update:{value:JSON.stringify(d.core)}});return {...s,published:d,history:[revision,...s.history].slice(0,30),scheduled:null,lastIssue:null};}
// Compatibility endpoint: immediate core changes must invalidate previously loaded CMS versions.
export async function updateLegacyCore(actor:Actor,c:StoreContent){
 return db.$transaction(async tx=>{
  await lockWebsiteContent(tx);
  const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});
  if(!current?.isActive||current.role!=="SUPER_ADMIN")throw json({error:"Owner access required"},403);
  if(c.campaignEnabled&&!await tx.coupon.findUnique({where:{code:c.couponCode}}))throw json({error:"Coupon not found"},400);
  const s=await state(tx),old=await tx.setting.findUnique({where:{key:CORE_KEY}});
  const published={...s.published,core:c},draft=hash(s.draft.core)===hash(s.published.core)?{...s.draft,core:c}:s.draft;
  const next:CmsState={...s,version:s.version+1,draft,published,history:[{id:randomUUID(),publishedAt:new Date().toISOString(),actor:staff(actor),document:published},...s.history].slice(0,30),lastIssue:null};
  await tx.setting.upsert({where:{key:CORE_KEY},create:{key:CORE_KEY,value:JSON.stringify(c)},update:{value:JSON.stringify(c)}});
  await tx.setting.upsert({where:{key:CMS_KEY},create:{key:CMS_KEY,value:JSON.stringify(next)},update:{value:JSON.stringify(next)}});
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"website.content.update",entity:"settings",entityId:CORE_KEY,before:old?.value??null,after:JSON.stringify(c)}});
  return c;
 });
}
export async function changeCms(actor:Actor,cmd:{version:number;action:"save"|"publish"|"schedule"|"cancel"|"restore";document?:WebsiteDocument;at?:string;revisionId?:string}){
 return db.$transaction(async tx=>{await lockWebsiteContent(tx);let s=await state(tx);if(s.version!==cmd.version)throw json({error:"Content changed; reload the studio"},409);const current=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});if(!current?.isActive||current.role!=="SUPER_ADMIN")throw json({error:"Owner access required"},403);
 const now=new Date();s={...s,version:s.version+1,lastIssue:null};
 if(cmd.action==="save"){if(!cmd.document)throw json({error:"Draft required"},400);await validate(tx,cmd.document);s.draft=cmd.document;}
 if(cmd.action==="publish")s=await publish(tx,s,s.draft,actor,now);
 if(cmd.action==="schedule"){if(s.scheduled)throw json({error:"Cancel the existing scheduled release before creating another"},409);const at=cmd.at?new Date(cmd.at):null;if(!at||!Number.isFinite(+at)||+at<=+now||+at>+now+366*86400000)throw json({error:"Choose a future date within one year"},400);await validate(tx,s.draft);s.scheduled={document:structuredClone(s.draft),at:at.toISOString(),baseHash:hash(s.published),actor:staff(actor)};}
 if(cmd.action==="cancel"){if(!s.scheduled)throw json({error:"No scheduled release"},409);s.scheduled=null;}
 if(cmd.action==="restore"){const r=s.history.find(r=>r.id===cmd.revisionId);if(!r)throw json({error:"Revision unavailable"},404);await validate(tx,r.document);s.draft=structuredClone(r.document);}
 await save(tx,s,actor,cmd.action);return s;
 });
}
export async function processDueWebsitePublication(now=new Date()){
 return db.$transaction(async tx=>{await lockWebsiteContent(tx);let s=await state(tx);const job=s.scheduled;if(!job||+new Date(job.at)>+now)return {published:0,conflict:0};const actor=job.actor,owner=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});let issue:string|null=null;if(!owner?.isActive||owner.role!=="SUPER_ADMIN"||hash(s.published)!==job.baseHash)issue="Scheduled release conflicts with current publication or owner access";
 if(!issue){try{await validate(tx,job.document);}catch(e){if(e instanceof Response)issue="Scheduled release has invalid image or coupon references";else throw e;}}
 s={...s,version:s.version+1};if(issue){s={...s,scheduled:null,lastIssue:issue};await save(tx,s,actor,"schedule_conflict");return {published:0,conflict:1};}s=await publish(tx,s,job.document,actor,now);await save(tx,s,actor,"scheduled_publish");return {published:1,conflict:0};});
}
// Only orphaned media can be removed. The same publication lock protects drafts, snapshots and retained rollback revisions.
export async function deleteWebsiteMedia(actor:Actor,id:string){
 return db.$transaction(async tx=>{
  await lockWebsiteContent(tx);
  const owner=await tx.user.findUnique({where:{id:actor.id},select:{role:true,isActive:true}});
  if(!owner?.isActive||owner.role!=="SUPER_ADMIN")throw json({error:"Owner access required"},403);
  const s=await state(tx),documents=[s.draft,s.published,...s.history.map(r=>r.document),...(s.scheduled?[s.scheduled.document]:[])];
  if(documents.some(d=>mediaIds(d).includes(id)))throw json({error:"Image is referenced by a draft, publication, schedule or retained revision"},409);
  const deleted=await tx.privateAttachment.deleteMany({where:{id,purpose:"website"}});
  if(deleted.count!==1)throw json({error:"Website image not found"},404);
  await tx.auditLog.create({data:{actorId:actor.id,actorName:actor.name,actorRole:actor.role,action:"website.media_delete",entity:"website_media",entityId:id}});
  return {deleted:true};
 });
}
export async function websiteReferencesCoupon(tx:Prisma.TransactionClient,code:string){
 const s=await state(tx),docs=[s.draft,s.published,...s.history.map(r=>r.document),...(s.scheduled?[s.scheduled.document]:[])];
 return docs.some(d=>d.core.couponCode===code||d.banners.some(b=>b.couponCode===code));
}
export async function getPublishedWebsite(){
 const s=await cmsState(),d=s.published,now=new Date(),banners=d.banners.filter(b=>visibleBanner(b,now));
 const codes=[...new Set(banners.map(b=>b.couponCode).filter(Boolean))];const coupons=codes.length?await db.coupon.findMany({where:{code:{in:codes}},select:{code:true,active:true,validFrom:true,validTo:true,maxUses:true,usedCount:true,audience:true,eligibleCustomerIds:true,minDeliveredOrders:true}}):[];
 return {...d,banners:banners.filter(b=>!b.couponCode||coupons.some(c=>c.code===b.couponCode&&publicCouponStatus(c,now)==="Publicly eligible"))};
}
