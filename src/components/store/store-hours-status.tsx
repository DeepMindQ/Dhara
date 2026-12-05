"use client";
import {useEffect,useState} from "react";
export function StoreHoursStatus({hours}:{hours:string}){
 const [open,setOpen]=useState<boolean|null>(null);
 useEffect(()=>{const update=()=>{if(!/^Monday\s*[–—-]\s*Sunday,\s*9:00\s*AM\s*[–—-]\s*10:00\s*PM$/i.test(hours)){setOpen(null);return;}const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());const mins=Number(parts.find(p=>p.type==="hour")?.value)*60+Number(parts.find(p=>p.type==="minute")?.value);setOpen(mins>=540&&mins<1320);};update();const t=window.setInterval(update,30000);return()=>window.clearInterval(t);},[hours]);
 return open===null?null:<p className="mt-1 font-medium text-cream/90">{open?"Open now":"Currently closed"} · Based on regular hours (IST)</p>;
}
