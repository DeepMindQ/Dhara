import {db} from "@/lib/db";
import {randomUUID,timingSafeEqual,createHash} from "node:crypto";
export const maintenanceKey="operations-maintenance-v1";
const leaseMs=20*60*1000;
export type MaintenanceRecord={runId:string;startedAt:string;finishedAt:string|null;status:"running"|"success"|"partial_failure";lastSuccessAt:string|null;failedStages:string[]};
function decode(value:string|undefined):MaintenanceRecord|null{try{const r=JSON.parse(value??"null");return r&&typeof r.runId==="string"&&typeof r.startedAt==="string"&&Number.isFinite(Date.parse(r.startedAt))&&["running","success","partial_failure"].includes(r.status)?r:null;}catch{return null;}}
export function schedulerAuthorized(provided:string,secret:string){const hash=(s:string)=>createHash("sha256").update(s).digest();return Boolean(secret&&provided&&timingSafeEqual(hash(provided),hash(secret)));}
export async function readMaintenance(){return decode((await db.setting.findUnique({where:{key:maintenanceKey}}))?.value);}
export async function claimMaintenance(){
 return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${maintenanceKey}))`;
 const previous=decode((await tx.setting.findUnique({where:{key:maintenanceKey}}))?.value),now=new Date();
 if(previous?.status==="running"&&+now-Date.parse(previous.startedAt)<leaseMs)return null;
 const record:MaintenanceRecord={runId:randomUUID(),startedAt:now.toISOString(),finishedAt:null,status:"running",lastSuccessAt:previous?.lastSuccessAt??null,failedStages:[]};
 await tx.setting.upsert({where:{key:maintenanceKey},update:{value:JSON.stringify(record)},create:{key:maintenanceKey,value:JSON.stringify(record)}});
 return record;
 },{timeout:10000,maxWait:10000});
}
export async function finishMaintenance(record:MaintenanceRecord,failedStages:string[]){
 return db.$transaction(async tx=>{
 await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${maintenanceKey}))`;
 const current=decode((await tx.setting.findUnique({where:{key:maintenanceKey}}))?.value);
 if(current?.runId!==record.runId||current.status!=="running"||Date.now()-Date.parse(current.startedAt)>=leaseMs)return false;
 const finishedAt=new Date().toISOString();
 const next:MaintenanceRecord={...record,finishedAt,status:failedStages.length?"partial_failure":"success",failedStages,lastSuccessAt:failedStages.length?record.lastSuccessAt:finishedAt};
 await tx.setting.update({where:{key:maintenanceKey},data:{value:JSON.stringify(next)}});
 return true;
 },{timeout:10000,maxWait:10000});
}
