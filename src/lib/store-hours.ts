// Interpret only the approved daily schedule, not arbitrary merchant text.
export function dailyStoreHours(hours:string|undefined,now:Date){
 if(hours!=="Monday – Sunday, 9:00 AM – 10:00 PM")return null;
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const mins=Number(parts.find(p=>p.type==="hour")?.value)*60+Number(parts.find(p=>p.type==="minute")?.value);
 return mins>=540&&mins<1320;
}
