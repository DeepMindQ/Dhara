// Durable business emails only. Verification codes remain synchronous.
import {db} from "@/lib/db";
import {env} from "@/lib/env";
import {templateByKey,renderTemplate,type TemplateKey} from "./email";
import {randomUUID} from "node:crypto";
import type {Prisma,EmailOutbox} from "@prisma/client";
type BusinessTemplate=Exclude<TemplateKey,"otp"|"password_reset">;
export async function queueBusinessEmail(tx:Prisma.TransactionClient,id:string,to:string|null|undefined,key:BusinessTemplate,vars:Record<string,string|number>){
 if(!to)return;
 const row=await tx.emailTemplate.findUnique({where:{key}});
 if(row&&!row.active)return;
 const def=row??templateByKey(key);
 if(!def)throw Error("Missing email template");
 await tx.emailOutbox.upsert({where:{id},update:{},create:{id,recipient:to,templateKey:key,subject:renderTemplate(def.subject,vars).replace(/\s+/g," ").trim(),html:renderTemplate(def.body,vars)}});
}
type Delivery=(row:EmailOutbox)=>Promise<string>;
async function deliver(row:EmailOutbox){
 const res=await fetch("https://api.resend.com/emails",{method:"POST",headers:{authorization:"Bearer "+env.RESEND_API_KEY,"content-type":"application/json","Idempotency-Key":row.id},body:JSON.stringify({from:row.sender,to:[row.recipient],subject:row.subject,html:row.html}),signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error("Email provider status "+res.status);
 const data=await res.json();
 if(typeof data.id!=="string"||!data.id)throw Error("Provider outcome uncertain");
 return data.id;
}
export async function processEmailOutbox(options:{delivery?:Delivery;enabled?:boolean;limit?:number;ids?:string[]}={}){
 if(!(options.enabled??env.emailEnabled))return {sent:0,retry:0,failed:0,disabled:true};
 const now=new Date(),stale=new Date(+now-120000);
 const scope=options.ids?{id:{in:options.ids}}:{};
 const rows=await db.emailOutbox.findMany({where:{...scope,OR:[{status:"pending",nextAttemptAt:{lte:now}},{status:"sending",claimedAt:{lt:stale}}]},orderBy:{createdAt:"asc"},take:Math.min(25,options.limit??10)});
 let sent=0,retry=0,failed=0;
 for(const row of rows){
  const token=randomUUID(),first=row.firstAttemptAt??now;
  const expired=+now-+first>=23*3600000||row.attempts>=6;
  const changed=await db.emailOutbox.updateMany({where:{id:row.id,status:row.status,attempts:row.attempts,claimToken:row.claimToken},data:expired?{status:"failed",lastError:"Retry window exhausted; review provider history"}:{status:"sending",claimToken:token,claimedAt:now,firstAttemptAt:first,attempts:{increment:1},sender:row.sender??env.emailFrom}});
  if(changed.count!==1)continue;
  if(expired){failed++;continue;}
  const current=await db.emailOutbox.findUniqueOrThrow({where:{id:row.id}});
  try{
    const providerId=await (options.delivery??deliver)(current);
    const done=await db.emailOutbox.updateMany({where:{id:row.id,claimToken:token},data:{status:"sent",sentAt:new Date(),providerId,claimToken:null,lastError:null,html:"",subject:""}});
    sent+=done.count;
  }catch{
    const terminal=current.attempts>=6;
    const done=await db.emailOutbox.updateMany({where:{id:row.id,claimToken:token},data:{status:terminal?"failed":"pending",nextAttemptAt:new Date(Date.now()+Math.min(3600,60*2**current.attempts)*1000),claimToken:null,lastError:"Email delivery failed or outcome uncertain"}});
    if(terminal)failed+=done.count;else retry+=done.count;
  }
 }
 return {sent,retry,failed,disabled:false};
}
