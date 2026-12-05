"use client";
import {visitEvent} from "./commerce-visit-client";
import {analyticsConsent,measurementPattern} from "./analytics-policy";
type GWindow=Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;dharaAnalyticsId?:string};
export const consentKey="dhara-analytics-consent-v2";
function analyticsWindow(){try{const w=window as GWindow;if(!w.dharaAnalyticsId||!measurementPattern.test(w.dharaAnalyticsId)||analyticsConsent(localStorage.getItem(consentKey))!=="accept"||typeof w.gtag!=="function")return null;return w;}catch{return null;}}
function emit(name:string,parameters:Record<string,unknown>){try{const w=analyticsWindow();if(!w)return false;w.gtag?.("event",name,{...parameters,send_to:w.dharaAnalyticsId,page_location:location.origin+location.pathname,page_referrer:"",viewport_group:window.innerWidth<768?"compact":window.innerWidth<1024?"medium":"wide"});return true;}catch{return false;}}
export function trackDiscovery(action:"search_selection"|"search_pack_add"|"bundle_view"|"bundle_add",surface:"header"|"bundle_shelf"){emit(action,{surface});}
export function trackConfirmedOrder(orderId:string,total:number){if(!analyticsWindow()||typeof orderId!=="string"||!orderId||!Number.isFinite(total)||total<0)return;try{const key="dhara-ga-purchase:"+orderId;if(sessionStorage.getItem(key))return;if(emit("purchase",{transaction_id:orderId,currency:"INR",value:total}))sessionStorage.setItem(key,"1");}catch{/* Measurement must never interrupt a confirmed order. */}}
export function trackCommerce(name:"view_item"|"add_to_cart"|"begin_checkout",items:{item_id:string;price:number;quantity:number}[]){
 try{visitEvent(name);}catch{/* Optional measurement must not interrupt shopping. */}
 emit(name,{currency:"INR",items:items.map(i=>({item_id:i.item_id,price:i.price,quantity:i.quantity}))});
}
