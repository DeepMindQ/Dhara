// Smoke-test a built Node application without any real provider credentials.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createHmac, randomUUID } from "node:crypto";
import sharp from "sharp";
if (!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL ?? "") ||
    process.env.RAZORPAY_KEY_SECRET || process.env.RESEND_API_KEY) {
  throw new Error("Smoke requires a disposable database and no provider credentials.");
}
const port = 3131;
const base = "http://127.0.0.1:" + port;
const db = new PrismaClient();
const ids = [];
const productIds = [];
let previousSettings;
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "-p", String(port)], {
  stdio: "inherit", env: { ...process.env, NODE_ENV: "production", SITE_URL: base }
});
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error("Server exited before becoming ready");
    try {
      const res = await fetch(base, { signal: AbortSignal.timeout(3000) });
      if (res.ok) { ready = true; break; }
    } catch {}
    await delay(500);
  }
  assert.ok(ready, "Production build did not serve storefront");
  for (const path of ["/account", "/admin"]) {
    const response = await fetch(base + path, { signal: AbortSignal.timeout(10000) });
    assert.ok(response.ok, path + " returned " + response.status);
  }
  const anonymous = await fetch(base + "/api/auth/me", { signal: AbortSignal.timeout(10000) });
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).user, null);
  const makeUser = async (role, isVerified, mfa=false) => {
    const user = await db.user.create({data:{name:"CI only",email:randomUUID()+"@example.invalid",passwordHash:"not-a-login-password",role,isVerified,...(mfa?{totpEnabled:true,totpSecret:"fixture-only"}:{})}});
    ids.push(user.id);
    const body = Buffer.from(JSON.stringify({uid:user.id,role,epoch:0,mfa,exp:Date.now()+180000})).toString("base64url");
    const sig = createHmac("sha256",process.env.SESSION_SECRET).update(body).digest("base64url");
    return {user,cookie:"__Host-dhara_session="+body+"."+sig};
  };
  const a=await makeUser("CUSTOMER",true), b=await makeUser("CUSTOMER",true), pending=await makeUser("CUSTOMER",false), staff=await makeUser("SUPER_ADMIN",true);
  const request=(path, actor, method="GET", body, origin)=>fetch(base+path,{method,headers:{...(actor?{cookie:actor.cookie}:{}),...(body?{"content-type":"application/json"}:{}),...(origin?{origin}: {})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await request("/api/auth/me",pending)).status,401);
  assert.equal((await request("/api/admin/orders",staff)).status,401);
  const enrollment=await request("/api/auth/me",staff);
  assert.equal(enrollment.status,200);
  assert.equal((await enrollment.json()).requiresMfaEnrollment,true);
  assert.equal((await request("/api/account/twofactor?action=setup",staff,"POST",{})).status,200);
  assert.equal((await request("/api/account/twofactor?action=disable",staff,"POST",{code:"000000"})).status,403);
  const img=await sharp({create:{width:2,height:2,channels:3,background:"white"}}).png().toBuffer();
  const photo="data:image/png;base64,"+img.toString("base64");
  const rejected=await request("/api/uploads",a,"POST",{purpose:"returns",photo},"https://foreign.example.invalid");
  assert.equal(rejected.status,403);
  const uploaded=await request("/api/uploads",a,"POST",{purpose:"returns",photo});
  assert.equal(uploaded.status,201);
  const {url}=await uploaded.json();
  const own=await request(url,a); assert.equal(own.status,200); assert.equal(own.headers.get("cache-control"),"private, no-store");
  assert.equal((await request(url,b)).status,404);
  assert.equal((await request(url,null)).status,401);
  previousSettings = await db.setting.findUnique({where:{key:"store"}});
  const config={...(previousSettings ? JSON.parse(previousSettings.value) : {}),deliveryPinPrefixes:"500",codEnabled:true};
  await db.setting.upsert({where:{key:"store"},create:{key:"store",value:JSON.stringify(config)},update:{value:JSON.stringify(config)}});
  const product=await db.product.create({data:{name:"CI stock only",slug:randomUUID(),category:"oils",image:"",packs:JSON.stringify([{id:"p1",label:"1L",price:100}])}});
  productIds.push(product.id);
  const batch=await db.productBatch.create({data:{productId:product.id,packId:"p1",packLabel:"1L",sku:randomUUID(),batchCode:randomUUID(),qty:10,bestBefore:new Date(Date.now()+90*86400000)}});
  const payload={customerName:"CI test",phone:"9999999999",address:"Test address only",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:product.slug,packId:"p1",qty:1}]};
  const key=randomUUID();
  const place=(body=payload)=>fetch(base+"/api/orders",{method:"POST",headers:{cookie:a.cookie,"content-type":"application/json","idempotency-key":key},body:JSON.stringify(body)});
  assert.equal((await place({...payload,pincode:"110001"})).status,400);
  const orders=await Promise.all(Array.from({length:5},()=>place()));
  assert.equal(orders.filter(x=>x.status===201).length,1);
  assert.equal(orders.filter(x=>x.status===200).length,4);
  const rows=await Promise.all(orders.map(x=>x.json()));
  assert.equal(new Set(rows.map(x=>x.orderId)).size,1);
  assert.equal((await db.productBatch.findUnique({where:{id:batch.id}})).qty,9);
  assert.equal((await place({...payload,city:"Other city"})).status,409);
  const cancellations=await Promise.all(Array.from({length:5},()=>request("/api/orders/"+rows[0].orderId,a,"PATCH",{action:"cancel",reason:"CI concurrency check"})));
  assert.equal(cancellations.filter(x=>x.status===200).length,1);
  assert.equal((await db.productBatch.findUnique({where:{id:batch.id}})).qty,10);
  console.log("M4 smoke passed: concurrent checkout replay, changed payload rejection, single stock release");
  const finance=await makeUser("FINANCE",true,true);
  const paid=await db.order.create({data:{userId:a.user.id,orderNo:"CI-"+randomUUID(),customerName:"CI only",phone:"9999999999",address:"CI only",city:"Test",pincode:"500001",paymentMethod:"cod",subtotal:100,shipping:0,total:100,status:"delivered",payments:{create:{method:"cod",amount:100,status:"success"}}},include:{payments:true}});
  const payment=paid.payments[0];
  const refundRows=await Promise.all(Array.from({length:2},()=>db.refund.create({data:{refundNo:"CI-"+randomUUID(),orderId:paid.id,paymentId:payment.id,amount:60,status:"approved",method:"bank"}})));
  const processRefund=(id)=>request("/api/admin/refunds?id="+id,finance,"PATCH",{status:"processing"});
  const claims=await Promise.all(refundRows.map(r=>processRefund(r.id)));
  assert.equal(claims.filter(r=>r.status===200).length,1);
  assert.equal(claims.filter(r=>r.status===409).length,1);
  const winner=refundRows[claims.findIndex(r=>r.status===200)];
  assert.equal((await processRefund(winner.id)).status,409);
  assert.equal((await request("/api/admin/refunds?id="+winner.id,finance,"PATCH",{status:"completed"})).status,400);
  assert.equal((await request("/api/admin/refunds?id="+winner.id,finance,"PATCH",{status:"completed",reference:"CI-UTR"})).status,200);
  assert.equal((await db.payment.findUnique({where:{id:payment.id}})).status,"partially_refunded");
  assert.equal((await request("/api/webhooks/razorpay",null,"POST",{})).status,503);
  assert.equal((await request("/api/payments/razorpay?action=order",a,"POST",{orderId:paid.id})).status,409);
  console.log("M5 smoke passed: competing refunds, duplicate claim, manual payout evidence, payment ledger and disabled webhook");
  const ops=await makeUser("OPERATIONS",true,true);
  const delivered=await db.order.create({data:{userId:a.user.id,orderNo:"CI-"+randomUUID(),customerName:"CI only",email:a.user.email,phone:"9999999999",address:"CI only",city:"CI",pincode:"500001",paymentMethod:"cod",subtotal:400,shipping:0,total:400,status:"delivered",deliveredAt:new Date(),invoiceNo:"CI-INV-"+randomUUID(),items:{create:[{name:"Test oil",packLabel:"1L",unitPrice:100,qty:2,lineTotal:200},{name:"Test oil",packLabel:"1L",unitPrice:100,qty:2,lineTotal:200}]},payments:{create:{method:"cod",amount:400,status:"pending"}}},include:{payments:true}});
  const collection=await request("/api/admin/payments?id="+delivered.payments[0].id,finance,"PATCH",{action:"collect",reference:"CI-RECEIPT"});
  assert.equal(collection.status,200);
  assert.equal((await request("/api/admin/payments?id="+delivered.payments[0].id,finance,"PATCH",{action:"collect",reference:"CI-RECEIPT"})).status,409);
  const returnBody={orderId:delivered.id,type:"return",reason:"damaged",items:[{name:"Test oil",packLabel:"1L",qty:3}],photos:[]};
  const badReturn=await request("/api/returns",a,"POST",{...returnBody,items:[{name:"Test oil",packLabel:"1L",qty:5}]});
  assert.equal(badReturn.status,400);
  const submissions=await Promise.all(Array.from({length:4},()=>request("/api/returns",a,"POST",returnBody)));
  assert.equal(submissions.filter(r=>r.status===201).length,1);
  const first=(await submissions.find(r=>r.status===201).json()).request;
  assert.equal((await request("/api/admin/returns?id="+first.id,ops,"PATCH",{status:"rejected"})).status,200);
  assert.equal((await db.orderItem.aggregate({where:{orderId:delivered.id},_sum:{qtyReturned:true}}))._sum.qtyReturned,0);
  const second=await request("/api/returns",a,"POST",returnBody);
  assert.equal(second.status,201);
  const secondId=(await second.json()).request.id;
  for(const status of ["approved","picked_up","completed"])assert.equal((await request("/api/admin/returns?id="+secondId,ops,"PATCH",{status})).status,200);
  assert.equal((await db.order.findUnique({where:{id:delivered.id}})).status,"delivered");
  assert.equal(await db.refund.count({where:{returnId:secondId}}),1);
  assert.equal((await request("/api/orders/"+delivered.id+"/invoice",null)).status,401);
  assert.equal((await request("/api/orders/"+delivered.id+"/invoice",b)).status,403);
  assert.equal((await request("/api/orders/"+delivered.id+"/invoice",a)).status,200);
  console.log("M6 smoke passed: manual collection, return quantity, concurrent submissions, rejection rollback, partial return and invoice access");
  const superUser=await makeUser("SUPER_ADMIN",true,true);
  const replaceOrder=await db.order.create({data:{userId:a.user.id,orderNo:"CI-"+randomUUID(),customerName:"CI only",email:a.user.email,phone:"9999999999",address:"CI only",city:"CI",pincode:"500001",paymentMethod:"cod",subtotal:100.17,shipping:0,total:100.17,status:"delivered",deliveredAt:new Date(),invoiceNo:"CI-"+randomUUID(),items:{create:{name:"CI oil",packLabel:"1L",unitPrice:100.17,qty:1,lineTotal:100.17,productId:product.id,batchId:batch.id}},payments:{create:{method:"cod",amount:100.17,status:"success"}}},include:{payments:true}});
  const replacement=await request("/api/returns",a,"POST",{orderId:replaceOrder.id,type:"replacement",reason:"damaged",items:[{name:"CI oil",packLabel:"1L",qty:1}],photos:[]});
  assert.equal(replacement.status,201);
  const rid=(await replacement.json()).request.id;
  for(const status of ["approved","picked_up"])assert.equal((await request("/api/admin/returns?id="+rid,ops,"PATCH",{status})).status,200);
  assert.equal((await request("/api/admin/returns?id="+rid,ops,"PATCH",{status:"completed"})).status,409);
  const beforeReplacement=(await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty;
  const shipment={status:"replacement_shipped",courier:"CI courier",trackingNumber:"CI-AWB"};
  const dispatch=await Promise.all(Array.from({length:3},()=>request("/api/admin/returns?id="+rid,ops,"PATCH",shipment)));
  assert.equal(dispatch.filter(x=>x.status===200).length,1);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,beforeReplacement-1);
  assert.equal((await request("/api/admin/returns?id="+rid,ops,"PATCH",{status:"completed"})).status,200);
  assert.ok((await db.returnRequest.findUniqueOrThrow({where:{id:rid}})).replacementDeliveredAt);
  const tBody={subject:"CI support test",category:"order",orderNo:replaceOrder.orderNo,message:"CI testing ownership and closed ticket"};
  assert.equal((await request("/api/support/tickets",b,"POST",tBody)).status,404);
  const ticketResponse=await request("/api/support/tickets",a,"POST",tBody);assert.equal(ticketResponse.status,201);
  const ticket=(await ticketResponse.json()).ticket;
  assert.equal((await request("/api/support/tickets?ticket="+ticket.ticketNo,b)).status,404);
  assert.equal((await request("/api/support/tickets",a,"PATCH",{ticketNo:ticket.ticketNo,action:"close"})).status,200);
  assert.equal((await request("/api/admin/tickets",ops,"PATCH",{ticketNo:ticket.ticketNo,action:"reply",message:"CI reply"})).status,409);
  const failedId="CI:"+randomUUID();
  await db.emailOutbox.create({data:{id:failedId,recipient:a.user.email,templateKey:"order_confirmed",subject:"CI",html:"CI",status:"failed",attempts:6,firstAttemptAt:new Date(Date.now()-25*3600000)}});
  assert.equal((await request("/api/admin/email-outbox",ops)).status,403);
  assert.equal((await request("/api/admin/email-outbox",superUser,"PATCH",{id:failedId,action:"retry",note:"CI provider review"})).status,409);
  assert.equal((await request("/api/admin/email-outbox",superUser,"PATCH",{id:failedId,action:"acknowledge",note:"CI provider review"})).status,200);
  const pId=replaceOrder.payments[0].id;
  const adj={action:"adjustment",kind:"debit",amount:"0.17",reference:"CI-LINE",evidence:"CI statement line"};
  assert.equal((await request("/api/admin/payments?id="+pId,finance,"PATCH",adj)).status,201);
  assert.equal((await request("/api/admin/payments?id="+pId,finance,"PATCH",adj)).status,409);
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  assert.equal((await request("/api/admin/payments?id="+pId,finance,"PATCH",{action:"reconcile",charges:"0",chargesGst:"0",netSettlement:"100.00",settlementDate:today,settlementRef:"CI-BANK"})).status,200);
  console.log("M5/M6 additional smoke passed: fractional settlement, replacement allocation, support isolation and expired email retry protection");
  assert.equal((await request("/api/auth/logout",a,"POST")).status,200);
  assert.equal((await request("/api/auth/me",a)).status,401);
  console.log("Smoke passed: storefront, account, admin shell, unverified rejection, MFA enrollment gating, private image isolation, cross-origin rejection and session revocation");
} finally {
  child.kill("SIGTERM");
  if(previousSettings) await db.setting.update({where:{key:"store"},data:{value:previousSettings.value}});
  else if(previousSettings===null) await db.setting.deleteMany({where:{key:"store"}});
  await db.emailOutbox.deleteMany({where:{recipient:{in:(await db.user.findMany({where:{id:{in:ids}},select:{email:true}})).map(u=>u.email)}}});
  await db.order.deleteMany({where:{userId:{in:ids}}});
  await db.product.deleteMany({where:{id:{in:productIds}}});
  await db.supportTicket.deleteMany({where:{userId:{in:ids}}});
  await db.user.deleteMany({where:{id:{in:ids}}});
  await db.$disconnect();
}
