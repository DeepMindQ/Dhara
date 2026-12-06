// M11: real compiled app and disposable PostgreSQL only. Never target a merchant database.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHmac,randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {mkdir,writeFile} from "node:fs/promises";
import {performance} from "node:perf_hooks";
import {PrismaClient} from "@prisma/client";
const raw=process.env.DATABASE_URL??"";
const url=new URL(raw);
assert.ok(["postgresql:","postgres:"].includes(url.protocol)&&["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname==="/dhara_resilience"&&url.port==="5432","Dedicated disposable database required");
assert.ok(process.env.APP_ENV==="production"&&process.env.ALLOW_DEMO_SEED==="false"&&process.env.RAZORPAY_MODE==="off"&&!process.env.RAZORPAY_KEY_ID&&!process.env.RAZORPAY_KEY_SECRET&&!process.env.RESEND_API_KEY,"Commercial semantics without providers required");
const base="http://127.0.0.1:3133",dir="qa/resilience",db=new PrismaClient();
const appUrl=new URL(raw);appUrl.searchParams.set("connection_limit","4");appUrl.searchParams.set("pool_timeout","30");
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3133"],{stdio:"inherit",env:{...process.env,DATABASE_URL:appUrl.toString(),SITE_URL:base,NODE_ENV:"production",ALLOW_PAYMENT_SIMULATION:"false",SEO_INDEXING_ENABLED:"false",FIRST_PARTY_ANALYTICS_ENABLED:"false"}});
const evidence={scope:"Compiled application on isolated local PostgreSQL 16, four application DB connections; not GoDaddy or Neon WSS evidence",stages:[],startedAt:new Date().toISOString()};
const steps=[];
const percentile=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*p)-1)];
async function timed(fn){const start=performance.now();const res=await fn();const body=await res.text();return {status:res.status,body,ms:Math.round(performance.now()-start)};}
async function batch(name,n,fn){const rows=await Promise.all(Array.from({length:n},(_,i)=>timed(()=>fn(i))));const latency=rows.map(r=>r.ms),statuses={};for(const r of rows)statuses[r.status]=(statuses[r.status]??0)+1;evidence.stages.push({name,requests:n,statuses,p50ms:percentile(latency,.5),p95ms:percentile(latency,.95),maxMs:Math.max(...latency)});console.log("M11",JSON.stringify(evidence.stages.at(-1)));return rows;}
async function step(name,fn){try{await fn();steps.push({name,status:"PASS"});}catch(e){steps.push({name,status:"FAIL",error:String(e)});throw e;}}
const req=(path,options={})=>fetch(base+path,{...options,signal:AbortSignal.timeout(60000),redirect:"error"});
const session=u=>{const payload=Buffer.from(JSON.stringify({uid:u.id,role:"CUSTOMER",epoch:u.sessionEpoch,exp:Date.now()+3600000})).toString("base64url");return "__Host-dhara_session="+payload+"."+createHmac("sha256",process.env.SESSION_SECRET).update(payload).digest("base64url");};
const payload=(id)=>({customerName:"Resilience fixture",phone:"9999999999",address:"Disposable QA address only",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:id,packId:"p1",qty:1,expectedUnitPrice:100.17}]});
const post=(u,id,key)=>req("/api/orders",{method:"POST",headers:{"content-type":"application/json",origin:base,cookie:session(u),"idempotency-key":key},body:JSON.stringify(payload(id))});
async function ready(){for(let i=0;i<100;i++){try{if((await req("/api/health")).ok)return;}catch{}if(child.exitCode!==null)throw Error("Application exited");await delay(400);}throw Error("Application readiness timeout");}
await mkdir(dir,{recursive:true});
try{
 await ready();
 await db.setting.create({data:{key:"store",value:JSON.stringify({codEnabled:true,deliveryPinPrefixes:"500",minShelfLifeDays:14})}});
 const users=await Promise.all(Array.from({length:100},(_,i)=>db.user.create({data:{name:"Resilience QA "+i,email:"resilience-"+i+"@example.invalid",role:"CUSTOMER",isVerified:true,passwordHash:"fixture-not-login"}})));
 async function fixture(label,stock){const product=await db.product.create({data:{name:"Resilience "+label,slug:"resilience-"+label,category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100.17}])}});const lot=await db.productBatch.create({data:{productId:product.id,packId:"p1",packLabel:"1 L",sku:"QA-"+label,batchCode:"QA-RESILIENCE-"+label,qty:stock,bestBefore:new Date(Date.now()+90*86400000),mfgDate:new Date(Date.now()-86400000)}});return {product,lot};}
 await step("HTTP load 10/25/50/100",async()=>{for(const n of [10,25,50,100]){const rows=await batch("health-"+n,n,()=>req("/api/health"));assert.ok(rows.every(r=>r.status===200&&JSON.parse(r.body).status==="ok"));}});
 await step("Checkout contention and conservation",async()=>{
 for(const n of [10,25,50,100]){
  const stock=Math.floor(n/2),{product,lot}=await fixture("checkout-"+n,stock),keys=users.slice(0,n).map(()=>randomUUID());
  const rows=await batch("checkout-"+n,n,i=>post(users[i],product.id,keys[i]));
  assert.ok(rows.every(r=>[201,409].includes(r.status)),"Unexpected checkout status: "+JSON.stringify(rows.filter(r=>![201,409].includes(r.status)).map(r=>r.status)));
  const orders=await db.order.findMany({where:{checkoutKey:{in:keys}},include:{items:true,payments:true}});
  const accepted=rows.filter(r=>r.status===201).length;
  assert.equal(accepted,stock);assert.equal(orders.length,stock);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,0);
  assert.equal(new Set(orders.map(o=>o.invoiceNo)).size,stock);
  for(const o of orders){assert.equal(o.items.reduce((sum,i)=>sum+i.qty,0),1);assert.equal(o.payments.length,1);assert.equal(o.payments[0].amount,o.total);assert.equal(await db.auditLog.count({where:{action:"order.create",entityId:o.id}}),1);}
  assert.equal(await db.emailOutbox.count({where:{id:{in:orders.map(o=>"order:"+o.id)}}}),stock);
 }
 });
 await step("25 parallel identical checkout retries",async()=>{const {product,lot}=await fixture("replay",5),key=randomUUID();const rows=await batch("checkout-replay",25,()=>post(users[0],product.id,key));assert.equal(rows.filter(r=>r.status===201).length,1);assert.equal(rows.filter(r=>r.status===200).length,24);const orders=await db.order.findMany({where:{userId:users[0].id,checkoutKey:key}});assert.equal(orders.length,1);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,4);assert.equal(await db.auditLog.count({where:{entityId:orders[0].id,action:"order.create"}}),1);});
 await step("Forced transaction interruption and rollback",async()=>{const {lot}=await fixture("rollback",5),killer=new PrismaClient();let terminated=false;try{
 await assert.rejects(db.$transaction(async tx=>{const [{pid}]=await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;await tx.productBatch.update({where:{id:lot.id},data:{qty:{decrement:3}}});const [r]=await killer.$queryRaw`SELECT pg_terminate_backend(${pid}::int) AS terminated`;terminated=r.terminated;await tx.$queryRaw`SELECT 1`;},{timeout:15000,maxWait:10000}));
 assert.equal(terminated,true);assert.equal((await killer.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,5);
 }finally{await killer.$disconnect();}assert.equal((await req("/api/health")).status,200);});
 await step("Cross-origin checkout and unauthenticated admin rejection",async()=>{const res=await req("/api/orders",{method:"POST",headers:{"content-type":"application/json",origin:"https://untrusted.example",cookie:session(users[0]),"idempotency-key":randomUUID()},body:JSON.stringify(payload("missing"))});assert.equal(res.status,403);assert.equal((await req("/api/admin/integration-status")).status,401);});
 console.log("M11 resilience stages passed");
}finally{
 evidence.steps=steps;evidence.finishedAt=new Date().toISOString();await writeFile(dir+"/evidence.json",JSON.stringify(evidence,null,2));child.kill("SIGTERM");await db.$disconnect();
}
