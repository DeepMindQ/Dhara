export const DEPARTMENTS=["Management","Operations","Finance","Customer service","Marketing","Warehouse","Technology","Other"] as const;
export type Restriction="none"|"view";
export type StaffRestrictions=Record<string,Restriction>;
export function parseRestrictions(raw:string|undefined):StaffRestrictions|null{
 try{const o=JSON.parse(raw??"{}");if(!o||typeof o!=="object"||Array.isArray(o)||Object.values(o).some(v=>v!=="none"&&v!=="view"))return null;return o as StaffRestrictions;}catch{return null;}
}
export function restricted(base:boolean,role:string,module:string,level:"view"|"manage",raw?:string){
 if(!base)return false;if(role==="SUPER_ADMIN")return true;const r=parseRestrictions(raw);if(!r)return false;return r[module]!=="none"&&!(level==="manage"&&r[module]==="view");
}
export function taskPerformance(tasks:{status:string;dueAt:Date;completedAt:Date|null}[],start:Date,now:Date){
 const open=tasks.filter(t=>t.status==="open"),completed=tasks.filter(t=>t.status==="completed"&&t.completedAt&&t.completedAt>=start&&t.completedAt<=now),onTime=completed.filter(t=>t.completedAt!<=t.dueAt).length;
 return {open:open.length,overdue:open.filter(t=>t.dueAt<now).length,completed:completed.length,onTime,onTimePercent:completed.length?onTime/completed.length*100:null};
}
