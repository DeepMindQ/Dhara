"use client";
import {visitEvent} from "./commerce-visit-client";
import {analyticsConsent,measurementPattern} from "./analytics-policy";
type GWindow=Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;dharaAnalyticsId?:string};
export const consentKey="dhara-analytics-consent-v2";
function analyticsWindow(){const w=window as GWindow;try{if(!w.dharaAnalyticsId||!measurementPattern.test(w.dharaAnalyticsId)||analyticsConsent(localStorage.getItem(consentKey))!=="accept")return null;}catch{return null;}return w;}
function pageEvidence(){return {page_location:location.origin+location.pathname,page_referrer:""};}
export function trackDiscovery(action:"search_selection"|"search_pack_add"|"bundle_view"|"bundle_add",surface:"header"|"bundle_shelf"){const w=analyticsWindow();if(!w)return;w.gtag?.("event",action,{send_to:w.dharaAnalyticsId,surface,...pageEvidence()});}
export function trackConfirmedOrder(orderId:string,total:number){const w=analyticsWindow();if(!w||!orderId||!Number.isFinite(total)||total<0)return;try{const key="dhara-ga-purchase:"+orderId;if(sessionStorage.getItem(key))return;sessionStorage.setItem(key,"1");}catch{return;}w.gtag?.("event","purchase",{send_to:w.dharaAnalyticsId,transaction_id:orderId,currency:"INR",value:total,...pageEvidence()});}
export function trackCommerce(name:"view_item"|"add_to_cart"|"begin_checkout",items:{item_id:string;price:number;quantity:number}[]){
 visitEvent(name);
 const w=window as GWindow;
 try{if(!w.dharaAnalyticsId||!measurementPattern.test(w.dharaAnalyticsId)||analyticsConsent(localStorage.getItem(consentKey))!=="accept")return;}catch{return;}
 w.gtag?.("event",name,{send_to:w.dharaAnalyticsId,currency:"INR",...pageEvidence(),items:items.map(i=>({item_id:i.item_id,price:i.price,quantity:i.quantity}))});
}
