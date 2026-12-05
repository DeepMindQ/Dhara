"use client";
import {useEffect,useState} from "react";
import type {CartItem} from "./types";
import type {BasketEvidence} from "./basket-evidence";
const backend=process.env.NEXT_PUBLIC_BACKEND==="1";
export function useBasketEvidence(open:boolean,items:CartItem[]){
 const scope=JSON.stringify(items.map(i=>({productId:i.productId,packId:i.packId,qty:i.qty})));
 const [result,setResult]=useState<{scope:string;lines:BasketEvidence[];error:boolean}|null>(null),[revision,setRevision]=useState(0);
 useEffect(()=>{const controller=new AbortController();const load=async()=>{await Promise.resolve();if(controller.signal.aborted)return;setResult(null);if(!open||!backend||!items.length)return;return fetch("/api/store/basket-check",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({items:JSON.parse(scope)}),signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();if(!controller.signal.aborted)setResult({scope,lines:d.lines,error:false});}).catch(()=>{if(!controller.signal.aborted)setResult({scope,lines:[],error:true});});};void load();return()=>controller.abort();},[open,scope,revision,items.length]);
 const current=result?.scope===scope?result:null,lines=backend?current?.lines??[]:items.map(i=>({key:i.key,price:i.unitPrice,maxQty:i.maxQty??20,reason:null}));
 const ready=!backend||!items.length||Boolean(current&&!current.error&&lines.length===items.length);
 const blocked=items.some(i=>{const l=lines.find(v=>v.key===i.key);return !l||l.reason!==null||l.price!==i.unitPrice;});
 return {lines,ready,error:Boolean(current?.error),blocked:items.length>0&&(!ready||blocked),refresh:()=>{setResult(null);setRevision(v=>v+1);}};
}
