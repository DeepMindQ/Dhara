// Deliberately restricted to the two disposable loopback CI databases.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createHmac,randomUUID} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {PrismaClient} from "@prisma/client";
const phase=process.argv[2],expected=phase==="source"?"dhara_recovery":phase==="restored"?"dhara_recovered":"";
if(!expected||!new RegExp("^postgresql://[^@]+@127\\.0\\.0\\.1:5432/"+expected+"$").test(process.env.DATABASE_URL??"")||process.env.DIRECT_DATABASE_URL!==process.env.DATABASE_URL||process.env.RAZORPAY_KEY_SECRET||process.env.RESEND_API_KEY)throw Error("Disposable local recovery databases only");
const dir="qa/recovery",base="http://127.0.0.1:3133",db=new PrismaClient();
await mkdir(dir,{recursive:true});
let child;const results=[];
function cookie(user,overrides={}){const b=Buffer.from(JSON.stringify({uid:user.id,role:user.role,epoch:user.sessionEpoch??0,mfa:user.role!=="CUSTOMER",exp:Date.now()+600000,...overrides})).toString("base64url");return "__Host-dhara_session="+b+"."+createHmac("sha256",process.env.SESSION_SECRET).update(b).digest("base64url");}
async function req(path,{auth,method="GET",body,key,headers={}}={}){const start=performance.now();const r=await fetch(base+path,{method,headers:{...(auth?{cookie:auth}:{}),...(body?{"content-type":"application/json"}:{}),...(key?{"idempotency-key":key}:{}),...headers},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(30000)});const text=await r.text();return {status:r.status,headers:r.headers,text,ms:Math.round(performance.now()-start),json:()=>JSON.parse(text)};}
function metrics(label,rows){const sorted=rows.map(r=>r.ms).sort((a,b)=>a-b),p=n=>sorted[Math.max(0,Math.ceil(sorted.length*n)-1)];const m={label,requests:rows.length,p50Ms:p(.5),p95Ms:p(.95),maxMs:p(1),statuses:Object.fromEntries([...new Set(rows.map(r=>r.status))].map(s=>[s,rows.filter(r=>r.status===s).length]))};results.push(m);console.log(JSON.stringify(m));assert.ok(rows.every(r=>r.status<500),label+" server errors");assert.ok(m.maxMs<30000,label+" timeout budget");}
async function start(){child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3133"],{stdio:"inherit",env:{...process.env,NODE_ENV:"production",SITE_URL:base}});for(let i=0;i<100;i++){try{if((await req("/api/health")).status===200)return;}catch{}if(child.exitCode!==null)throw Error("Node process exited");await delay(300);}throw Error("Server unavailable");}
async function fingerprint(){
 const tables=await db.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`;
 const result={};
 for(const {tablename} of tables){const q='"'+tablename.replaceAll('"','""')+'"';const [row]=await db.$queryRawUnsafe('SELECT count(*)::text AS n,md5(COALESCE(string_agg(md5(to_jsonb(t)::text),\'\' ORDER BY md5(to_jsonb(t)::text)),\'\')) AS hash FROM public.'+q+' t');result[tablename]=row;}
 return result;
}
async function fixtureProduct(slug,qty){const p=await db.product.create({data:{name:"Recovery fixture "+slug,slug,category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100.17}])}});const b=await db.productBatch.create({data:{productId:p.id,packId:"p1",packLabel:"1 L",sku:slug,batchCode:slug,qty,bestBefore:new Date(Date.now()+90*86400000),mfgDate:new Date(Date.now()-86400000)}});return {p,b};}
const payload=(p,couponCode)=>({customerName:"Recovery QA",phone:"9999999999",address:"QA fixture address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:p.id,packId:"p1",qty:1}],...(couponCode?{couponCode}:{})});
const checkout=(auth,p,key=randomUUID(),couponCode)=>req("/api/orders",{auth,method:"POST",key,body:payload(p,couponCode)});
try{
 if(phase==="source"){
 const buyer=await db.user.create({data:{name:"Recovery QA",email:"recovery@example.invalid",passwordHash:"fixture-only",isVerified:true,role:"CUSTOMER"}});
 const other=await db.user.create({data:{name:"Recovery other",email:"other@example.invalid",passwordHash:"fixture-only",isVerified:true,role:"CUSTOMER"}});
 const owner=await db.user.create({data:{name:"Recovery owner",email:"owner@example.invalid",passwordHash:"fixture-only",role:"SUPER_ADMIN",isVerified:true,totpEnabled:true,totpSecret:"fixture-only"}});
 await db.setting.create({data:{key:"store",value:JSON.stringify({deliveryPinPrefixes:"500",codEnabled:true})}});
 const {p,b}=await fixtureProduct("qa-stock",10),limited=await fixtureProduct("qa-coupon-stock",20);
 await db.coupon.create({data:{code:"QALIMIT",kind:"flat",value:10,maxUses:3}});
 const auth=cookie(buyer),otherAuth=cookie(other),admin=cookie(owner);
 await start();
 const stock=await Promise.all(Array.from({length:30},()=>checkout(auth,p)));
 metrics("30 simultaneous distinct orders against 10 units",stock);
 assert.equal(stock.filter(r=>r.status===201).length,10);assert.equal(stock.filter(r=>r.status===409).length,20);
 assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:b.id}})).qty,0);
 const winners=stock.filter(r=>r.status===201).map(r=>r.json());
 assert.equal(new Set(winners.map(r=>r.orderId)).size,10);
 const coupons=await Promise.all(Array.from({length:15},()=>checkout(auth,limited.p,randomUUID(),"QALIMIT")));
 metrics("15 simultaneous orders against 3 coupon uses",coupons);
 assert.equal(coupons.filter(r=>r.status===201).length,3);
 assert.ok(coupons.filter(r=>r.status!==201).every(r=>[400,409].includes(r.status)));
 assert.equal((await db.coupon.findUniqueOrThrow({where:{code:"QALIMIT"}})).usedCount,3);
 assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:limited.b.id}})).qty,17);
 const orderId=winners[0].orderId;
 const cancels=await Promise.all(Array.from({length:8},()=>req("/api/orders/"+orderId,{auth,method:"PATCH",body:{action:"cancel",reason:"QA concurrency"}})));
 metrics("8 competing cancellations",cancels);assert.equal(cancels.filter(r=>r.status===200).length,1);
 assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:b.id}})).qty,1);
 const reads=await Promise.all(Array.from({length:60},(_,i)=>req(["/","/api/health","/api/orders","/api/admin/stats","/sitemap.xml"][i%5],{auth:i%5===3?admin:auth})));
 metrics("60 mixed concurrent storefront and authenticated reads",reads);assert.ok(reads.every(r=>r.status===200));
 const own=await req("/api/orders/"+winners[1].orderId,{auth});assert.equal(own.status,200);assert.match(own.headers.get("cache-control"),/no-store/);
 assert.equal((await req("/api/orders/"+winners[1].orderId,{auth:otherAuth})).status,404);
 assert.equal((await req("/api/admin/users",{auth})).status,401);
 assert.equal((await req("/api/auth/me",{auth:auth+"tampered"})).status,401);
 assert.equal((await req("/api/auth/me",{auth:cookie(buyer,{role:"SUPER_ADMIN",mfa:true})})).status,401);
 assert.equal((await req("/api/auth/me",{auth:cookie(buyer,{exp:Date.now()-1000})})).status,401);
 assert.equal((await req("/api/account/preferences",{auth,method:"PATCH",body:{marketingOptIn:true},headers:{origin:"https://foreign.example.invalid"}})).status,403);
 assert.equal((await req("/api/auth/logout",{auth,method:"POST"})).status,200);assert.equal((await req("/api/auth/me",{auth})).status,401);
 const fresh=await db.user.findUniqueOrThrow({where:{id:buyer.id}});
 const records=await db.order.findMany({where:{userId:buyer.id},include:{payments:true,items:true}});
 assert.equal(records.length,13);assert.equal(new Set(records.map(o=>o.invoiceNo)).size,13);
 assert.ok(records.every(o=>o.payments.length===1&&o.items.length===1&&JSON.parse(o.financialSnapshot).totalPaise===Math.round(o.total*100)));
 const data={fingerprint:await fingerprint(),buyerId:fresh.id,productId:p.id,batchId:b.id,invoiceNos:records.map(o=>o.invoiceNo),oldOrderId:winners[1].orderId};
 await writeFile(dir+"/source.json",JSON.stringify(data,null,2));
 console.log("SOURCE integrity and security checks passed; table count",Object.keys(data.fingerprint).length);
 }else{
 const source=JSON.parse(await readFile(dir+"/source.json","utf8"));const restored=await fingerprint();assert.deepEqual(restored,source.fingerprint,"Restored data mismatch");
 const buyer=await db.user.findUniqueOrThrow({where:{id:source.buyerId}}),p=await db.product.findUniqueOrThrow({where:{id:source.productId}});
 await start();
 assert.equal((await req("/api/orders/"+source.oldOrderId,{auth:cookie(buyer)})).status,200);
 const r=await checkout(cookie(buyer),p);assert.equal(r.status,201,r.text);
 const order=await db.order.findUniqueOrThrow({where:{id:r.json().orderId},include:{payments:true}});
 assert.ok(!source.invoiceNos.includes(order.invoiceNo));assert.equal(order.payments.length,1);
 assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:source.batchId}})).qty,0);
 const movement=await db.stockMovement.findFirst({where:{batchId:source.batchId,kind:"allocated",quantityAfter:0},orderBy:{createdAt:"desc"}});assert.ok(movement);
 console.log("RESTORE verified: all "+Object.keys(restored).length+" tables matched; new order, invoice and stock movement succeeded");
 await writeFile(dir+"/restored.json",JSON.stringify({matchedTables:Object.keys(restored).length,checkoutStatus:r.status,uniqueInvoice:true,stockMovement:true},null,2));
 }
}finally{await writeFile(dir+"/"+phase+"-metrics.json",JSON.stringify(results,null,2));child?.kill("SIGTERM");await db.$disconnect();}
