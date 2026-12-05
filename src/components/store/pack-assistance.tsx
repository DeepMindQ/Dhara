"use client";
import * as React from "react";
import {Truck,MessageCircle} from "lucide-react";
import {Button} from "@/components/ui/button";
export function PackAssistance({name,pack,whatsapp=""}:{name:string;pack?:string;whatsapp?:string}){
 const [pin,setPin]=React.useState(""),[result,setResult]=React.useState<{pin:string;state:"checking"|"available"|"unavailable"|"error"}|null>(null);
 const request=React.useRef<AbortController|null>(null);
 React.useEffect(()=>()=>request.current?.abort(),[]);
 const state=result?.pin===pin?result.state:null;
 async function check(){
  if(!/^[1-9]\d{5}$/.test(pin)||state==="checking")return;
  request.current?.abort();const controller=new AbortController();request.current=controller;setResult({pin,state:"checking"});
  try{const r=await fetch("/api/store/delivery-check?pin="+encodeURIComponent(pin),{cache:"no-store",signal:controller.signal});if(!r.ok)throw Error();const data=await r.json();if(!controller.signal.aborted)setResult({pin,state:data.serviceable===true?"available":"unavailable"});}
  catch{if(!controller.signal.aborted)setResult({pin,state:"error"});}
 }
 return <section aria-label="Delivery and product enquiries" className="mt-4 space-y-3 rounded-xl border bg-card p-3">
 {process.env.NEXT_PUBLIC_BACKEND==="1"&&<div><h3 className="flex items-center gap-2 text-sm font-semibold text-forest"><Truck className="h-4 w-4" aria-hidden="true"/>Check delivery serviceability</h3><div className="mt-2 flex flex-wrap items-end gap-2"><label className="min-w-[120px] flex-1 text-xs font-medium">Delivery PIN code<input type="text" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={e=>{request.current?.abort();setResult(null);setPin(e.target.value.replace(/\D/g,"").slice(0,6));}} placeholder="6-digit PIN" className="mt-1 block h-11 w-full rounded-lg border bg-background px-3 text-sm"/></label><Button type="button" variant="outline" className="min-h-11" disabled={!/^[1-9]\d{5}$/.test(pin)||state==="checking"} onClick={()=>void check()}>{state==="checking"?"Checking…":state==="error"?"Retry":"Check delivery"}</Button></div>{state&&<p role="status" className="mt-2 text-xs text-muted-foreground">{state==="checking"?"Checking serviceability…":state==="available"?"PIN code eligible for delivery under our current policy. Final stock and charges are confirmed at checkout; courier coverage is confirmed before dispatch.":state==="unavailable"?"Delivery is not currently available for this PIN code.":"Unable to verify delivery. Please retry."}</p>}</div>}
 {/^[1-9]\d{7,14}$/.test(whatsapp)&&<a href={"https://wa.me/"+whatsapp+"?text="+encodeURIComponent("Hello Dhara Naturals, I would like to enquire about "+name+(pack?" — "+pack:"")+".")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-leaf-dark underline"><MessageCircle className="h-4 w-4" aria-hidden="true"/>Enquire about this product</a>}
 </section>;
}
