import {db} from "@/lib/db";
import {DEFAULT_CONTENT,publicCampaign,type StoreContent} from "@/lib/store-content";
export const CONTENT_KEY="website-content";
export async function getStoreContent():Promise<StoreContent>{const row=await db.setting.findUnique({where:{key:CONTENT_KEY}});if(!row)return DEFAULT_CONTENT;try{return {...DEFAULT_CONTENT,...JSON.parse(row.value)};}catch{return DEFAULT_CONTENT;}}
export async function getPublicContent(){const content=await getStoreContent();const coupon=content.campaignEnabled&&content.couponCode?await db.coupon.findUnique({where:{code:content.couponCode},select:{active:true,validFrom:true,validTo:true,maxUses:true,usedCount:true}}):null;return {announcement:content.announcement,heroTitle:content.heroTitle,heroDescription:content.heroDescription,campaign:publicCampaign(content,coupon,new Date())};}
