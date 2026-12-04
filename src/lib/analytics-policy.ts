export const measurementPattern=/^G-[A-Z0-9]{4,20}$/;
export const analyticsId=(enabled:boolean,id:string,release:boolean)=>enabled&&release&&measurementPattern.test(id)?id:"";
export type AnalyticsChoice="accept"|"reject";
export const analyticsConsent=(value:string|null):AnalyticsChoice|null=>value==="accept"||value==="reject"?value:null;
