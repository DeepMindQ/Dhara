import {z} from "zod";
import {DEFAULT_CONTENT,validDay} from "./store-content";
export const SECTION_IDS=["bundles","trust","shop","method","compare","story","purity","sources","faq","ticker","editorial"] as const;
export const NAV_IDS=["shop","bundles","method","compare","story","purity","sources","faq","editorial"] as const;
export const SECTION_LABELS:Record<typeof SECTION_IDS[number],string>={bundles:"Bundle packs",trust:"Trust strip",shop:"Product catalogue",method:"Our process",compare:"Product comparison",story:"Our story",purity:"Purity",sources:"Source regions",faq:"Frequently asked questions",ticker:"Brand ticker",editorial:"Custom editorial section"};
const media=z.string().regex(/^[a-z0-9]{20,40}$/).or(z.literal(""));
const link=z.enum(["#shop","#bundles","#method","#compare","#story","#purity","#sources","#faq","#editorial"]);
const image=z.object({mediaId:media,alt:z.string().trim().max(160)}).refine(x=>!x.mediaId||x.alt.length>0,"Image alternative text is required");
export const coreSchema=z.object({announcement:z.string().trim().max(120),heroTitle:z.string().trim().max(100),heroDescription:z.string().trim().max(500),campaignEnabled:z.boolean(),campaignTitle:z.string().trim().max(100),campaignDescription:z.string().trim().max(300),couponCode:z.string().trim().toUpperCase().max(20),start:z.string().max(10),end:z.string().max(10)}).refine(c=>!c.campaignEnabled||Boolean(c.campaignTitle&&c.couponCode&&validDay(c.start)&&validDay(c.end)&&c.start<=c.end),"Enabled campaign requires title, coupon and valid dates");
export const bannerSchema=z.object({id:z.string().uuid(),enabled:z.boolean(),title:z.string().trim().min(1).max(100),body:z.string().trim().max(300),image,buttonLabel:z.string().trim().max(40),href:link,startsAt:z.string().datetime({offset:true}).nullable(),endsAt:z.string().datetime({offset:true}).nullable(),couponCode:z.string().trim().toUpperCase().max(20),tone:z.enum(["forest","cream","gold"])}).refine(b=>!b.startsAt||!b.endsAt||+new Date(b.startsAt)<+new Date(b.endsAt),"Banner end must follow start");
export const websiteSchema=z.object({core:coreSchema,heroImage:image,sections:z.array(z.object({id:z.enum(SECTION_IDS),enabled:z.boolean(),heading:z.string().trim().max(100),body:z.string().trim().max(1000)})).length(SECTION_IDS.length),navigation:z.array(z.object({id:z.enum(NAV_IDS),label:z.string().trim().min(1).max(30)})).min(1).max(6),banners:z.array(bannerSchema).max(8),gallery:z.array(z.object({id:z.string().uuid(),image,caption:z.string().trim().max(160)})).max(8)}).superRefine((d,ctx)=>{
 const fail=(message:string)=>ctx.addIssue({code:"custom",message});if(new Set(d.sections.map(s=>s.id)).size!==SECTION_IDS.length||!d.sections.some(s=>s.id==="shop"&&s.enabled))fail("Every section must occur once and the catalogue must stay enabled");
 if(new Set(d.navigation.map(n=>n.id)).size!==d.navigation.length||!d.navigation.some(n=>n.id==="shop")||d.navigation.some(n=>!d.sections.some(s=>s.id===n.id&&s.enabled)))fail("Navigation must include Shop and link only to enabled sections");
 if(new Set(d.banners.map(b=>b.id)).size!==d.banners.length||new Set(d.gallery.map(g=>g.id)).size!==d.gallery.length)fail("Duplicate content block");
 if(d.banners.some(b=>b.enabled&&b.buttonLabel&&!d.sections.some(s=>"#"+s.id===b.href&&s.enabled)))fail("Banner link must point to an enabled section");
 if(d.gallery.some(g=>!g.image.mediaId))fail("Choose an image for each gallery entry");
});
export type WebsiteDocument=z.infer<typeof websiteSchema>;
export type Banner=z.infer<typeof bannerSchema>;
export const DEFAULT_WEBSITE:WebsiteDocument={core:DEFAULT_CONTENT,heroImage:{mediaId:"",alt:""},sections:SECTION_IDS.map(id=>({id,enabled:id!=="editorial",heading:"",body:""})),navigation:[{id:"shop",label:"Shop"},{id:"method",label:"Process"},{id:"bundles",label:"Bundles"},{id:"story",label:"Our Story"},{id:"faq",label:"FAQ"}],banners:[],gallery:[]};
export function mediaIds(d:WebsiteDocument){return [...new Set([d.heroImage.mediaId,...d.banners.map(b=>b.image.mediaId),...d.gallery.map(g=>g.image.mediaId)].filter(Boolean))];}
export function visibleBanner(b:Banner,now:Date){return b.enabled&&(!b.startsAt||+new Date(b.startsAt)<=+now)&&(!b.endsAt||+new Date(b.endsAt)>+now);}
export function mediaUrl(id:string){return id?"/api/website-media/"+id:"";}
