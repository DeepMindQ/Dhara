"use client";
import {visitEvent} from "./commerce-visit-client";
import {analyticsConsent,measurementPattern} from "./analytics-policy";
type GWindow=Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;dharaAnalyticsId?:string};
export const consentKey="dhara-analytics-consent-v2";
export function trackCommerce(name:"view_item"|"add_to_cart"|"begin_checkout",items:{item_id:string;price:number;quantity:number}[]){
 visitEvent(name);
 const w=window as GWindow;
 try{if(!w.dharaAnalyticsId||!measurementPattern.test(w.dharaAnalyticsId)||analyticsConsent(localStorage.getItem(consentKey))!=="accept")return;}catch{return;}
 w.gtag?.("event",name,{send_to:w.dharaAnalyticsId,currency:"INR",items:items.map(i=>({item_id:i.item_id,price:i.price,quantity:i.quantity}))});
}
