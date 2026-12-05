"use client";
import {enableVisit,withdrawVisit,visitEvent} from "@/lib/commerce-visit-client";
import {useEffect,useState} from "react";
import {analyticsConsent,measurementPattern,type AnalyticsChoice} from "@/lib/analytics-policy";
import {consentKey,trackCommerce} from "@/lib/analytics-client";
type GWindow=Window&{dataLayer?:unknown[];gtag?:(...args:unknown[])=>void;dharaAnalyticsId?:string};
export function AnalyticsConsent({id,item,firstParty=false}:{id:string;firstParty?:boolean;item?:{item_id:string;price:number;quantity:number}}){
 const [choice,setChoice]=useState<AnalyticsChoice|null>(null),[ready,setReady]=useState(false),[manage,setManage]=useState(false);
 const itemId=item?.item_id,price=item?.price,quantity=item?.quantity;
 useEffect(()=>{const timer=window.setTimeout(()=>{try{setChoice(analyticsConsent(localStorage.getItem(consentKey)));}catch{}setReady(true);},0);return ()=>window.clearTimeout(timer);},[]);
 useEffect(()=>{
  if(!ready)return;
  if(firstParty){if(choice==="accept"){enableVisit(true);if(itemId)visitEvent("view_item");}else if(choice==="reject")withdrawVisit();}
  if(!measurementPattern.test(id))return;
  const w=window as GWindow;
  Object.assign(w,{["ga-disable-"+id]:choice!=="accept"});
  if(choice!=="accept"){w.dharaAnalyticsId=undefined;w.gtag?.("consent","update",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});return;}
  w.dharaAnalyticsId=id;
  if(!w.gtag){w.dataLayer=w.dataLayer??[];w.gtag=function(...args:unknown[]){w.dataLayer?.push(args);};w.gtag("consent","default",{analytics_storage:"denied",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});w.gtag("js",new Date());}
  w.gtag("consent","update",{analytics_storage:"granted",ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied"});
  w.gtag("config",id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+location.pathname,page_referrer:""});
  if(!document.getElementById("dhara-ga")){const s=document.createElement("script");s.id="dhara-ga";s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(id);document.head.append(s);}
  w.gtag("event","page_view",{send_to:id,page_location:location.origin+location.pathname,page_referrer:""});
  if(itemId&&price!==undefined&&quantity!==undefined)trackCommerce("view_item",[{item_id:itemId,price,quantity}]);
  return ()=>{w.dharaAnalyticsId=undefined;};
 },[id,choice,ready,itemId,price,quantity,firstParty]);
 function choose(v:AnalyticsChoice){try{localStorage.setItem(consentKey,v);}catch{}setChoice(v);setManage(false);if(v==="reject"){withdrawVisit();const w=window as GWindow;Object.assign(w,{["ga-disable-"+id]:true});w.dharaAnalyticsId=undefined;for(const cookie of document.cookie.split(";")){const name=cookie.split("=")[0].trim();if(/^_ga(?:_|$)/.test(name)){document.cookie=name+"=; Max-Age=0; Path=/";document.cookie=name+"=; Max-Age=0; Path=/; Domain="+location.hostname;}}}}
 if(!ready||(!firstParty&&!measurementPattern.test(id)))return null;
 return <aside aria-label="Analytics privacy preferences" className="mx-auto my-3 max-w-5xl rounded-xl border bg-card p-4 text-sm">{choice===null||manage?<><p className="font-semibold">Optional website analytics</p><p>With your permission, optional store analytics measures visits and shopping interactions. Where enabled, Google Analytics also receives shopping events. Advertising tracking is disabled. Store measurement uses a temporary tab identifier linked to checkout records for up to 30 days, without transmitting contact details in analytics events. You can withdraw consent for this tab. Essential basket and account functions work either way.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" className="rounded border px-3 py-2" onClick={()=>choose("reject")}>Reject analytics</button><button type="button" className="rounded border px-3 py-2" onClick={()=>choose("accept")}>Accept analytics</button></div></>:<button type="button" className="underline" onClick={()=>setManage(true)}>Manage analytics preferences</button>}</aside>;
}
