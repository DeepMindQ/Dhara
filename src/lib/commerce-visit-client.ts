"use client";
import {acquisitionChannel} from "./marketing-intelligence";
import {analyticsConsent} from "./analytics-policy";
const key="dhara-commerce-visit-v1",choiceKey="dhara-analytics-consent-v1";
let enabled=false;let queue:Promise<unknown>=Promise.resolve();
type Token={token:string;created:number};
function read():Token|null{try{const v=JSON.parse(sessionStorage.getItem(key)??"null");return v&&typeof v.token==="string"&&typeof v.created==="number"?v:null;}catch{return null;}}
function send(token:string,action:string,channel?:string){queue=queue.catch(()=>{}).then(()=>fetch("/api/store/commerce-visit",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token,action,channel}),keepalive:true})).catch(()=>{});return queue;}
export function enableVisit(value:boolean){enabled=value;if(!value)return;try{if(analyticsConsent(localStorage.getItem(choiceKey))!=="accept")return;let t=read();if(!t||Date.now()-t.created>=86400000){t={token:crypto.randomUUID(),created:Date.now()};sessionStorage.setItem(key,JSON.stringify(t));}const medium=new URLSearchParams(location.search).get("utm_medium");let external=false;try{external=!!document.referrer&&new URL(document.referrer).origin!==location.origin;}catch{}void send(t.token,"start",acquisitionChannel(medium,external));}catch{}}
export function visitEvent(action:"view_item"|"add_to_cart"|"begin_checkout"){if(!enabled)return;try{const t=read();if(t&&Date.now()-t.created<86400000&&analyticsConsent(localStorage.getItem(choiceKey))==="accept")void send(t.token,action);}catch{}}
export function withdrawVisit(){const t=read();enabled=false;try{sessionStorage.removeItem(key);}catch{}if(t)void send(t.token,"withdraw");}
export function visitHeader():Record<string,string>{try{const t=read();if(enabled&&t&&Date.now()-t.created<86400000&&analyticsConsent(localStorage.getItem(choiceKey))==="accept")return {"x-commerce-visit":t.token};}catch{}return {};}
