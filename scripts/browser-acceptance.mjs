// Browser acceptance of the real production build, isolated disposable PostgreSQL only.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync,readFileSync} from "node:fs";
import {mkdir,writeFile} from "node:fs/promises";
import {createHash,createHmac,createCipheriv,randomBytes,randomUUID,scryptSync} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {PrismaClient} from "@prisma/client";
if(!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara_browser(?:\?[^\/]*)?$/.test(process.env.DATABASE_URL??"")||process.env.RAZORPAY_KEY_SECRET||process.env.RESEND_API_KEY)throw Error("Disposable browser DB and no real credentials required");
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??"playwright");
const dir="qa/browser",base="http://localhost:3132",db=new PrismaClient(),results=[],errors=[],accessibility=[],labPerformance=[],permissionEvidence=[],workspaceEvidence={admin:new Set(),customer:new Set()};
const acceptanceRegister=JSON.parse(readFileSync(new URL("../docs/F01-F18-APPLICATION-ACCEPTANCE.json",import.meta.url),"utf8"));
await mkdir(dir,{recursive:true});
const setupKey=randomBytes(32).toString("hex"),cronKey=randomBytes(32).toString("hex");
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","-p","3132"],{stdio:"inherit",env:{...process.env,NODE_ENV:"production",SITE_URL:base,OWNER_SETUP_KEY_SHA256:createHash("sha256").update(setupKey).digest("hex"),BUNDLE_SALES_ENABLED:"true",FIRST_PARTY_ANALYTICS_ENABLED:"true",CRON_SECRET:cronKey}});
let browser;
const password="Browser-CI-Strong-2026!";
const key=Buffer.from("01234567890123456789");
function otp(){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const h=createHmac("sha1",key).update(b).digest(),i=h[h.length-1]&15;return String((h.readUInt32BE(i)&0x7fffffff)%1000000).padStart(6,"0");}
function encrypted(){const b32="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let bits=0,v=0,s="";for(const b of key){v=(v<<8)|b;bits+=8;while(bits>=5){s+=b32[(v>>>(bits-5))&31];bits-=5;}}if(bits)s+=b32[(v<<(5-bits))&31];const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",createHash("sha256").update("totp:"+process.env.SESSION_SECRET).digest(),iv);const enc=Buffer.concat([cipher.update(s),cipher.final()]);return [iv,cipher.getAuthTag(),enc].map(b=>b.toString("base64")).join(":");}
function hash(){const salt=randomBytes(16).toString("hex");return salt+":"+scryptSync(password,salt,64).toString("hex");}
async function actor(role,suffix=""){return db.user.create({data:{name:"Browser QA "+role,email:role.toLowerCase()+suffix+"@example.invalid",phone:"9999999999",role,isVerified:true,passwordHash:hash(),...(role!=="CUSTOMER"?{totpEnabled:true,totpSecret:encrypted()}:{})}});}
async function ready(){for(let i=0;i<80;i++){try{if((await fetch(base+"/api/health")).ok)return;}catch{}if(child.exitCode!==null)throw Error("Node server exited");await delay(500);}throw Error("Node server not ready");}
async function context(mobile=false){const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});await ctx.route("**/*",route=>{const u=new URL(route.request().url());return u.origin===base?route.continue():route.abort();});const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on("pageerror",e=>errors.push({url:page.url(),error:e.message}));page.on("response",r=>{if(r.url().startsWith(base+"/api/")&&r.status()>=500)errors.push({url:r.url(),status:r.status()});const u=new URL(r.url());if(u.origin===base&&u.pathname.startsWith("/_next/static/")&&/\.(js|css)$/.test(u.pathname)){const mime=r.headers()["content-type"]??"";if(!r.ok()&&r.status()!==304||r.status()!==304&&!(u.pathname.endsWith(".css")?mime.includes("text/css"):/javascript|ecmascript/.test(mime)))errors.push({url:u.pathname,status:r.status(),mime});}});return {ctx,page};}
const nav=page=>page.getByRole("complementary",{name:"Business navigation"});
async function topForEvidence(page){await page.waitForFunction(()=>{if(window.scrollY!==0){window.scrollTo({top:0,left:0,behavior:"instant"});return false;}return true;});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
const labRoutes=new Set(["owner-overview","customer-mobile-overview","storefront-restored-shopping-process","rd06-product-gallery"]);
async function shot(page,name){await topForEvidence(page);await page.screenshot({path:dir+"/"+name+".png",fullPage:true,animations:"disabled"});if(labRoutes.has(name)){const sample=await page.evaluate(()=>{const nav=performance.getEntriesByType("navigation")[0],resources=performance.getEntriesByType("resource").filter(r=>new URL(r.name).origin===location.origin),scripts=resources.filter(r=>r.initiatorType==="script"||new URL(r.name).pathname.endsWith(".js"));return {viewport:innerWidth,ttfbMs:Math.round(nav.responseStart),domContentLoadedMs:Math.round(nav.domContentLoadedEventEnd),loadMs:Math.round(nav.loadEventEnd),resourceCount:resources.length,scriptCount:scripts.length,scriptTransferBytes:scripts.reduce((n,r)=>n+r.transferSize,0),scriptEncodedBytes:scripts.reduce((n,r)=>n+r.encodedBodySize,0)};});labPerformance.push({name,...sample});}}
async function fit(page){
 // Allow ResizeObserver/chart sizing to settle, then require document fit.
 try{await page.waitForFunction(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+4,{},{timeout:2500});}catch{}
 const size=await page.evaluate(()=>{const width=document.documentElement.clientWidth;return {scroll:document.documentElement.scrollWidth,width,offenders:[...document.querySelectorAll("body *")].filter(el=>{const r=el.getBoundingClientRect();return r.right>width+4&&r.width>0&&!el.closest('[class*="overflow-x-auto"],[class*="overflow-auto"],.recharts-responsive-container');}).slice(0,8).map(el=>({tag:el.tagName,class:String(el.getAttribute("class")||"").slice(0,180),right:Math.round(el.getBoundingClientRect().right)}))};});
 assert.ok(size.scroll<=size.width+4,"Page horizontal overflow "+JSON.stringify(size));
}
async function step(name,fn,page){const start=Date.now();try{await fn();results.push({name,status:"PASS",ms:Date.now()-start});console.log("PASS",name);}catch(e){results.push({name,status:"FAIL",error:String(e),ms:Date.now()-start});console.error("FAIL",name,e instanceof Error?e.stack??String(e):String(e));if(page)await shot(page,"failed-"+name.replace(/[^a-z0-9]+/gi,"-").slice(0,70)).catch(()=>{});}}
async function loginStaff(page,user){await page.goto(base+"/admin");await page.getByRole("heading",{name:"Admin sign-in"}).waitFor();await page.getByLabel("Email",{exact:true}).fill(user.email);await page.getByLabel("Password",{exact:true}).fill(password);await page.getByRole("button",{name:"Open the ledger"}).click();await page.getByLabel("Authenticator code").fill(otp());await page.getByRole("button",{name:"Open the ledger"}).click();await page.getByRole("heading",{name:"Executive overview",exact:true}).waitFor();await page.getByText("Reporting period",{exact:true}).waitFor();}
async function go(page,label){await nav(page).getByLabel("Find workspace",{exact:true}).fill(label);const item=nav(page).getByRole("button",{name:label,exact:true});const resp=page.waitForResponse(r=>r.url().includes("/api/admin/")&&r.request().method()==="GET"&&r.ok(),{timeout:12000});await item.click();await page.getByRole("heading",{name:label==="Overview"?"Executive overview":label,exact:true}).first().waitFor();await resp;await page.waitForTimeout(180);workspaceEvidence.admin.add(label);}
async function customerLogin(page,user){await page.goto(base);await page.getByRole("button",{name:"Log in or create account"}).click();const d=page.getByRole("dialog");await d.getByPlaceholder("Email address",{exact:true}).fill(user.email);await d.getByPlaceholder("Password",{exact:true}).fill(password);await d.getByRole("button",{name:"Log in",exact:true}).click();await page.getByRole("button",{name:"Open account for "+user.name}).waitFor();}

// Expectations are intentionally explicit rather than derived from the guard under test.
// GET only, plus malformed POST/PATCH on roles that must be rejected before validation.
const permissionRoutes=[
 ["stats",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"]],
 ["orders",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"]],
 ["products",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"],"POST",["SUPER_ADMIN","OPERATIONS"]],
 ["inventory-intelligence",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"],"POST",["SUPER_ADMIN","OPERATIONS"]],
 ["catalogue-prices?view=history",["SUPER_ADMIN","OPERATIONS"],"POST",["SUPER_ADMIN","OPERATIONS"]],
 ["procurement",[],"POST",[]],
 ["supply-chain",[]],
 ["marketing-intelligence",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"]],
 ["financial-management",["SUPER_ADMIN","FINANCE"]],
 ["profitability",["SUPER_ADMIN","FINANCE"],"POST",["SUPER_ADMIN","FINANCE"]],
 ["settings",["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"]],
 ["users",["SUPER_ADMIN"],"POST",["SUPER_ADMIN"]],
 ["email-outbox",["SUPER_ADMIN"],"PATCH",["SUPER_ADMIN"]]
];
async function verifyPermissionRoutes(page,role){
 const nonstaff=role==="ANONYMOUS"||role==="CUSTOMER";
 for(const [path,readers,method,writers] of permissionRoutes){
  const url=base+"/api/admin/"+path,expected=nonstaff?401:readers.includes(role)?200:403;
  const response=await page.request.get(url);permissionEvidence.push({role,path,method:"GET",expected,actual:response.status()});assert.equal(response.status(),expected,role+" GET "+path);
  if(method&&(nonstaff||!writers.includes(role))){
   const result=await page.request.fetch(url,{method,data:{}});const denied=nonstaff?401:403;permissionEvidence.push({role,path,method,expected:denied,actual:result.status()});assert.equal(result.status(),denied,role+" "+method+" "+path);
  }
 }
}

async function checkAxe(page,name){try{const {default:AxeBuilder}=await import(process.env.AXE_MODULE);const report=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();accessibility.push({name,violations:report.violations.map(v=>({id:v.id,impact:v.impact,description:v.description,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))});}catch(e){accessibility.push({name,error:String(e)});}}
try{
 await ready();
 await step("F15 compiled application release fingerprint",async()=>{const response=await fetch(base+"/api/health");assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"no-store");const data=await response.json();assert.equal(data.status,"ok");assert.match(data.release,/^[a-f0-9]{24}$/);},undefined);
 await step("00-first-owner installation key and concurrent setup",async()=>{const url=base+"/api/admin/setup";const payload={mode:"installation",token:setupKey,name:"Installation QA",email:"installation-qa@example.invalid",password,confirmation:password};const post=(data)=>fetch(url,{method:"POST",headers:{"content-type":"application/json","origin":base},body:JSON.stringify(data)});assert.equal((await post({...payload,token:"incorrect-key-0000000000"})).status,403);assert.equal((await post({...payload,confirmation:"wrong"})).status,400);const rs=await Promise.all([post(payload),post({...payload,email:"installation-second@example.invalid"})]);assert.deepEqual(rs.map(r=>r.status).sort(),[201,409]);assert.equal(await db.user.count({where:{role:"SUPER_ADMIN"}}),1);assert.equal((await post({...payload,email:"installation-third@example.invalid"})).status,409);assert.equal((await fetch(url).then(r=>r.json())).installationAvailable,false);},undefined);
 // Real database fixtures; no seed script, no simulated backend or intercepted API responses.
 const owner=await actor("SUPER_ADMIN"),ops=await actor("OPERATIONS"),finance=await actor("FINANCE"),support=await actor("SUPPORT"),buyer=await actor("CUSTOMER");
 const other=await db.user.create({data:{name:"Other QA buyer",email:"other@example.invalid",role:"CUSTOMER",isVerified:true,passwordHash:hash()}});
 await db.setting.create({data:{key:"store",value:JSON.stringify({deliveryPinPrefixes:"500",codEnabled:true,dispatchAddress:"QA fixture sender",dispatchPhone:"9999999999"})}});
 const product=await db.product.create({data:{name:"Browser QA Groundnut Oil",slug:"browser-qa-groundnut",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100.17}])}});
 const batch=await db.productBatch.create({data:{productId:product.id,packId:"p1",packLabel:"1 L",sku:"QA-BROWSER-1L",batchCode:"QA-BROWSER-BATCH",qty:20,bestBefore:new Date(Date.now()+90*86400000),mfgDate:new Date(Date.now()-86400000)}});
 const makeOrder=(userId,no,status)=>db.order.create({data:{userId,orderNo:no,customerName:"QA recipient",phone:"9999999999",address:"QA fixture address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:100.17,shipping:0,total:100.17,status,items:{create:{name:product.name,packLabel:"1 L",qty:1,unitPrice:100.17,lineTotal:100.17,productId:product.id,batchId:batch.id}},payments:{create:{method:"cod",amount:100.17,status:"pending"}}}});
 const packing=await makeOrder(buyer.id,"QA-PACK-01","processing"),secretOrder=await makeOrder(other.id,"QA-PRIVATE-01","placed");
 browser=await chromium.launch({headless:true});
 const admin=await context(),p=admin.page;
 await step("M11-store identity, supplied FSSAI mark and WhatsApp link",async()=>{await p.goto(base);const wa=p.getByRole("link",{name:"Chat with Dhara Naturals on WhatsApp",exact:true});await wa.waitFor();assert.ok((await wa.getAttribute("href")).startsWith("https://wa.me/919573450505?"));const footer=p.locator("footer");await footer.getByText("13626034000613",{exact:true}).waitFor();await footer.getByText("36AAMFE9746P1ZF",{exact:true}).waitFor();await footer.getByText("No. 1, 3-13-126, Sri Niwaspuram, Ramanthapur, Hyderabad, Telangana 500013",{exact:true}).waitFor();await footer.getByText("Monday – Sunday, 9:00 AM – 10:00 PM",{exact:true}).waitFor();assert.equal((await p.request.get(base+"/brand/fssai-mark.webp")).status(),200);await p.goto(base+"/products/"+product.slug);await p.getByRole("link",{name:"Chat with Dhara Naturals on WhatsApp",exact:true}).waitFor();await p.goto(base+"/policies/privacy");await p.getByRole("link",{name:"Chat with Dhara Naturals on WhatsApp",exact:true}).waitFor();},p);
 await step("M11.11-A official brand and responsive storefront header",async()=>{await p.goto(base);const artwork=p.locator('[data-hero-artwork="original-demo"] img');await artwork.waitFor();await p.waitForFunction(()=>{const i=document.querySelector('[data-hero-artwork="original-demo"] img');return i?.complete&&i.naturalWidth>0;});assert.equal(await artwork.getAttribute("src"),"/brand/emblem-hex.webp");const enabled=["light","dark"].every(v=>existsSync("public/brand/dhara-naturals-logo-"+v+"-transparent.png"));if(!enabled)console.log("BRAND VARIANTS NOT ACTIVE — testing legacy fallback only; merchant PNG pair required");const visibleLogo=area=>p.locator(area+' img[data-brand-artwork="official"]:visible');async function verify(area,variant){const mark=visibleLogo(area);await mark.waitFor();assert.equal(await mark.count(),1);assert.equal(await mark.getAttribute("data-brand-variant"),variant);await mark.scrollIntoViewIfNeeded();await p.waitForFunction(({area,variant})=>{const el=[...document.querySelectorAll(area+' img[data-brand-artwork="official"]')].find(i=>i.getClientRects().length>0);return el?.complete&&el.naturalWidth===(area==="header"?960:variant==="legacy"?360:909)&&el.naturalHeight===(area==="header"?252:variant==="legacy"?188:variant==="light"?782:794);},{area,variant});if(variant!=="legacy"){assert.equal(await mark.evaluate(i=>getComputedStyle(i).backgroundColor),"rgba(0, 0, 0, 0)");}if(area==="header"){assert.equal(await mark.getAttribute("data-brand-layout"),"horizontal");const rect=await mark.boundingBox();assert.ok(rect&&rect.height<=64.1&&rect.width/rect.height>3.7,"Horizontal header logo must keep its aspect ratio and height cap");assert.equal(await mark.evaluate(i=>getComputedStyle(i).objectFit),"contain");assert.ok((await p.request.get(base+"/brand/dhara-header-"+variant+".webp")).ok());}}for(const width of [320,390,768,1024,1440,1920]){await p.setViewportSize({width,height:900});await verify("header",enabled?"light":"legacy");await verify("footer",enabled?"dark":"legacy");const row=await p.locator("[data-header-main-row]").boundingBox();assert.ok(row&&row.height<=(width>=1024?82:120),"Header main row must stay compact");assert.ok(await p.getByRole("searchbox",{name:"Search products",exact:true}).isVisible());await fit(p);await shot(p,"storefront-A-"+width);}await p.getByRole("button",{name:"Switch to dark mode"}).click();await p.waitForFunction(()=>document.documentElement.classList.contains("dark"));await verify("header",enabled?"dark":"legacy");await verify("footer",enabled?"dark":"legacy");await fit(p);await shot(p,"storefront-A-dark");await p.getByRole("button",{name:"Switch to light mode"}).click();await verify("header",enabled?"light":"legacy");await verify("footer",enabled?"dark":"legacy");assert.ok(await p.locator('[data-storefront-hero="editorial"]').getByRole("link",{name:/Browser QA Groundnut Oil/}).count());assert.equal(await p.getByText("100% pure or fully refunded",{exact:true}).count(),0);await p.setViewportSize({width:1440,height:1000});},p);
 await step("01-anonymous administration login",async()=>{await p.goto(base+"/admin");await p.getByRole("heading",{name:"Admin sign-in"}).waitFor();assert.equal((await p.request.get(base+"/api/admin/users")).status(),401);},p);
 await step("F09 anonymous administration API permission matrix",async()=>verifyPermissionRoutes(p,"ANONYMOUS"),p);
 await step("02-owner password and authenticator login",async()=>{await loginStaff(p,owner);await fit(p);await shot(p,"owner-overview");await checkAxe(p,"owner overview");workspaceEvidence.admin.add("Overview");},p);
 await step("F09 owner administration API read permission matrix",async()=>verifyPermissionRoutes(p,"SUPER_ADMIN"),p);
 await step("HA02-DEF-001 nationwide delivery policy API and storefront consistency",async()=>{
  const api=p.request,root=base+"/api/admin/settings",prior=(await api.get(root).then(r=>r.json())).settings.deliveryPinPrefixes;
  const visitor=await context(false);const b=visitor.page;
  try{
   assert.equal((await visitor.page.request.patch(root,{data:{deliveryPinPrefixes:"ALL_INDIA"}})).status(),401);
   assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:"*"}})).status(),400);
   for(const [policy,pins] of [["ALL_INDIA",["500039","560001","400001","110001","600001","700001","781001","190001"]],["DISABLED",["500039"]],["500",["500039","560001"]],["",["500039"]]]){
    assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:policy}})).status(),200);
    for(const pin of pins){const r=await b.request.get(base+"/api/store/delivery-check?pin="+pin);assert.equal(r.status(),200);assert.equal((await r.json()).serviceable,policy==="ALL_INDIA"||policy==="500"&&pin.startsWith("500"));}
    assert.equal((await b.request.get(base+"/api/store/delivery-check?pin=000000")).status(),400);
   }
   assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:"ALL_INDIA"}})).status(),200);
   await b.goto(base+"/products/"+product.slug);
   await b.getByLabel("Delivery PIN code").fill("500039");
   await b.getByRole("button",{name:"Check delivery",exact:true}).click();
   await b.getByText(/PIN code eligible for delivery under our current policy/).waitFor();
   await shot(b,"HA02-DEF-001-nationwide");
   const search=b.getByRole("searchbox",{name:"Search products",exact:true});
   await search.fill("Groundnut");
   assert.equal(await b.getByRole("button",{name:"Clear search",exact:true}).count(),1);
   await b.getByRole("button",{name:"Clear search",exact:true}).click();
   assert.equal(await search.inputValue(),"");
   assert.equal(await search.evaluate(el=>el===document.activeElement),true);
  }finally{try{assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:prior}})).status(),200);}finally{await visitor.ctx.close();}}
 },p);
 await step("ADM01 dashboard reconciliation and operational drilldowns",async()=>{
  const root=base+"/api/admin/stats",d=await p.request.get(root+"?period=30").then(r=>r.json());
  assert.equal(d.kpis.pendingOrders,await db.order.count({where:{status:{in:["placed","confirmed","processing","ready"]}}}));
  assert.equal(d.actionRequired.newOrders,await db.order.count({where:{status:"placed"}}));
  assert.equal(d.margin.marginPaise,null);
  assert.equal(d.stock.sellable,20);
  assert.equal(d.kpis.lowStockSkus,0);
  assert.equal(d.intelligence.daily.reduce((n,x)=>n+Math.round(x.value*100),0),Math.round(d.kpis.grossSales*100));
  assert.equal(d.intelligence.daily.reduce((n,x)=>n+x.orders,0),d.intelligence.confirmedOrders);
  const response=p.waitForResponse(r=>r.url().includes("/api/admin/orders?")&&r.url().includes("status=pending_fulfilment")&&r.ok());
  await p.getByRole("button",{name:/Pending fulfilment · current/}).click();assert.equal((await (await response).json()).total,d.kpis.pendingOrders);
  await go(p,"Overview");
  const all=p.waitForResponse(r=>r.url().includes("/api/admin/stats?period=all")&&r.ok());
  await p.getByRole("button",{name:"All time",exact:true}).click();await all;await p.getByText(/latest 90 days only/).waitFor();
  await p.getByRole("button",{name:"Low-stock packs · current",exact:false}).click();await p.getByText("Clear low stock filter",{exact:true}).waitFor();
  await go(p,"Overview");await fit(p);await shot(p,"adm01-dashboard-desktop");
 },p);
 await step("ADM01 exact margin, missing cost, period boundaries and queue reconciliation",async()=>{
  const root=base+"/api/admin/stats";
  const read=()=>p.request.get(root+"?period=30").then(r=>r.json());
  const item=await db.orderItem.findFirstOrThrow({where:{orderId:packing.id}});
  // Isolated database only: use one temporarily delivered fixture to exercise missing and known historical cost.
  try{
   await db.order.update({where:{id:packing.id},data:{status:"delivered",deliveredAt:new Date()}});
   const missing=await read();assert.equal(missing.margin.deliveredOrders,1);assert.equal(missing.margin.missingUnits,1);assert.equal(missing.margin.marginPaise,null);
   await db.orderItemCost.create({data:{itemId:item.id,orderId:packing.id,productId:product.id,qty:1,unitCostPaise:6500}});
   const known=await read();assert.equal(known.margin.missingUnits,0);assert.equal(known.margin.merchandisePaise,10017);assert.equal(known.margin.costPaise,6500);assert.equal(known.margin.marginPaise,3517);
   const payment=await db.payment.findFirstOrThrow({where:{orderId:packing.id}});
   await db.payment.update({where:{id:payment.id},data:{status:"success",collectedAt:new Date(),reconciled:false}});
   try{
    const recorded=await read();assert.equal(Math.round(recorded.intelligence.recordedCollections*100),10017);assert.equal(Math.round(recorded.kpis.pendingSettlements*100),10017);
    const queue=await p.request.get(base+"/api/admin/payments?status=unreconciled").then(r=>r.json());assert.equal(queue.total,1);assert.equal(queue.payments[0].id,payment.id);
   }finally{await db.payment.update({where:{id:payment.id},data:{status:"pending",collectedAt:null}});}
  }finally{await db.orderItemCost.deleteMany({where:{itemId:item.id}});await db.order.update({where:{id:packing.id},data:{status:"processing",deliveredAt:null}});}
  const d=await read();
  for(const [label,path,status,count] of [["New orders","orders","placed",d.actionRequired.newOrders],["Return requests","returns","requested",d.actionRequired.returnRequests],["Pending refunds","refunds","open_queue",d.actionRequired.pendingRefunds],["Support tickets","tickets","open_queue",d.actionRequired.supportTickets],["Payment exceptions","payments","failed",d.actionRequired.paymentExceptions],["Ready for courier","orders","ready",d.statusBreakdown.ready??0],["Delivery exceptions","orders","exceptions",(d.statusBreakdown.delivery_failed??0)+(d.statusBreakdown.returned_to_origin??0)+(d.statusBreakdown.partially_delivered??0)],["Overdue deliveries","orders","overdue",d.actionRequired.overdue],["Unfulfilled over 48 hours","orders","stale_packing",d.actionRequired.stalePacking]]){
   const resp=p.waitForResponse(r=>r.url().includes("/api/admin/"+path+"?")&&new URL(r.url()).searchParams.get("status")===status&&r.ok());
   await p.getByRole("button",{name:new RegExp("^"+label+"\\s")}).click();assert.equal((await (await resp).json()).total,count,label);await go(p,"Overview");
  }
  const batches=await p.request.get(base+"/api/admin/inventory-intelligence").then(r=>r.json());assert.equal(batches.ageing.filter(b=>b.expiryClass==="expiring").reduce((n,b)=>n+b.qty,0),d.stock.expiring);assert.equal(batches.ageing.filter(b=>b.expiryClass==="expired").reduce((n,b)=>n+b.qty,0),d.stock.expired);
  for(const width of [1280,1024,768,390]){await p.setViewportSize({width,height:844});await fit(p);await shot(p,"adm01-overview-"+width);}await p.setViewportSize({width:1440,height:1000});
 },p);
 await step("ADM01 selected period drilldown and previous-period boundary evidence",async()=>{
  const original=secretOrder.createdAt;
  try{
   const now=new Date(),local=new Date(+now+19800000).toISOString().slice(0,10),midnight=+new Date(local+"T00:00:00+05:30");
   await db.order.update({where:{id:secretOrder.id},data:{createdAt:new Date(midnight-7*86400000)}});
   await go(p,"Overview");const response=p.waitForResponse(r=>r.url().includes("/api/admin/stats?period=7")&&r.ok());
   await p.getByRole("button",{name:"7 days",exact:true}).click();const stats=await (await response).json();
   assert.equal(stats.kpis.totalOrders,1);assert.equal(stats.period.previousOrders,1);assert.equal(Math.round(stats.period.previousGross*100),10017);
   const list=p.waitForResponse(r=>r.url().includes("/api/admin/orders?")&&r.ok());await p.getByRole("button",{name:/^Total Orders/}).click();const rows=await (await list).json();assert.equal(rows.total,1);assert.equal(rows.orders[0].id,packing.id);
   await go(p,"Overview");const second=p.waitForResponse(r=>r.url().includes("/api/admin/stats?period=7")&&r.ok());await p.getByRole("button",{name:"7 days",exact:true}).click();await second;
   const report=p.waitForResponse(r=>r.url().includes("/api/admin/reports?")&&r.ok());await p.getByRole("button",{name:/^Confirmed order value/}).click();const url=new URL((await report).url());assert.equal(url.searchParams.get("from"),new Date(+new Date(stats.period.from)+19800000).toISOString().slice(0,10));assert.equal(url.searchParams.get("to"),local);
  }finally{await db.order.update({where:{id:secretOrder.id},data:{createdAt:original}});await go(p,"Overview");}
 },p);
 await step("ADM01 interrupted refresh recovers without invented totals",async()=>{
  await go(p,"Overview");
  await p.route("**/api/admin/stats?period=30",route=>route.abort(),{times:1});
  await p.getByRole("button",{name:"Refresh",exact:true}).click();
  await p.getByText("Business data could not be loaded.",{exact:false}).waitFor();
  assert.equal(await p.getByRole("button",{name:/^Total Orders/}).count(),0);
  const response=p.waitForResponse(r=>r.url().includes("/api/admin/stats?period=30")&&r.ok());
  await p.getByRole("button",{name:"Retry",exact:true}).click();const stats=await (await response).json();
  await p.getByRole("button",{name:/^Total Orders/}).waitFor();assert.equal(stats.kpis.totalOrders,2);
 },p);
 await step("03-real charts and period filter",async()=>{await p.getByText("Confirmed order value (rolling 6 months)",{exact:true}).waitFor();await p.locator(".recharts-surface").first().waitFor();const r=p.waitForResponse(r=>r.url().includes("/api/admin/stats?period=7")&&r.ok());await p.getByRole("button",{name:"7 days",exact:true}).click();assert.equal((await (await r).json()).period.days,7);await p.getByText("Last 7 calendar days (IST)",{exact:true}).waitFor();},p);
 await step("F02 workspace shortcuts and role-safe navigation",async()=>{
   await p.getByRole("button",{name:"Pin workspace",exact:true}).click();
   for(const group of ["Dashboard","Orders & Delivery","Products & Inventory","Bundles & Offers","Customers","Finance","Reports & Analytics","Website Management","Employees & Access","Store Settings"])await nav(p).getByRole("button",{name:group,exact:true}).waitFor();
   const productsSection=nav(p).getByRole("button",{name:"Products & Inventory",exact:true});await productsSection.click();await p.getByRole("heading",{name:"Product catalogue",exact:true}).first().waitFor();assert.equal(await productsSection.getAttribute("aria-current"),"page");const views=p.getByRole("navigation",{name:"Section views"});await views.getByRole("button",{name:"Open Inventory & batches in Products & Inventory",exact:true}).click();await p.getByRole("heading",{name:"Inventory & batches",exact:true}).first().waitFor();assert.equal(await views.getByRole("button",{name:"Open Inventory & batches in Products & Inventory",exact:true}).getAttribute("aria-current"),"page");await nav(p).getByRole("button",{name:"Dashboard",exact:true}).click();await p.getByText("Reporting period",{exact:true}).waitFor();
   await nav(p).getByRole("button",{name:"Open Overview from pinned workspaces",exact:true}).waitFor();
   await go(p,"Orders");await p.getByRole("heading",{name:"Orders",exact:true}).first().waitFor();
   assert.equal(await p.evaluate(()=>document.activeElement?.tagName),"H1");
   const request=p.waitForResponse(r=>r.url().includes("/api/admin/stats")&&r.ok());
   await nav(p).getByRole("button",{name:"Open Overview from pinned workspaces",exact:true}).click();await request;
   await p.getByText("Reporting period",{exact:true}).waitFor();
   await nav(p).getByRole("button",{name:"Open Orders from recent workspaces",exact:true}).waitFor();
   await p.getByRole("button",{name:"Unpin workspace",exact:true}).click();
   assert.equal(await nav(p).getByRole("button",{name:"Open Overview from pinned workspaces",exact:true}).count(),0);
 },p);
 const labels=["Orders","Fulfilment & dispatch","Product catalogue","Inventory & batches","Inventory intelligence","Customer 360 & CRM","Returns & replacements","Support tickets","Reviews","Coupons & offers","Campaigns & marketing","Business intelligence","Payments & collections","Finance & profitability","Refunds","GST documents","Employees & access","Audit history","Store settings","Email delivery"];
 for(const [i,label] of labels.entries())await step("04-workspace-"+label,async()=>{await go(p,label);await fit(p);await shot(p,"workspace-"+String(i+1).padStart(2,"0"));},p);
 await step("05-employee creation from UI",async()=>{await go(p,"Employees & access");await p.getByRole("button",{name:"Create employee",exact:true}).click();const d=p.getByRole("dialog");await d.getByLabel("Name",{exact:true}).fill("QA new employee");await d.getByLabel("Email (login)").fill("new-employee@example.invalid");await d.getByLabel("Password (min 12)").fill(password);await d.getByRole("button",{name:"Create account"}).click();await p.getByText("QA new employee",{exact:true}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{email:"new-employee@example.invalid"}})).role,"OPERATIONS");},p);
 await step("06-download actual Excel workbook",async()=>{await go(p,"Business intelligence");const d=p.waitForEvent("download");await p.getByRole("link",{name:"Export Excel (.xlsx)"}).click();const dl=await d;assert.ok(dl.suggestedFilename().endsWith(".xlsx"));await dl.saveAs(dir+"/sales-report.xlsx");},p);
 await step("07-packing checklist and parcel label",async()=>{await go(p,"Orders");await p.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByText("Packing verification",{exact:true}).waitFor();const label=d.getByRole("link",{name:"4 × 6 address label"});const href=await label.getAttribute("href");const r=await p.request.get(base+href);assert.equal(r.status(),200);assert.ok((await r.text()).includes("QA fixture address"));await d.getByRole("checkbox",{name:"Product and batch quantities checked"}).check();await d.getByRole("checkbox",{name:"Seal and packaging condition verified"}).check();await d.getByRole("checkbox",{name:"Address label attached"}).check();await d.getByLabel("Parcel weight (grams)").fill("1000");await d.getByRole("button",{name:"Verify packing & mark ready"}).click();await d.waitFor({state:"hidden"});assert.equal((await db.order.findUniqueOrThrow({where:{id:packing.id}})).status,"ready");},p);
 await step("ADM03 tracking validation, interrupted submission and stale update",async()=>{
  await p.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=p.getByRole("dialog");
  await d.getByText("Packing evidence recorded.",{exact:true}).waitFor();assert.equal(await d.getByLabel("Parcel weight (grams)").inputValue(),"1000");
  await d.getByLabel("AWB / tracking no.").fill("!");assert.ok(await d.getByRole("button",{name:"Save tracking & notify buyer",exact:true}).isDisabled());
  await d.getByLabel("AWB / tracking no.").fill("QA-ADM03-PRE");await d.getByLabel("Expected delivery",{exact:true}).fill("2027-01-15");
  await p.route("**/api/admin/orders/"+packing.id,route=>route.abort(),{times:1});await d.getByRole("button",{name:"Save tracking & notify buyer",exact:true}).click();
  await d.getByRole("alert").getByText(/Connection interrupted/).waitFor();assert.equal((await db.order.findUniqueOrThrow({where:{id:packing.id}})).trackingNumber,null);
  assert.equal((await p.request.patch(base+"/api/admin/orders/"+packing.id,{data:{notes:"QA concurrent edit"}})).status(),200);
  const stale=p.waitForResponse(r=>r.url().endsWith("/api/admin/orders/"+packing.id)&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Save tracking & notify buyer",exact:true}).click();assert.equal((await stale).status(),409);
  assert.equal((await db.order.findUniqueOrThrow({where:{id:packing.id}})).trackingNumber,null);
  // HTTP response arrival precedes the React save handler finishing and releasing the dialog.
  await d.getByRole("alert").getByText(/Order changed/).waitFor({state:"visible"});
  await d.getByRole("button",{name:"Close",exact:true}).waitFor({state:"visible"});
  await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
  await p.getByRole("button",{name:packing.orderNo,exact:true}).waitFor({state:"visible"});
 },p);
 await step("08-courier dispatch from UI",async()=>{await p.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByLabel("AWB / tracking no.").fill("QA-AWB-01");await d.getByLabel("Courier handover reference").fill("QA pickup receipt");p.once("dialog",dialog=>dialog.accept());await d.getByRole("button",{name:"Confirm courier handover"}).click();await d.waitFor({state:"hidden"});const r=await db.order.findUniqueOrThrow({where:{id:packing.id}});assert.equal(r.status,"shipped");assert.equal(r.trackingNumber,"QA-AWB-01");},p);
 const customer=await context(true),cp=customer.page;
 await step("Premium mobile product quick view, basket shortcut and recent history",async()=>{const mobile=await context(true);try{const b=mobile.page;await b.setViewportSize({width:390,height:844});await b.emulateMedia({reducedMotion:"reduce"});await b.goto(base);const productCard=b.locator("#shop article").filter({has:b.getByRole("heading",{name:product.name,exact:true})});await productCard.getByRole("button",{name:"Quick view "+product.name,exact:true}).click();const quick=b.getByRole("dialog",{name:product.name,exact:true});await quick.waitFor();const bounds=await quick.boundingBox();assert.ok(bounds&&bounds.width>=388&&bounds.height>=840,"Mobile Quick View must fill viewport");await quick.getByRole("button",{name:"Increase quantity",exact:true}).click();await quick.getByRole("button",{name:"Buy now — review basket",exact:true}).click();const basket=b.getByRole("dialog",{name:"Your basket",exact:true});await basket.waitFor();await basket.getByText("2 item(s) from the harvest",{exact:true}).waitFor();await basket.getByRole("button",{name:"Remove "+product.name+" 1 L",exact:true}).click();await basket.getByText("Your basket is empty",{exact:true}).waitFor();await basket.getByRole("button",{name:"Undo removal",exact:true}).click();await basket.getByText("2 item(s) from the harvest",{exact:true}).waitFor();await basket.getByText("Prices and stock checked · final validation at checkout",{exact:true}).waitFor();await basket.getByRole("button",{name:"Close",exact:true}).click();const recent=b.getByRole("region",{name:"Recently viewed products"});await recent.getByRole("button",{name:"Reopen "+product.name}).click();await quick.waitFor();await quick.getByRole("button",{name:"Close",exact:true}).click();await recent.getByRole("button",{name:"Clear recently viewed"}).click();await recent.waitFor({state:"hidden"});await fit(b);}finally{await mobile.ctx.close();}},cp);
 await step("Premium mobile shopping bar, spelling tolerant search and pack filters",async()=>{const mobile=await context(true);try{const b=mobile.page;await b.goto(base);const nav=b.getByRole("navigation",{name:"Mobile shopping"});await nav.waitFor();assert.equal(await nav.locator("a,button").count(),5);await nav.getByRole("button",{name:"Mobile search",exact:true}).click();const q=b.getByRole("searchbox",{name:"Search products",exact:true});assert.equal(await q.evaluate(i=>document.activeElement===i),true);await q.fill("groundnt");await b.getByRole("list",{name:"Matching products"}).locator("[data-search-result]").filter({hasText:product.name}).waitFor();await q.press("Enter");const found=b.getByRole("dialog",{name:"Browser QA Groundnut Oil",exact:true});await found.waitFor();await found.getByRole("button",{name:"Close",exact:true}).click();await found.waitFor({state:"hidden"});await q.focus();await b.getByRole("button",{name:"groundnt",exact:true}).waitFor();await b.getByRole("button",{name:"Clear recent searches",exact:true}).click();assert.equal(await b.getByRole("button",{name:"groundnt",exact:true}).count(),0);await q.press("Escape");await q.blur();await nav.getByRole("link",{name:"Mobile shop",exact:true}).click();await b.getByRole("button",{name:"Price, pack & source filters"}).click();const pack=b.getByRole("combobox",{name:"Pack size",exact:true});await pack.waitFor({state:"visible"});await pack.selectOption({label:"1 L"});await b.getByRole("dialog",{name:"Catalogue filters"}).getByRole("button",{name:"Show 1 products"}).click();assert.equal(await b.locator("#shop").getByText("1 of 1 products",{exact:true}).count(),1);await b.getByRole("button",{name:"Clear filters",exact:true}).click();await nav.getByRole("button",{name:/Mobile basket,/}).click();await b.getByRole("dialog").getByText("Your basket",{exact:true}).waitFor();await b.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();await fit(b);await shot(b,"premium-mobile-shopping");}finally{await mobile.ctx.close();}},cp);
 await step("M11.11 client-demo full catalogue and eight-collection visual evidence",async()=>{const {CATALOG}=await import("../src/lib/catalog.ts");const desktop=await context(false),created=[],prior=(await db.product.findMany({where:{isActive:true},select:{id:true}})).map(p=>p.id);try{assert.equal(CATALOG.length,13);await db.product.updateMany({where:{id:{in:prior}},data:{isActive:false}});for(const c of CATALOG){const product=await db.product.create({data:{slug:c.slug,name:c.name,category:c.category,image:c.image,source:c.source,material:c.material,featured:c.featured,sortOrder:c.sortOrder,unit:c.unit,packs:JSON.stringify(c.packs)}});created.push(product.id);}const b=desktop.page;await b.emulateMedia({reducedMotion:"reduce"});for(const [width,height,mode] of [[1440,1000,"light"],[390,844,"light"],[1440,1000,"dark"]]){await b.setViewportSize({width,height});await b.goto(base);if(mode==="dark"){await b.getByRole("button",{name:"Switch to dark mode"}).click();await b.waitForFunction(()=>document.documentElement.classList.contains("dark"));}const shelf=b.locator('[data-bundle-shelf="horizontal"]'),cards=shelf.locator('[data-bundle-kind="collection"]');await cards.last().waitFor();assert.equal(await cards.count(),8);assert.equal(await shelf.locator('[data-bundle-kind="published"]').count(),0);assert.deepEqual(await cards.locator("h3").allTextContents(),["Everyday Kitchen Trio","Grandmother's Ritual Pack","Hair & Skin Ritual Duo","Festival Sweets Kit","Winter Wellness Set","Wood-Press Duo","Family Feast Box","The Ganuga Family Box"]);assert.equal(await b.locator("#shop").getByText("13 listed products",{exact:true}).count(),1);
// Client-approved visual identity: preserve default section sequence and original artwork.
const order=await b.locator("main section[id]").evaluateAll(sections=>sections.map(s=>s.id));
const expected=["top","bundles","shop","method","compare","story","purity","sources","faq"];
for(let i=0;i<expected.length;i++){assert.ok(order.includes(expected[i]),"Missing approved section "+expected[i]);if(i)assert.ok(order.indexOf(expected[i-1])<order.indexOf(expected[i]),"Approved section sequence changed: "+expected[i]);}
assert.equal(await b.locator('[data-hero-artwork="original-demo"] img').getAttribute("src"),"/brand/emblem-hex.webp");
assert.equal(await b.locator('img[data-story-artwork="original-demo"]').getAttribute("src"),"/brand/story.png");
assert.equal(await b.locator('[data-method-layout="original-timeline"] > li').count(),6);
assert.equal(await b.locator('header img[data-brand-artwork="official"]:visible').getAttribute("data-brand-variant"),mode);
assert.equal(await b.locator('footer img[data-brand-artwork="official"]:visible').getAttribute("data-brand-variant"),"dark");
assert.equal(await b.locator('[data-shopping-process="true"] li:not([aria-hidden])').count(),3);
for(const name of ["Previous bundles","Pause bundle shelf","Next bundles"])assert.ok(await shelf.getByRole("button",{name,exact:true}).isVisible(),"Missing shelf control "+name);
const region=shelf.getByRole("region",{name:"Curated bundle packs"});
// Check all local image URLs and navigation targets in the complete catalogue,
// not only bundle covers. Do not follow external WhatsApp, map or social links.
if(width===1440&&mode==="light"){
 const audit=await b.evaluate(()=>({images:[...new Set([...document.querySelectorAll("header img,main img,footer img")].map(i=>i.getAttribute("src")).filter(Boolean))],links:[...new Set([...document.querySelectorAll("header a[href],main a[href],footer a[href]")].map(a=>a.getAttribute("href")).filter(Boolean))]}));
 const checkedImages=[],checkedLinks=[];
 for(const src of audit.images){const url=new URL(src,base);if(url.origin!==base)continue;const response=await b.request.get(url.href);assert.ok(response.ok(),"Broken local image "+src);assert.ok((response.headers()["content-type"]??"").startsWith("image/"),"Non-image response "+src);checkedImages.push(src);}
 for(const href of audit.links){const url=new URL(href,base);if(url.origin!==base)continue;if(url.pathname==="/"&&url.hash){assert.ok(await b.evaluate(id=>Boolean(document.getElementById(id)),decodeURIComponent(url.hash.slice(1))),"Broken local anchor "+href);}else{const response=await b.request.get(url.href);assert.ok(response.ok(),"Broken internal link "+href);}checkedLinks.push(href);}
 await writeFile(dir+"/premium-full-catalogue-link-image-audit.json",JSON.stringify({scope:"isolated full catalogue default CMS; external links not followed",checkedImages,checkedLinks},null,2));
}
for(const src of await cards.locator("img").evaluateAll(imgs=>[...new Set(imgs.map(i=>i.getAttribute("src")))])){assert.ok(src&&((await b.request.get(base+src)).ok()),"Missing collection image "+src);}await region.evaluate(e=>e.scrollTo({left:0,behavior:"instant"}));await fit(b);await topForEvidence(b);const header=b.locator("header");assert.ok(await header.getByRole("searchbox",{name:"Search products"}).isVisible());const box=await header.boundingBox();assert.ok(box&&box.y>=0&&box.y<height&&box.height>0,"Header must be on first screen");const label=width+"-"+mode;await b.screenshot({path:dir+"/client-demo-first-screen-"+label+".png",animations:"disabled"});await shelf.scrollIntoViewIfNeeded();await shelf.screenshot({path:dir+"/client-demo-bundle-shelf-"+label+".png",animations:"disabled"});await shot(b,"client-demo-landing-"+label);}}finally{await desktop.ctx.close();if(created.length)await db.product.deleteMany({where:{id:{in:created}}});await db.product.updateMany({where:{id:{in:prior}},data:{isActive:true}});}},cp);
 await step("M11.11 original collection shelf without published bundle plans",async()=>{const desktop=await context(false),created=[];try{for(const [slug,name,packId,price] of [["groundnut-oil","Collection QA Groundnut","1l",100.17],["sunflower-oil","Collection QA Sunflower","1l",120.04],["jaggery-powder","Collection QA Jaggery","500g",50.1],["cow-ghee","Collection QA Ghee","250g",200],["honey","Collection QA Honey","250g",100],["sesame-oil","Collection QA Sesame","1l",130]]){const p=await db.product.create({data:{slug,name,category:"oils",image:"/logo.png",packs:JSON.stringify([{id:packId,label:packId,price}])}});created.push(p.id);}const b=desktop.page;await b.setViewportSize({width:320,height:844});await b.emulateMedia({reducedMotion:"reduce"});await b.goto(base);const shelf=b.locator('[data-bundle-shelf="horizontal"]');await shelf.getByRole("heading",{name:"Everyday Kitchen Trio",exact:true}).waitFor();await shelf.getByRole("heading",{name:"Grandmother's Ritual Pack",exact:true}).waitFor();const cards=shelf.locator('[data-bundle-kind="collection"]');assert.equal(await cards.count(),2);assert.equal(await shelf.getByRole("button",{name:"Add bundle to basket",exact:true}).count(),0);assert.equal(await cards.first().locator("img").getAttribute("src"),"/bundles/everyday-trio.png");assert.ok(await cards.first().getByText(/270.31/).count());await shelf.getByRole("button",{name:"Next bundles"}).click();const region=shelf.getByRole("region",{name:"Curated bundle packs",exact:true});await b.waitForFunction(()=>document.querySelector('[aria-label="Curated bundle packs"]')?.scrollLeft>10);assert.ok(await region.evaluate(el=>el.scrollWidth>el.clientWidth));await b.waitForFunction(()=>Number(document.querySelector('[aria-label="Bundle browsing position"]')?.getAttribute("aria-valuenow"))>0);await fit(b);await shot(b,"storefront-restored-horizontal-shelf");}finally{await desktop.ctx.close();if(created.length)await db.product.deleteMany({where:{id:{in:created}}});}},cp);
 await step("M11.11 refined original hero and consistent catalogue discovery",async()=>{
  const client=await context(false);
  try{
   const b=client.page;await b.emulateMedia({reducedMotion:"reduce"});await b.goto(base);
   const hero=b.locator('[data-storefront-hero="editorial"]');
   const artwork=hero.locator('[data-hero-artwork="original-demo"] img');
   await artwork.waitFor();
   assert.equal(await artwork.getAttribute("src"),"/brand/emblem-hex.webp");
   assert.equal(await artwork.getAttribute("fetchpriority"),"high");
   assert.equal(await hero.locator(".dhara-hero-float").evaluate(el=>getComputedStyle(el).animationName),"none");
   assert.ok(await hero.locator("[data-hero-pack]").filter({hasText:"In stock"}).count());
   const featured=hero.getByRole("link",{name:/Browser QA Groundnut Oil/});
   assert.ok((await featured.textContent()).includes("100.17"));
   for(const width of [320,390,768,1024,1440]){
    await b.setViewportSize({width,height:844});await topForEvidence(b);await fit(b);
    const cta=await hero.getByRole("link",{name:"Shop the harvest"}).boundingBox();
    if(width===390)assert.ok(cta&&cta.y+cta.height<=844,"Primary shopping action must be on first mobile screen");
   }
   const q=b.getByRole("searchbox",{name:"Search the catalogue",exact:true});
   await q.fill("groundnt");
   await b.locator("#shop").getByRole("heading",{name:product.name,exact:true}).waitFor();
   await b.getByRole("checkbox",{name:"In stock only"}).check();
   await b.locator("#shop").getByRole("heading",{name:product.name,exact:true}).waitFor();
   await q.fill("zzzzz");await b.getByText("No products match these filters",{exact:true}).waitFor();
   await b.getByRole("button",{name:"Clear filters",exact:true}).click();
   await b.locator("#shop").getByRole("heading",{name:product.name,exact:true}).waitFor();
   await topForEvidence(b);await shot(b,"m11-refined-hero");
  }finally{await client.ctx.close();}
 },cp);
 await step("M11.11 compact sticky header and photographic mobile navigation",async()=>{
  const client=await context(true);
  try{
   const b=client.page;
   await b.emulateMedia({reducedMotion:"reduce"});
   await b.setViewportSize({width:1440,height:900});await b.goto(base);
   const header=b.locator("header[data-header-compact]");
   await header.waitFor();
   await b.waitForFunction(()=>document.querySelector("header[data-header-compact]")?.getAttribute("data-header-compact")==="false");
   const expanded=await header.boundingBox();assert.ok(expanded);
   await b.evaluate(()=>window.scrollTo({top:600,behavior:"instant"}));
   await b.waitForFunction(()=>document.querySelector("header[data-header-compact]")?.getAttribute("data-header-compact")==="true");
   const compact=await header.boundingBox();assert.ok(compact&&compact.height<expanded.height&&Math.abs(compact.y)<=1,"Compact header must remain sticky and reduce height");
   await b.getByRole("searchbox",{name:"Search products",exact:true}).waitFor();await fit(b);
   await topForEvidence(b);
   await b.waitForFunction(()=>document.querySelector("header[data-header-compact]")?.getAttribute("data-header-compact")==="false");
   await b.setViewportSize({width:320,height:844});
   await b.getByRole("button",{name:"Open menu",exact:true}).click();
   const menu=b.getByRole("dialog",{name:"Explore Dhara",exact:true});await menu.waitFor();
   const categories=menu.getByRole("region",{name:"Shop categories",exact:true});
   await categories.locator("button").nth(1).waitFor();
   await b.waitForFunction(()=>{const i=document.querySelector('[aria-label="Shop categories"] img');return i?.complete&&i.naturalWidth>0;});
   await fit(b);await shot(b,"m11-mobile-photo-navigation");
   await categories.locator("button").nth(1).click();
   await menu.waitFor({state:"hidden"});
   const selected=b.locator('#shop [data-catalogue-category="oils"]');
   assert.equal(await selected.getAttribute("aria-pressed"),"true");
   assert.ok(await selected.evaluate(el=>document.activeElement===el),"Category focus must transfer to catalogue");
   const card=b.locator("#shop article").filter({has:b.getByRole("heading",{name:product.name,exact:true})});
   await card.getByRole("button",{name:"Quick view "+product.name,exact:true}).click();
   const quick=b.getByRole("dialog",{name:product.name,exact:true});await quick.waitFor();
   await quick.getByRole("button",{name:"Close",exact:true}).click();await quick.waitFor({state:"hidden"});
   await b.getByRole("button",{name:"Open menu",exact:true}).click();await menu.waitFor();
   const history=menu.getByRole("region",{name:"Recently viewed in menu",exact:true});
   assert.equal(await history.getByRole("link",{name:product.name,exact:true}).getAttribute("href"),"/products/"+product.slug);
   await history.getByRole("button",{name:"Clear history",exact:true}).click();await history.waitFor({state:"hidden"});
   await menu.getByRole("navigation",{name:"Mobile main",exact:true}).getByRole("link",{name:"Shop",exact:true}).click();
   await menu.waitFor({state:"hidden"});
   assert.equal(await b.evaluate(()=>location.hash),"#shop");
   await fit(b);
  }finally{await client.ctx.close();}
 },cp);
 await step("M11.11 restored three-stage shopping banner",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base);const bar=b.locator('[data-shopping-process="true"]');await bar.getByRole("list",{name:"Shopping journey"}).waitFor();assert.equal(await bar.locator("li:not([aria-hidden])").count(),3);await bar.getByText("See available offers at checkout",{exact:true}).waitFor();
 const stages=bar.locator("li:not([aria-hidden])");
 for(let i=0;i<3;i++){const action=stages.nth(i).locator("a,button");assert.equal(await action.count(),1);assert.ok(await action.isEnabled());const href=await action.getAttribute("href");if(href?.startsWith("#"))assert.ok(await b.evaluate(id=>!!document.getElementById(id),href.slice(1)),"Missing shopping stage target "+href);}
 await b.emulateMedia({reducedMotion:"reduce"});await stages.nth(0).getByRole("link").click();
 const current=b.locator('header nav[aria-label="Main"] a[href="#shop"]');
 await b.waitForFunction(()=>document.querySelector('header nav[aria-label="Main"] a[href="#shop"]')?.getAttribute("aria-current")==="location");
 assert.equal(await current.getAttribute("aria-current"),"location");
 for(let i=1;i<3;i++){const action=stages.nth(i).getByRole("button");if(await action.count()){await action.click();const basket=b.getByRole("dialog",{name:"Your basket",exact:true});await basket.waitFor();await basket.getByRole("button",{name:"Close",exact:true}).click();await basket.waitFor({state:"hidden"});}}
 await b.setViewportSize({width:320,height:844});for(let i=0;i<3;i++){const bounds=await stages.nth(i).locator("a,button").boundingBox();assert.ok(bounds&&bounds.height>=44,"Shopping stage mobile touch target");}await fit(b);await shot(b,"storefront-restored-shopping-process");}finally{await desktop.ctx.close();}},cp);
 await step("M11.11-G mobile theme, keyboard navigation and reduced motion",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.setViewportSize({width:320,height:640});await b.emulateMedia({reducedMotion:"reduce"});await b.goto(base);await b.keyboard.press("Tab");assert.equal(await b.evaluate(()=>document.activeElement?.textContent),"Skip to main content");await b.keyboard.press("Enter");await b.waitForFunction(()=>document.activeElement?.id==="main-content");await b.getByRole("button",{name:"Open menu"}).click();await b.getByRole("dialog",{name:"Explore Dhara"}).getByRole("button",{name:"Switch to dark mode"}).click();await b.waitForFunction(()=>document.documentElement.classList.contains("dark"));await b.locator('header img[data-brand-variant="dark"]:visible').waitFor();await fit(b);await b.getByRole("button",{name:"Open menu"}).click();await b.getByRole("dialog",{name:"Explore Dhara"}).getByRole("button",{name:"Switch to light mode"}).click();await b.waitForFunction(()=>!document.documentElement.classList.contains("dark"));const s=b.getByRole("searchbox",{name:"Search products"});await s.fill("Browser QA Groundnut");await s.press("ArrowDown");await b.getByRole("list",{name:"Matching products"}).getByRole("button").first().press("Escape");await b.getByRole("list",{name:"Matching products"}).waitFor({state:"hidden"});assert.equal(await s.evaluate(i=>document.activeElement===i),true);await s.fill("");await s.press("Escape");await b.getByRole("button",{name:"Log in or create account"}).click();const d=b.getByRole("dialog");await d.waitFor();assert.ok((await d.getByRole("button",{name:"Close",exact:true}).boundingBox()).width>=40);await fit(b);await shot(b,"storefront-G-mobile-auth");}finally{await desktop.ctx.close();}},cp);
 await step("M11.11-F educational sections, searchable FAQ and footer",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base);await b.locator("#story").getByRole("heading",{name:"Traditional food, thoughtfully chosen."}).waitFor();await b.locator("#method").getByRole("heading",{name:"Reading an oil label"}).waitFor();const storyImage=b.locator('img[data-story-artwork="original-demo"]');await storyImage.scrollIntoViewIfNeeded();await b.waitForFunction(()=>{const i=document.querySelector('img[data-story-artwork="original-demo"]');return i?.complete&&i.naturalWidth>0;});assert.equal(await storyImage.getAttribute("src"),"/brand/story.png");assert.equal(await b.locator('[data-method-layout="original-timeline"] > li').count(),6);const search=b.getByRole("searchbox",{name:"Find an answer"});await search.fill("ganuga");const f=b.locator("#faq");await f.getByRole("button",{name:"What is traditional Ganuga oil pressing?"}).click();await f.getByText("Ganuga is a traditional mechanical pressing method",{exact:false}).waitFor();await search.fill("zzzz-no-match");await f.getByText("No matching questions",{exact:true}).waitFor();await f.getByRole("button",{name:"Clear FAQ search"}).click();assert.equal(await search.inputValue(),"");const footer=b.locator("footer");await footer.getByText("13626034000613",{exact:true}).waitFor();assert.ok((await footer.getByRole("link",{name:"Get directions"}).getAttribute("href")).includes("Ramanthapur"));await b.setViewportSize({width:320,height:844});await fit(b);await shot(b,"storefront-F-education");await b.goto(base+"/policies/privacy");assert.equal(await b.getByText(/Last updated/).count(),0);assert.equal(await b.locator("footer").getByRole("link",{name:"Back to top"}).getAttribute("href"),"/");}finally{await desktop.ctx.close();}},cp);
 await step("Premium customer modal surfaces are opaque in light and dark modes",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.emulateMedia({reducedMotion:"reduce"});await b.goto(base);for(const mode of ["light","dark"]){if(mode==="dark"){await b.getByRole("button",{name:"Switch to dark mode",exact:true}).click();await b.waitForFunction(()=>document.documentElement.classList.contains("dark"));}for(const [width,height] of [[1440,1000],[320,640]]){await b.setViewportSize({width,height});await b.getByRole("button",{name:"Log in or create account",exact:true}).click();const d=b.locator('[data-customer-auth="true"]');await d.waitFor();assert.equal(await b.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),true);await d.evaluate(async e=>{await Promise.all(e.getAnimations().filter(a=>a.effect?.getComputedTiming().endTime!==Infinity).map(a=>a.finished));});const surface=await d.evaluate(e=>({background:getComputedStyle(e).backgroundColor,opacity:getComputedStyle(e).opacity,width:e.getBoundingClientRect().width}));assert.equal(surface.background,mode==="light"?"rgb(254, 252, 245)":"rgb(33, 26, 18)");assert.equal(surface.opacity,"1");assert.ok(surface.width<=width);const field=d.getByRole("textbox",{name:"Email address",exact:true});assert.ok((await field.boundingBox()).height>=44);await d.getByRole("tab",{name:"Create account",exact:true}).click();await d.getByRole("textbox",{name:"Full name",exact:true}).waitFor();assert.equal(await d.evaluate(e=>getComputedStyle(e).backgroundColor),surface.background);await d.getByRole("tab",{name:"Log in",exact:true}).click();await d.getByRole("button",{name:"Forgot your password?",exact:true}).click();await d.getByRole("heading",{name:"Reset your password",exact:true}).waitFor();assert.equal(await d.evaluate(e=>getComputedStyle(e).backgroundColor),surface.background);await shot(b,"premium-auth-opaque-"+mode+"-"+width);await d.getByRole("button",{name:"Close",exact:true}).click();await d.waitFor({state:"hidden"});await fit(b);}await b.setViewportSize({width:1440,height:1000});}}finally{await desktop.ctx.close();}},cp);
 await step("M11.11-E branded authentication and password visibility",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base);await b.getByRole("button",{name:"Log in or create account"}).click();const d=b.getByRole("dialog");await d.locator('img[data-brand-artwork="official"]:visible').waitFor();const input=d.getByPlaceholder("Password",{exact:true});await input.fill("fixture-password");await d.getByRole("button",{name:"Show password",exact:true}).click();assert.equal(await input.getAttribute("type"),"text");await d.getByRole("button",{name:"Hide password",exact:true}).click();assert.equal(await input.getAttribute("type"),"password");await d.getByRole("button",{name:"Close",exact:true}).click();await b.getByRole("button",{name:"Log in or create account"}).click();assert.equal(await b.getByRole("dialog").getByPlaceholder("Password",{exact:true}).inputValue(),"");await shot(b,"storefront-E-login");}finally{await desktop.ctx.close();}},cp);
 await step("09-customer storefront login on mobile",async()=>{await customerLogin(cp,buyer);await cp.goto(base+"/account");await cp.getByRole("heading",{name:"Welcome to My Dhara"}).waitFor();await fit(cp);await shot(cp,"customer-mobile-overview");await checkAxe(cp,"customer mobile");workspaceEvidence.customer.add("overview");},cp);
 await step("F09 customer administration API permission matrix",async()=>verifyPermissionRoutes(cp,"CUSTOMER"),cp);
 await step("F03 customer account refresh retains a labelled snapshot after connection interruption",async()=>{
   await cp.getByRole("heading",{name:"Welcome to My Dhara"}).waitFor();
   await cp.getByText(/Account snapshot:/).waitFor();
   const route=async r=>r.abort();
   await cp.route("**/api/account/wishlist",route);
   try{
     await cp.getByRole("button",{name:"Refresh account",exact:true}).click();
     await cp.getByText("Unable to refresh account information.",{exact:true}).waitFor();
     await cp.getByRole("heading",{name:"Welcome to My Dhara"}).waitFor();
     await cp.getByRole("tab",{name:/^Orders/}).waitFor();
   }finally{await cp.unroute("**/api/account/wishlist",route);}
   await cp.getByRole("button",{name:"Refresh account",exact:true}).click();
   await cp.getByText("Unable to refresh account information.",{exact:true}).waitFor({state:"hidden"});
   await cp.getByRole("button",{name:"Refresh account",exact:true}).waitFor();
   await fit(cp);
 },cp);
 await step("10-customer order tracking and isolation",async()=>{await cp.getByRole("tab",{name:/^Orders/}).click();await cp.getByRole("button",{name:new RegExp(packing.orderNo)}).click();const d=cp.getByRole("dialog");await d.getByText("QA-AWB-01",{exact:true}).waitFor();const link=await d.getByRole("link",{name:"Track on Xpressbees"}).getAttribute("href");assert.match(link,/^https:\/\/www\.xpressbees\.com\//);assert.equal((await cp.request.get(base+"/api/orders/"+secretOrder.id)).status(),404);await shot(cp,"customer-mobile-tracking");await d.getByRole("button",{name:"Close",exact:true}).click();workspaceEvidence.customer.add("orders");},cp);
 for(const [i,label] of ["Addresses","Wishlist","Returns & Refunds","Support","Profile & Security","Notifications"].entries())await step("11-customer-"+label,async()=>{await cp.getByRole("tab",{name:label==="Wishlist"?/^Wishlist/:label,exact:label!=="Wishlist"}).click();await cp.getByRole("tabpanel").waitFor();await fit(cp);await shot(cp,"customer-tab-"+i);workspaceEvidence.customer.add(["addresses","wishlist","returns","support","profile","notifications"][i]);},cp);
 await step("12-marketing opt in and withdraw via UI",async()=>{await cp.getByRole("tab",{name:"Profile & Security"}).click();await cp.getByRole("button",{name:"Opt in to offers by email"}).click();await cp.getByRole("button",{name:"Withdraw consent"}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{id:buyer.id}})).marketingOptIn,true);await cp.getByRole("button",{name:"Withdraw consent"}).click();await cp.getByRole("button",{name:"Opt in to offers by email"}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{id:buyer.id}})).marketingOptIn,false);},cp);
 await step("12a-RD17 live catalogue search and unavailable pack controls",async()=>{const unavailable=await db.product.create({data:{name:"QA Unavailable Orchard Oil",slug:"qa-unavailable-orchard-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"one",label:"1 L",sub:"1 L",price:200,perUnit:"200 / L"}])}});try{await cp.goto(base);const q=cp.getByRole("searchbox",{name:"Search the catalogue"});await q.fill("Unavailable Orchard");await cp.getByRole("heading",{name:unavailable.name,exact:true}).waitFor();assert.equal(await cp.getByRole("button",{name:"Add QA Unavailable Orchard Oil 1 L to basket"}).isDisabled(),true);await cp.getByRole("button",{name:"Quick view "+unavailable.name}).first().click();const dialog=cp.getByRole("dialog");assert.equal(await dialog.getByRole("button",{name:"Out of stock",exact:true}).isDisabled(),true);assert.equal(await dialog.getByRole("button",{name:/Monthly sub/}).isDisabled(),true);await dialog.getByRole("button",{name:"Close",exact:true}).click();await cp.getByRole("checkbox",{name:"In stock only"}).check();await cp.getByText("No products match these filters",{exact:true}).waitFor();await cp.getByRole("button",{name:"Clear filters"}).click();const desktop=await context(false);try{await desktop.page.goto(base);const header=desktop.page.getByRole("searchbox",{name:"Search products",exact:true});await header.fill("Unavailable Orchard");await header.press("Enter");await desktop.page.getByRole("dialog").getByRole("heading",{name:unavailable.name,exact:true}).waitFor();await desktop.page.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();}finally{await desktop.ctx.close();}}finally{await db.product.delete({where:{id:unavailable.id}});}},cp);
 await step("M11.11-B category discovery, pack price filters and navigation persistence",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base);await b.getByRole("group",{name:"Filter products by category"}).getByRole("button",{name:/Shop all products/}).waitFor();await b.getByRole("button",{name:"Price, pack & source filters"}).click();await b.getByLabel("Minimum pack price (₹)").fill("101");await b.getByText("No products match these filters",{exact:true}).waitFor();await b.getByRole("button",{name:"Clear filters"}).click();await b.getByRole("searchbox",{name:"Search the catalogue"}).fill("Browser QA Groundnut");await b.getByRole("button",{name:"Compact view"}).click();assert.equal(await b.evaluate(()=>JSON.parse(sessionStorage.getItem("dhara-browse-preferences-v1")).query),"Browser QA Groundnut");await Promise.all([b.waitForURL(base+"/products/"+product.slug),b.locator("#shop").getByRole("link",{name:"Browser QA Groundnut Oil",exact:true}).click()]);await b.getByRole("heading",{name:product.name,exact:true}).waitFor();await b.goBack();await b.waitForURL(base+"/");await b.waitForFunction(()=>document.querySelector('#shop input[type="search"]')?.value==="Browser QA Groundnut");assert.equal(await b.getByRole("button",{name:"Compact view"}).getAttribute("aria-pressed"),"true");await b.getByRole("button",{name:"Clear filters"}).click();await b.getByRole("button",{name:"Grid view"}).click();await fit(b);await shot(b,"storefront-B-discovery");}finally{await desktop.ctx.close();}},cp);
 await step("F01 mobile search direct purchase and explicit shareable catalogue filters",async()=>{
 const client=await context(true);
 try{
  const b=client.page;await b.setViewportSize({width:390,height:844});await b.goto(base);
  await b.getByRole("button",{name:"Mobile search",exact:true}).click();
  const search=b.getByRole("searchbox",{name:"Search products",exact:true});await search.fill("groundnt");
  const panel=b.locator('[data-search-expanded="true"]');const bounds=await panel.boundingBox();assert.ok(bounds&&bounds.width>=388&&bounds.height>=840,"Full-screen mobile search");
  await search.press("Enter");const quick=b.getByRole("dialog",{name:product.name,exact:true});await quick.waitFor();
  const assistance=quick.getByRole("region",{name:"Delivery and product enquiries"});await assistance.getByLabel("Delivery PIN code").fill("100001");await assistance.getByRole("button",{name:"Check delivery",exact:true}).click();await assistance.getByText("Delivery is not currently available for this PIN code.",{exact:true}).waitFor();await assistance.getByLabel("Delivery PIN code").fill("500001");await assistance.getByRole("button",{name:"Check delivery",exact:true}).click();await assistance.getByText("PIN code eligible for delivery under our current policy. Final stock and charges are confirmed at checkout; courier coverage is confirmed before dispatch.",{exact:true}).waitFor();assert.ok(decodeURIComponent(await assistance.getByRole("link",{name:"Enquire about this product"}).getAttribute("href")).includes(product.name+" — 1 L"));await quick.getByRole("button",{name:"Close",exact:true}).click();await quick.waitFor({state:"hidden"});
  await search.focus();await search.fill("groundnt");
  await b.getByRole("button",{name:"Add search pack: 1 L of "+product.name,exact:true}).click();
  const basket=b.getByRole("dialog",{name:"Your basket",exact:true});await basket.waitFor();await basket.getByText("1 item(s) from the harvest",{exact:true}).waitFor();await basket.getByRole("button",{name:"Close",exact:true}).click();await basket.waitFor({state:"hidden"});
  await b.getByRole("link",{name:"Mobile shop",exact:true}).click();
  await b.getByRole("button",{name:"Price, pack & source filters",exact:true}).click();
  const filters=b.getByRole("dialog",{name:"Catalogue filters",exact:true});await filters.getByRole("combobox",{name:"Pack size",exact:true}).selectOption({label:"1 L"});await filters.getByRole("button",{name:"Show 1 products",exact:true}).click();await filters.waitFor({state:"hidden"});
  await b.getByRole("searchbox",{name:"Search the catalogue",exact:true}).fill("groundnt");
  await b.getByRole("button",{name:"Share catalogue filters",exact:true}).click();
  const shared=await b.getByLabel("Share link (excludes search text)",{exact:true}).inputValue();const url=new URL(shared);assert.equal(url.searchParams.get("pack"),"1 L");assert.equal(url.searchParams.has("query"),false);
  await b.goto(shared);await b.locator("#shop").getByRole("button",{name:"Remove filter Pack: 1 L",exact:true}).waitFor();assert.equal(await b.getByRole("searchbox",{name:"Search the catalogue",exact:true}).inputValue(),"");
  await fit(b);
 }finally{await client.ctx.close();}
 },cp);
 await step("M11.11-C shared product actions, wishlist, comparison and card quantities",async()=>{
  const client=await context(false);
  const second=await db.product.create({data:{name:"QA Compare Pantry Pack",slug:"qa-compare-pantry-pack",category:"pantry",image:"/logo.png",packs:JSON.stringify([{id:"one",label:"500 g",sub:"500g",price:240,perUnit:"480/kg"}])}});
  try{
   const b=client.page;await customerLogin(b,other);await b.emulateMedia({reducedMotion:"reduce"});
   const card=b.locator("#shop article").filter({has:b.getByRole("heading",{name:product.name,exact:true})});
   const secondCard=b.locator("#shop article").filter({has:b.getByRole("heading",{name:second.name,exact:true})});
   await card.getByRole("button",{name:"Save to wishlist: "+product.name,exact:true}).click();
   await card.getByRole("button",{name:"Remove from wishlist: "+product.name,exact:true}).waitFor();
   assert.equal(await db.wishlistItem.count({where:{userId:other.id,productId:product.id}}),1);
   await card.getByRole("button",{name:"Quick view "+product.name,exact:true}).click();
   const quick=b.getByRole("dialog",{name:product.name,exact:true});await quick.waitFor();
   await quick.getByRole("button",{name:"Remove from wishlist: "+product.name,exact:true}).click();
   await quick.getByRole("button",{name:"Save to wishlist: "+product.name,exact:true}).waitFor();
   await quick.getByRole("button",{name:"Close",exact:true}).click();await quick.waitFor({state:"hidden"});
   await card.getByRole("button",{name:"Save to wishlist: "+product.name,exact:true}).waitFor();
   assert.equal(await db.wishlistItem.count({where:{userId:other.id,productId:product.id}}),0);
   await card.getByRole("button",{name:"Compare: "+product.name,exact:true}).click();
   await secondCard.getByRole("button",{name:"Compare: "+second.name,exact:true}).click();
   await b.getByRole("button",{name:"View comparison (2)",exact:true}).click();
   const compare=b.getByRole("dialog",{name:"Compare selected products",exact:true});await compare.waitFor();
   assert.equal(await compare.locator("article").count(),2);
   await compare.getByText("Unavailable",{exact:false}).waitFor();
   await compare.getByRole("button",{name:"Remove "+second.name+" from comparison",exact:true}).click();
   await compare.getByText("Select at least two products to compare.",{exact:true}).waitFor();
   await compare.getByRole("button",{name:"Clear comparison",exact:true}).click();await compare.waitFor({state:"hidden"});
   await card.getByRole("button",{name:"Increase quantity",exact:true}).click();
   await card.getByRole("button",{name:"Add "+product.name+" 1 L to basket",exact:true}).click();
   await b.getByRole("button",{name:/Open basket/}).click();
   const basket=b.getByRole("dialog",{name:"Your basket",exact:true});
   await basket.getByText("2 item(s) from the harvest",{exact:true}).waitFor();
   await basket.getByRole("link",{name:product.name,exact:true}).click();
   await b.waitForURL("**/products/"+product.slug+"?pack=p1");
   await b.getByRole("button",{name:"Save to wishlist: "+product.name,exact:true}).waitFor();
   await b.setViewportSize({width:390,height:844});await fit(b);
  }finally{await client.ctx.close();await db.wishlistItem.deleteMany({where:{userId:other.id,productId:product.id}});await db.product.delete({where:{id:second.id}});}
 },cp);
 await step("M11.11-C product detail gallery and in-place quantity-aware basket",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base+"/products/"+product.slug+"?pack=p1");await b.getByRole("heading",{name:product.name,exact:true}).waitFor();await b.getByRole("button",{name:"Enlarge product image"}).click();const zoom=b.getByRole("dialog");await zoom.getByRole("img",{name:product.name+" — image 1",exact:true}).waitFor();await zoom.getByRole("button",{name:"Close",exact:true}).click();await b.getByRole("button",{name:"Increase quantity",exact:true}).click();await b.getByRole("button",{name:"Add Browser QA Groundnut Oil 1 L to basket"}).click();await b.getByRole("heading",{name:"Your basket",exact:true}).waitFor();assert.ok(b.url().includes("/products/"+product.slug));await b.getByText("2 item(s) from the harvest",{exact:true}).waitFor();await b.getByRole("button",{name:"Close",exact:true}).click();await b.setViewportSize({width:390,height:844});await fit(b);await shot(b,"storefront-C-product-detail");const s=b.getByRole("searchbox",{name:"Search products",exact:true});await s.fill("Browser QA Groundnut");await s.press("Enter");const quick=b.getByRole("dialog");await quick.getByRole("heading",{name:product.name,exact:true}).waitFor();assert.ok(await quick.getByRole("link",{name:"View full product details"}).isVisible());await quick.getByRole("button",{name:"Close",exact:true}).click();}finally{await desktop.ctx.close();}},cp);
 await step("M11.11-D stale basket price and quantity review",async()=>{const desktop=await context(false);try{const b=desktop.page;await b.goto(base);await b.getByRole("button",{name:"Add Browser QA Groundnut Oil 1 L to basket"}).click();await b.evaluate(()=>{const raw=localStorage.getItem("dhara-cart"),saved=JSON.parse(raw);saved.state.items[0].unitPrice=1;localStorage.setItem("dhara-cart",JSON.stringify(saved));});await b.reload();await b.getByRole("button",{name:/Open basket/}).click();const d=b.getByRole("dialog");await d.getByRole("button",{name:"Accept current price"}).waitFor();assert.ok(await d.getByRole("button",{name:"Checkout",exact:true}).isDisabled());await d.getByRole("button",{name:"Accept current price"}).click();await d.getByText("Prices and stock checked · final validation at checkout",{exact:true}).waitFor();assert.ok(await d.getByRole("button",{name:"Checkout",exact:true}).isEnabled());await shot(b,"storefront-D-basket");}finally{await desktop.ctx.close();}},cp);
 await step("13-COD checkout through storefront UI",async()=>{const settingsPath=base+"/api/admin/settings",previous=(await p.request.get(settingsPath).then(r=>r.json())).settings.deliveryPinPrefixes;try{await cp.goto(base);assert.ok((await cp.request.get(base+"/sitemap.xml").then(r=>r.text())).includes("/products/"+product.slug));assert.equal((await cp.request.get(base+"/api/store/checkout-config").then(r=>r.json())).onlineMode,"off");await cp.getByRole("button",{name:"Add Browser QA Groundnut Oil 1 L to basket"}).click();await cp.getByRole("button",{name:/Open basket/}).click();await cp.getByRole("button",{name:"Checkout",exact:true}).click();const d=cp.getByRole("dialog");await d.getByPlaceholder("Sita Devi").fill("QA customer");await d.getByPlaceholder("9876543210").fill("9999999999");await d.getByPlaceholder("House / street / locality").fill("QA checkout address");await d.getByPlaceholder("Bengaluru").fill("Hyderabad");await d.getByPlaceholder("560001").fill("100001");await d.getByText("Delivery is not available for this PIN code",{exact:true}).waitFor();assert.ok(await d.getByRole("button",{name:/Place order/}).isDisabled());assert.equal((await p.request.patch(settingsPath,{data:{deliveryPinPrefixes:"ALL_INDIA"}})).status(),200);await d.getByPlaceholder("Bengaluru").fill("Bengaluru");await cp.route(url=>url.origin===base&&url.pathname==="/api/store/delivery-check"&&url.searchParams.get("pin")==="560001",route=>route.abort(),{times:1});await d.getByPlaceholder("560001").fill("560001");await d.getByRole("button",{name:"Retry delivery check",exact:true}).click();await d.getByText("PIN code eligible under our delivery policy; courier coverage confirmed before dispatch.",{exact:true}).waitFor();assert.equal(await d.getByPlaceholder("House / street / locality").inputValue(),"QA checkout address");assert.equal(await d.getByText("Pay online now",{exact:true}).count(),0);await d.getByRole("button",{name:/Place order/}).click();await d.getByText("Thank you!",{exact:true}).waitFor();const row=await db.order.findFirstOrThrow({where:{userId:buyer.id,address:"QA checkout address"}});assert.equal(row.paymentMethod,"cod");assert.equal(row.pincode,"560001");assert.equal(row.subtotal,100.17);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,19);await shot(cp,"customer-checkout-success");}finally{assert.equal((await p.request.patch(settingsPath,{data:{deliveryPinPrefixes:previous}})).status(),200);}},cp);
 await step("14-confirm delivered from UI",async()=>{await go(p,"Orders");await p.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByLabel("Delivery confirmation (courier evidence reference)").fill("QA delivered receipt");await d.getByRole("button",{name:"Confirm delivered"}).click();await d.waitFor({state:"hidden"});assert.equal((await db.order.findUniqueOrThrow({where:{id:packing.id}})).status,"delivered");},p);
 for(const u of [ops,finance,support]){const c=await context();await step("15-role-"+u.role,async()=>{await loginStaff(c.page,u);const dashboard=await c.page.request.get(base+"/api/admin/stats").then(r=>r.json());assert.equal(dashboard.margin!==null,u.role==="FINANCE");await verifyPermissionRoutes(c.page,u.role);await nav(c.page).getByLabel("Find workspace",{exact:true}).fill("Employees & access");assert.equal(await nav(c.page).getByRole("button",{name:"Employees & access",exact:true}).count(),0);await nav(c.page).getByLabel("Find workspace",{exact:true}).clear();assert.equal((await c.page.request.get(base+"/api/admin/users")).status(),403);const financeRole=u.role==="FINANCE";if(u.role==="OPERATIONS"){const pricing=base+"/api/admin/catalogue-prices";assert.equal((await c.page.request.get(pricing+"?view=history").then(r=>r.json())).canApprove,false);assert.equal((await c.page.request.post(pricing,{data:{action:"approve",id:randomUUID()}})).status(),403);}await nav(c.page).getByLabel("Find workspace",{exact:true}).fill("Finance & profitability");assert.equal(await nav(c.page).getByRole("button",{name:"Finance & profitability",exact:true}).count(),financeRole?1:0);await nav(c.page).getByLabel("Find workspace",{exact:true}).clear();await go(c.page,financeRole?"Finance & profitability":"Orders");await fit(c.page);await shot(c.page,"role-"+u.role);},c.page);await c.ctx.close();}
 await step("ADM09 read-only staff controls and manager positive controls",async()=>{
  for(const [user,checks] of [[finance,[["Product catalogue","New product",false],["Inventory & batches","New batch",false],["Store settings","Save settings",false]]],[support,[["Product catalogue","New product",false],["Inventory & batches","New batch",false],["Coupons & offers","New coupon",false],["Store settings","Save settings",false]]],[ops,[["Product catalogue","New product",true],["Inventory & batches","New batch",true],["Coupons & offers","New coupon",true],["Store settings","Save settings",false]]]]){
   const c=await context();try{await loginStaff(c.page,await actor(user.role,"-adm09"));for(const [workspace,control,allowed] of checks){await go(c.page,workspace);if(allowed)await c.page.getByRole("button",{name:control,exact:true}).waitFor();else{assert.equal(await c.page.getByRole("button",{name:control,exact:true}).count(),0,workspace+" "+user.role);if(workspace==="Product catalogue"){await c.page.getByText(product.name,{exact:true}).waitFor();assert.equal(await c.page.getByRole("button",{name:"Edit "+product.name,exact:true}).count(),0);}if(workspace==="Inventory & batches"){await c.page.getByText(batch.batchCode,{exact:true}).waitFor();assert.equal(await c.page.getByRole("button",{name:"Increase "+batch.batchCode+" quantity",exact:true}).count(),0);}}}await shot(c.page,"admin-readonly-"+user.role);}finally{await c.ctx.close();}
  }
 },p);
 await step("ADM02 actual product and inventory forms persist across reload",async()=>{
  await go(p,"Product catalogue");
  await p.getByRole("button",{name:"New product",exact:true}).click();
  let d=p.getByRole("dialog");
  const editorRect=await d.boundingBox();assert.ok(editorRect&&editorRect.width>=950,"Desktop product editor must use the available width");
  assert.ok(await d.getByRole("img",{name:"Current product photograph"}).isVisible());
  assert.equal(await d.getByRole("textbox",{name:"Image path",exact:true}).count(),0);
  const saveRect=await d.getByRole("button",{name:"Create product",exact:true}).boundingBox();assert.ok(saveRect&&saveRect.y+saveRect.height<=1000,"Save action must be visible on desktop");
  await d.getByLabel("Product name",{exact:true}).fill("QA Admin form oil");
  await d.getByLabel("Selling price",{exact:true}).fill("125.50");
  await d.getByLabel("MRP",{exact:true}).fill("100");
  await d.getByLabel("Cost per pack (₹)",{exact:true}).fill("75.25");
  await d.getByRole("button",{name:"Create product",exact:true}).click();
  await d.getByRole("alert").waitFor();
  await d.getByLabel("MRP",{exact:true}).fill("150");
  const create=p.waitForResponse(r=>r.url().endsWith("/api/admin/products")&&r.request().method()==="POST");
  await d.getByRole("button",{name:"Create product",exact:true}).click();
  const result=await create;assert.equal(result.status(),201,await result.text());
  await d.waitFor({state:"hidden"});
  const prod=await db.product.findUniqueOrThrow({where:{slug:"qa-admin-form-oil"}});
  assert.equal((await db.productPackCost.findUniqueOrThrow({where:{productId_packId:{productId:prod.id,packId:"1l"}}})).unitCostPaise,7525);
  await p.reload();await go(p,"Product catalogue");
  await p.getByRole("button",{name:"Edit QA Admin form oil",exact:true}).click();d=p.getByRole("dialog");
  assert.equal(await d.getByLabel("Cost per pack (₹)",{exact:true}).inputValue(),"75.25");
  await d.getByLabel("Selling price",{exact:true}).fill("130.25");
  const patch=p.waitForResponse(r=>r.url().endsWith("/api/admin/products/"+prod.id)&&r.request().method()==="PATCH");
  await d.getByRole("button",{name:"Save product",exact:true}).click();const edited=await patch;assert.equal(edited.status(),200,await edited.text());await d.waitFor({state:"hidden"});
  assert.equal(JSON.parse((await db.product.findUniqueOrThrow({where:{id:prod.id}})).packs)[0].price,130.25);
  await go(p,"Inventory & batches");await p.getByRole("button",{name:"New batch",exact:true}).click();d=p.getByRole("dialog");
  await d.getByRole("combobox",{name:"Product",exact:true}).click();await p.getByRole("option",{name:"QA Admin form oil",exact:true}).click();
  await d.getByRole("combobox",{name:"Pack",exact:true}).click();await p.getByRole("option",{name:"1 Litre",exact:true}).click();
  await d.getByLabel("Batch code",{exact:true}).fill("QA-ADMIN-FORM-LOT");await d.getByLabel("Online stock quantity",{exact:true}).fill("12");
  await d.getByRole("button",{name:"Create batch",exact:true}).click();await d.getByRole("alert").waitFor();
  const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  await d.getByLabel("Manufacturing date",{exact:true}).fill(day(-5));await d.getByLabel("Best before",{exact:true}).fill(day(90));
  const save=p.waitForResponse(r=>r.url().endsWith("/api/admin/batches")&&r.request().method()==="POST");
  await d.getByRole("button",{name:"Create batch",exact:true}).click();const stock=await save;assert.equal(stock.status(),201,await stock.text());await d.waitFor({state:"hidden"});
  await p.reload();await go(p,"Inventory & batches");await p.getByText("QA-ADMIN-FORM-LOT",{exact:true}).waitFor();
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{batchCode:"QA-ADMIN-FORM-LOT"}})).qty,12);await shot(p,"admin-real-stock-save");
  await go(p,"Product catalogue");await p.getByRole("button",{name:"Edit QA Admin form oil",exact:true}).click();await shot(p,"admin-product-editor-desktop");await p.keyboard.press("Escape");await p.getByRole("dialog").waitFor({state:"hidden"});
 },p);
 await step("ADM02 actual stock adjustment, quarantine and reactivation",async()=>{
  const lot=await db.productBatch.findUniqueOrThrow({where:{batchCode:"QA-ADMIN-FORM-LOT"}});
  await go(p,"Inventory & batches");const row=()=>p.getByRole("row").filter({has:p.getByText(lot.batchCode,{exact:true})});
  await row().getByRole("button",{name:"Increase "+lot.batchCode+" quantity",exact:true}).click();
  let d=p.getByRole("dialog");await d.getByLabel("Quantity change",{exact:true}).fill("3");await d.getByLabel("Stock count evidence").fill("QA physical count 15 packs");
  let saved=p.waitForResponse(r=>r.url().endsWith("/api/admin/batches")&&r.request().method()==="PATCH");
  await d.getByRole("button",{name:"Save adjustment",exact:true}).click();assert.equal((await saved).status(),200);await d.waitFor({state:"hidden"});
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,15);
  await row().getByRole("button",{name:"Decrease "+lot.batchCode+" quantity",exact:true}).click();d=p.getByRole("dialog");
  await d.getByLabel("Quantity change",{exact:true}).fill("-2");await d.getByLabel("Adjustment reason",{exact:true}).selectOption("damage");await d.getByLabel("Stock count evidence").fill("QA two damaged packs");
  saved=p.waitForResponse(r=>r.url().endsWith("/api/admin/batches")&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Save adjustment"}).click();assert.equal((await saved).status(),200);await d.waitFor({state:"hidden"});assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,13);
  assert.equal((await p.request.patch(base+"/api/admin/batches",{data:{batchId:lot.id,action:"adjust",delta:1,reason:"count_correction",note:"QA stale form",expectedQty:12}})).status(),409);
  for(const [label,state] of [["Quarantine","quarantined"],["Reactivate","active"]]){
   p.once("dialog",x=>x.accept());saved=p.waitForResponse(r=>r.url().endsWith("/api/admin/batches")&&r.request().method()==="PATCH");
   await row().getByRole("button",{name:label,exact:true}).click();assert.equal((await saved).status(),200);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).status,state);
  }
  await p.reload();await go(p,"Inventory & batches");await row().waitFor();assert.equal((await db.stockMovement.findMany({where:{batchId:lot.id}})).reduce((n,m)=>n+m.delta,0),13);
  await shot(p,"adm02-online-stock-adjusted");
 },p);
 await step("ADM02 actual photo upload, gallery persistence and product visibility",async()=>{
  const prod=await db.product.findUniqueOrThrow({where:{slug:"qa-admin-form-oil"}});
  await go(p,"Product catalogue");await p.getByRole("button",{name:"Edit QA Admin form oil",exact:true}).click();let d=p.getByRole("dialog");
  const sharp=(await import("sharp")).default;
  for(const [label,color] of [["Upload product photograph","#d4b070"],["Upload additional product image","#47764c"]]){
   const buffer=await sharp({create:{width:64,height:64,channels:3,background:color}}).png().toBuffer();
   const upload=p.waitForResponse(r=>r.url().endsWith("/api/admin/catalogue-media")&&r.request().method()==="POST");
   await d.getByLabel(label,{exact:true}).setInputFiles({name:"qa-product.png",mimeType:"image/png",buffer});assert.equal((await upload).status(),201);
   await d.getByRole("button",{name:"Save product",exact:true}).waitFor();
   await p.waitForFunction(()=>!document.querySelector('[role=dialog]')?.textContent.includes("Uploading…"));
  }
  await d.getByRole("img",{name:"Gallery image 1",exact:true}).waitFor();
  const save=p.waitForResponse(r=>r.url().endsWith("/api/admin/products/"+prod.id)&&r.request().method()==="PATCH");
  await d.getByRole("button",{name:"Save product",exact:true}).click();assert.equal((await save).status(),200);await d.waitFor({state:"hidden"});
  const saved=await db.product.findUniqueOrThrow({where:{id:prod.id}});assert.ok(saved.image.startsWith("/api/catalogue-media/"));assert.equal(saved.gallery.length,1);
  assert.equal((await p.request.get(base+saved.image)).status(),200);assert.equal((await cp.request.get(base+saved.image)).status(),404);
  const show=p.waitForResponse(r=>r.url().endsWith("/api/admin/products/"+prod.id)&&r.request().method()==="PATCH");await p.getByRole("button",{name:"Show QA Admin form oil",exact:true}).click();assert.equal((await show).status(),200);
  assert.equal((await cp.request.get(base+saved.image)).status(),200);
  const hide=p.waitForResponse(r=>r.url().endsWith("/api/admin/products/"+prod.id)&&r.request().method()==="PATCH");await p.getByRole("button",{name:"Hide QA Admin form oil",exact:true}).click();assert.equal((await hide).status(),200);assert.equal((await cp.request.get(base+saved.image)).status(),404);
  await p.reload();await go(p,"Product catalogue");await p.getByRole("button",{name:"Edit QA Admin form oil",exact:true}).click();d=p.getByRole("dialog");await d.getByRole("img",{name:"Gallery image 1",exact:true}).waitFor();assert.equal(await d.getByRole("img",{name:"Current product photograph"}).getAttribute("src"),saved.image);await shot(p,"adm02-gallery-persisted");await p.keyboard.press("Escape");
 },p);
 await step("ADM02 stale product editor, category lifecycle and protected deletion",async()=>{
  const prod=await db.product.findUniqueOrThrow({where:{slug:"qa-admin-form-oil"}}),url=base+"/api/admin/products/"+prod.id;
  await go(p,"Product catalogue");await p.getByRole("button",{name:"Edit QA Admin form oil",exact:true}).click();let d=p.getByRole("dialog");
  const edited=await p.request.patch(url,{data:{tagline:"QA concurrent update"}});assert.equal(edited.status(),200);
  await d.getByLabel("Selling price",{exact:true}).fill("140.25");const stale=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Save product",exact:true}).click();assert.equal((await stale).status(),409);await d.getByRole("alert").getByText(/Product changed/).waitFor();await p.keyboard.press("Escape");
  const unchanged=await db.product.findUniqueOrThrow({where:{id:prod.id}});assert.equal(JSON.parse(unchanged.packs)[0].price,130.25);assert.equal(unchanged.tagline,"QA concurrent update");
  await go(p,"Categories & catalogue import");
  await p.getByLabel("Stable category key").fill("qa-adm02-category");await p.getByLabel("Display label").fill("QA ADM02 category");await p.getByLabel("Description",{exact:true}).fill("QA category form");
  const category=p.waitForResponse(r=>r.url().endsWith("/api/admin/product-categories")&&r.request().method()==="POST");await p.getByRole("button",{name:"Save category",exact:true}).click();assert.equal((await category).status(),201);
  await p.getByText("QA ADM02 category",{exact:true}).waitFor();const cat=await db.productCategory.findUniqueOrThrow({where:{key:"qa-adm02-category"}});assert.equal(cat.active,true);
  await p.getByText("QA ADM02 category",{exact:true}).locator("../..").getByRole("button",{name:"Edit category",exact:true}).click();
  await p.getByLabel("Display label").fill("QA ADM02 category revised");await p.getByLabel("Active category",{exact:true}).uncheck();
  const archive=p.waitForResponse(r=>r.url().endsWith("/api/admin/product-categories")&&r.request().method()==="POST");await p.getByRole("button",{name:"Save category",exact:true}).click();assert.equal((await archive).status(),200);
  const archived=await db.productCategory.findUniqueOrThrow({where:{key:cat.key}});assert.equal(archived.active,false);assert.equal(archived.label,"QA ADM02 category revised");
  await go(p,"Product catalogue");
  p.once("dialog",x=>x.accept());const deletion=p.waitForResponse(r=>r.url()===url&&r.request().method()==="DELETE");await p.getByRole("button",{name:"Delete QA Admin form oil",exact:true}).click();const removed=await deletion;assert.equal(removed.status(),200);assert.equal((await removed.json()).deactivated,true);assert.equal((await db.product.findUniqueOrThrow({where:{id:prod.id}})).isActive,false);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{batchCode:"QA-ADMIN-FORM-LOT"}})).qty,13);
  const free=await db.product.create({data:{name:"QA disposable draft",slug:"qa-disposable-draft",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100}]),isActive:false}});
  await p.reload();await go(p,"Product catalogue");p.once("dialog",x=>x.accept());const del=p.waitForResponse(r=>r.url().endsWith("/api/admin/products/"+free.id)&&r.request().method()==="DELETE");await p.getByRole("button",{name:"Delete QA disposable draft",exact:true}).click();assert.equal((await del).status(),200);assert.equal(await db.product.findUnique({where:{id:free.id}}),null);
 },p);
 await step("ADM02 interrupted stock save, threshold-to-dashboard and recall protection",async()=>{
  const lot=await db.productBatch.findUniqueOrThrow({where:{batchCode:"QA-ADMIN-FORM-LOT"}}),prod=await db.product.findUniqueOrThrow({where:{id:lot.productId}}),root=base+"/api/admin/batches",stats=()=>p.request.get(base+"/api/admin/stats").then(r=>r.json());
  await go(p,"Inventory & batches");const row=()=>p.getByRole("row").filter({has:p.getByText(lot.batchCode,{exact:true})});
  await row().getByRole("button",{name:"Increase "+lot.batchCode+" quantity",exact:true}).click();
  let d=p.getByRole("dialog");await d.getByLabel("Stock count evidence").fill("QA interrupted physical count");
  await p.route("**/api/admin/batches",route=>route.abort(),{times:1});await d.getByRole("button",{name:"Save adjustment",exact:true}).click();
  await d.getByRole("alert").getByText(/Connection interrupted/).waitFor();assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,13);
  await d.getByRole("button",{name:"Cancel",exact:true}).click();await d.waitFor({state:"hidden"});
  const original=await stats();
  assert.equal((await p.request.patch(base+"/api/admin/products/"+prod.id,{data:{isActive:true}})).status(),200);
  try{
   const published=await stats();assert.equal(published.stock.sellable,original.stock.sellable+13);
   await go(p,"Inventory intelligence");const pack=p.getByRole("row").filter({has:p.getByText("QA Admin form oil · 1 Litre",{exact:true})});
   await pack.getByRole("button",{name:"Set threshold",exact:true}).click();d=p.getByRole("dialog");await d.getByLabel("Minimum available units").fill("13");
   const response=p.waitForResponse(r=>r.url().endsWith("/api/admin/inventory-intelligence")&&r.request().method()==="POST");await d.getByRole("button",{name:"Save threshold",exact:true}).click();assert.equal((await response).status(),200);await d.waitFor({state:"hidden"});
   assert.equal((await db.reorderRule.findUniqueOrThrow({where:{productId_packId:{productId:prod.id,packId:lot.packId}}})).minimum,13);
   assert.equal((await stats()).kpis.lowStockSkus,published.kpis.lowStockSkus+1);
   await go(p,"Overview");await p.getByRole("button",{name:/^Low-stock packs · current/}).click();await p.getByText("QA Admin form oil · 1 Litre",{exact:true}).waitFor();
   await go(p,"Inventory & batches");await row().getByRole("button",{name:"Recall",exact:true}).click();d=p.getByRole("dialog");
   assert.ok(await d.getByRole("button",{name:"Recall batch",exact:true}).isDisabled());
   await d.getByLabel("Reason / note (kept on the batch)",{exact:true}).fill("QA traceability recall");
   const recall=p.waitForResponse(r=>r.url()===root&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Recall batch",exact:true}).click();assert.equal((await recall).status(),200);await d.waitFor({state:"hidden"});
   assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).status,"recalled");
   assert.equal((await stats()).stock.sellable,published.stock.sellable-13);
   assert.equal((await p.request.patch(root,{data:{batchId:lot.id,action:"reactivate"}})).status(),409);
   assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,13);
   await shot(p,"adm02-recalled-stock");
  }finally{assert.equal((await p.request.patch(base+"/api/admin/products/"+prod.id,{data:{isActive:false}})).status(),200);}
 },p);
 await step("ADM03 read-only order permissions and dispatched tracking lock",async()=>{
  const c=await context();try{await loginStaff(c.page,await actor("FINANCE","-adm03"));await go(c.page,"Orders");await c.page.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=c.page.getByRole("dialog");await d.getByText("Read-only order access.",{exact:true}).waitFor();assert.equal(await d.getByRole("button",{name:"Cancel order",exact:true}).count(),0);assert.equal(await d.getByRole("link",{name:"A4 address label",exact:true}).count(),0);assert.equal(await d.getByRole("button",{name:"Save tracking & notify buyer",exact:true}).count(),0);assert.equal((await c.page.request.patch(base+"/api/admin/orders/"+packing.id,{data:{notes:"unauthorised"}})).status(),403);}finally{await c.ctx.close();}
  await go(p,"Orders");await p.getByRole("button",{name:packing.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByText(/Tracking is read-only/).waitFor();assert.equal(await d.getByRole("button",{name:"Cancel order",exact:true}).count(),0);assert.equal(await d.getByRole("button",{name:"Save tracking & notify buyer",exact:true}).count(),0);
  assert.equal((await p.request.patch(base+"/api/admin/orders/"+packing.id,{data:{trackingNumber:"QA-LOCKED"}})).status(),409);await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
 },p);
 await step("16-admin mobile navigation",async()=>{await p.setViewportSize({width:390,height:844});await p.getByRole("button",{name:"Open navigation"}).click();await nav(p).getByLabel("Find workspace",{exact:true}).fill("Overview");await nav(p).getByRole("button",{name:"Overview",exact:true}).click();await p.getByText("Reporting period",{exact:true}).waitFor();await fit(p);await shot(p,"admin-mobile");},p);
 await step("16a-live product CRUD and fresh storefront SEO",async()=>{const api=p.request;const created=await api.post(base+"/api/admin/products",{data:{name:"QA new product",slug:"qa-new-product",category:"oils",packs:[{id:"p1",label:"1 L",price:125.17}]}});assert.equal(created.status(),201);const product=(await created.json()).product;const path=base+"/api/admin/products/"+product.id;assert.equal((await api.get(path)).status(),200);const listing=await api.get(base+"/api/admin/products?q=QA%20NEW%20PRODUCT");assert.equal(listing.status(),200);const listed=(await listing.json()).products.find(p=>p.id===product.id);assert.equal(listed.stockByPack.p1,0);assert.equal((await api.get(base+"/api/admin/products?page=NaN")).status(),400);assert.equal((await api.get(base+"/api/admin/products?pageSize=1000")).status(),400);assert.equal((await api.get(base+"/products/"+product.slug)).status(),200);assert.ok((await api.get(base+"/sitemap.xml").then(r=>r.text())).includes("/products/"+product.slug));assert.equal((await api.patch(path,{data:{packs:[{id:"p1",label:"1 L",price:150.23}]}})).status(),200);assert.ok((await api.get(base+"/products/"+product.slug).then(r=>r.text())).includes("150.23"));assert.equal((await api.patch(path,{data:{isActive:false}})).status(),200);assert.equal((await api.get(base+"/products/"+product.slug)).status(),404);assert.ok(!(await api.get(base+"/sitemap.xml").then(r=>r.text())).includes("/products/"+product.slug));assert.equal((await api.delete(path)).status(),200);assert.equal((await api.get(path)).status(),404);},p);
 await step("16b-coupon CRUD validation and settings propagation",async()=>{const api=p.request,root=base+"/api/admin/coupons";const data={code:"QABROWSER",kind:"pct",value:10};assert.equal((await api.post(root,{data:{...data,value:101}})).status(),400);assert.equal((await api.post(root,{data:{...data,validFrom:"2026-02-30"}})).status(),400);const res=await api.post(root,{data});assert.equal(res.status(),201);const coupon=(await res.json()).coupon;assert.equal((await api.post(root,{data})).status(),409);assert.equal((await api.patch(root+"?id="+coupon.id,{data:{value:20}})).status(),200);assert.equal(await db.auditLog.count({where:{entityId:coupon.id,action:{in:["coupon.create","coupon.update"]}}}),2);assert.equal((await api.get(base+"/api/coupons?code=QABROWSER&subtotal=100.17").then(r=>r.json())).discount,20.03);assert.equal((await api.delete(root+"?id="+coupon.id)).status(),200);assert.equal((await api.get(base+"/api/coupons?code=QABROWSER&subtotal=100.17").then(r=>r.json())).valid,false);assert.equal((await api.patch(base+"/api/admin/settings",{data:{shippingFee:79,codEnabled:false}})).status(),200);const config=await api.get(base+"/api/store/checkout-config").then(r=>r.json());assert.equal(config.shippingFee,79);assert.equal(config.codEnabled,false);assert.equal((await api.patch(base+"/api/admin/settings",{data:{shippingFee:59,codEnabled:true}})).status(),200);},p);
 await step("16c-support case lifecycle and review moderation",async()=>{const ticket=await cp.request.post(base+"/api/support/tickets",{data:{subject:"QA order help",category:"delivery",orderNo:packing.orderNo,message:"Please check my sample delivery."}});assert.equal(ticket.status(),201);const {ticket:t}=await ticket.json();const root=base+"/api/admin/tickets";assert.equal((await p.request.patch(root,{data:{ticketNo:t.ticketNo,action:"assign"}})).status(),200);const fresh=(await p.request.get(root+"?ticket="+t.ticketNo).then(r=>r.json())).ticket;const edits=await Promise.all([p.request.patch(root,{data:{ticketNo:t.ticketNo,action:"priority",priority:"high",expectedUpdatedAt:fresh.updatedAt}}),p.request.patch(root,{data:{ticketNo:t.ticketNo,action:"priority",priority:"low",expectedUpdatedAt:fresh.updatedAt}})]);assert.deepEqual(edits.map(r=>r.status()).sort(),[200,409]);const mine=await p.request.get(root+"?assignment=mine&q="+encodeURIComponent(t.ticketNo.toLowerCase())).then(r=>r.json());assert.equal(mine.total,1);assert.ok(mine.queue.mine>=1);assert.equal((await p.request.get(root+"?page=NaN")).status(),400);assert.equal((await p.request.patch(root,{data:{ticketNo:t.ticketNo,action:"reply",message:"QA support reply"}})).status(),201);assert.equal((await p.request.patch(root,{data:{ticketNo:t.ticketNo,action:"status",status:"resolved"}})).status(),200);assert.equal(await db.auditLog.count({where:{entityId:t.id,action:{in:["ticket.assign","ticket.priority","ticket.reply","ticket.status"]}}}),4);assert.equal((await cp.request.post(base+"/api/support/tickets?ticket="+t.ticketNo,{data:{message:"QA closed reply"}})).status(),409);const rev=await cp.request.post(base+"/api/reviews",{data:{productId:product.id,rating:5,title:"QA purchase",body:"Quality check from real delivered fixture."}});assert.equal(rev.status(),201);const {review}=await rev.json();assert.equal(review.approved,false);assert.equal(review.verified,true);assert.equal((await cp.request.get(base+"/api/reviews?slug="+product.slug).then(r=>r.json())).reviews.length,0);assert.equal((await p.request.patch(base+"/api/admin/reviews/"+review.id,{data:{approved:true}})).status(),200);assert.equal((await cp.request.get(base+"/api/reviews?slug="+product.slug).then(r=>r.json())).reviews.length,1);assert.equal((await p.request.delete(base+"/api/admin/reviews/"+review.id)).status(),200);},cp);
 await step("16c2-GST document registration through structured UI",async()=>{await p.setViewportSize({width:1440,height:1000});assert.equal((await p.request.patch(base+"/api/admin/settings",{data:{gstin:"36AAAAA0000A1Z0"}})).status(),200);await go(p,"GST documents");await p.getByLabel("Order number",{exact:true}).fill(packing.orderNo);await p.getByRole("button",{name:"Look up order"}).click();await p.getByText("Recorded order value:",{exact:false}).waitFor();for(const [label,value] of [["External document number","QA/GST/001"],["Issue date",new Date(Date.now()+19800000).toISOString().slice(0,10)],["Supplier legal name","QA fixture supplier"],["Supplier GSTIN","36AAAAA0000A1Z0"],["Supplier address","QA fixture sender address"],["Place of supply (2-digit state code)","36"],["Accountant review reference","QA fixture review only"],["Description line 1","QA fixture merchandise"],["HSN line 1","1234"],["Taxable value (₹) line 1","100.17"]])await p.getByLabel(label,{exact:true}).fill(value);const submit=p.getByRole("button",{name:"Register verified document"});assert.equal(await submit.isEnabled(),false);await p.getByLabel("The document has already been issued externally.").check();await p.getByLabel("The accountant has confirmed applicable statutory requirements, including IRN where required.").check();assert.equal(await submit.isEnabled(),true);await shot(p,"gst-structured-entry");await submit.click();await p.getByText("Tax invoice · QA/GST/001",{exact:false}).waitFor();const doc=await db.taxDocument.findFirstOrThrow({where:{number:"QA/GST/001"}});assert.equal(doc.orderId,packing.id);await shot(p,"gst-registered");},p);
 await step("16d-address CRUD, ownership and concurrent default changes",async()=>{const root=base+"/api/account/addresses";const input={name:"QA customer",phone:"9999999999",line1:"QA address change",city:"Hyderabad",pincode:"500001",isDefault:true};const rs=await Promise.all([cp.request.post(root,{data:input}),cp.request.post(root,{data:{...input,label:"Office"}})]);assert.ok(rs.every(r=>r.status()===201));const list=await cp.request.get(root).then(r=>r.json());assert.equal(list.addresses.filter(a=>a.isDefault).length,1);const target=(await rs[0].json()).address;assert.equal((await p.request.patch(root+"/"+target.id,{data:{city:"Other"}})).status(),404);assert.equal((await cp.request.patch(root+"/"+target.id,{data:{city:"Secunderabad",isDefault:true}})).status(),200);assert.equal((await cp.request.get(root).then(r=>r.json())).addresses.filter(a=>a.isDefault).length,1);assert.equal((await cp.request.delete(root+"/"+target.id)).status(),200);assert.equal((await cp.request.get(root).then(r=>r.json())).addresses.filter(a=>a.isDefault).length,1);},cp);
 await step("16e-wishlist idempotency and removal",async()=>{const url=base+"/api/account/wishlist",data={productId:product.id};assert.equal((await cp.request.post(url,{data})).status(),201);assert.equal((await cp.request.post(url,{data})).status(),201);const saved=(await cp.request.get(url).then(r=>r.json())).items.filter(i=>i.product.id===product.id);assert.equal(saved.length,1);assert.ok(saved[0].product.packs.every(pk=>Number.isSafeInteger(pk.stock)&&pk.stock>=0));assert.equal((await cp.request.delete(url,{data})).status(),200);assert.equal((await cp.request.get(url).then(r=>r.json())).items.length,0);},cp);
 await step("16b-SEO metadata and staging protection",async()=>{const api=p.request;const robots=await api.get(base+"/robots.txt").then(r=>r.text());assert.match(robots,/Disallow: \/(?:\r?\n|$)/);for(const slug of ["privacy","terms","shipping","cancellation","refund","returns"]){const r=await api.get(base+"/policies/"+slug);assert.equal(r.status(),200);const html=await r.text();assert.ok(html.includes('rel="canonical" href="'+base+"/policies/"+slug+'"'));assert.ok(html.includes("noindex"));}const html=await api.get(base+"/products/"+product.slug).then(r=>r.text());assert.ok(html.includes("BreadcrumbList"));assert.ok(html.includes("twitter:card"));assert.ok(html.includes("noindex"));},p);
 await step("16c-merchant and search owner settings",async()=>{const api=p.request;assert.equal((await api.get(base+"/api/merchant-feed")).status(),404);assert.equal((await api.get(base+"/api/admin/merchant-feed")).status(),200);const old=(await (await api.get(base+"/api/admin/settings")).json()).settings;try{assert.equal((await api.patch(base+"/api/admin/settings",{data:{searchTitle:"QA verified search title",googleVerification:"qa_token_123"}})).status(),200);const html=await api.get(base+"/").then(r=>r.text());assert.ok(html.includes("QA verified search title"));assert.ok(html.includes("qa_token_123"));assert.equal((await api.patch(base+"/api/admin/settings",{data:{googleVerification:"<script>"}})).status(),400);const variant=await api.get(base+"/products/"+product.slug+"?pack=p1");assert.equal(variant.status(),200);assert.ok((await variant.text()).includes("Selected pack"));}finally{assert.equal((await api.patch(base+"/api/admin/settings",{data:{searchTitle:old.searchTitle??"",googleVerification:old.googleVerification??""}})).status(),200);}},p);
 await step("16f-public crawler and catalogue links",async()=>{const api=p.request;const sitemap=await api.get(base+"/sitemap.xml").then(r=>r.text());const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);assert.ok(urls.length>=8);assert.equal(new Set(urls).size,urls.length);for(const url of urls){assert.equal(new URL(url).origin,base);assert.ok(!/\/(admin|account|api|demo)(\/|$)/.test(new URL(url).pathname));assert.equal((await api.get(url)).status(),200);}assert.equal((await api.get(base+"/products/does-not-exist-qa")).status(),404);assert.equal((await api.get(base+"/products/"+product.slug+"?pack=invalid")).status(),404);await cp.goto(base);for(const href of await cp.locator('header a[href^="#"],footer a[href^="#"]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute("href")))){assert.ok(await cp.evaluate(id=>!!document.getElementById(id.slice(1)),href),"Missing anchor "+href);}assert.equal(await cp.locator('a[href*="919000000000"]').count(),0,"No placeholder contact links");assert.equal(await cp.locator('script[src*="googletagmanager"]').count(),0,"No analytics without consent");},cp);
 await step("16g-owner website content and scheduled promotion",async()=>{const api=p.request,root=base+"/api/admin/website-content";const old=(await api.get(root).then(r=>r.json())).content;try{assert.equal((await cp.request.get(root)).status(),401);assert.equal((await api.patch(root,{data:{...old,announcement:"QA store announcement",heroTitle:"QA owner headline",heroDescription:"QA owner description",campaignEnabled:false}})).status(),200);const html=await api.get(base+"/").then(r=>r.text());assert.ok(html.includes("QA owner headline"));assert.ok(html.includes("QA store announcement"));assert.equal((await api.patch(root,{data:{...old,campaignEnabled:true,campaignTitle:"Invalid",couponCode:"MISSING",start:"2026-02-30",end:"2026-12-31"}})).status(),400);}finally{assert.equal((await api.patch(root,{data:old})).status(),200);}},p);
 await step("16h-restricted coupon authority",async()=>{const root=base+"/api/admin/coupons",api=p.request;const res=await api.post(root,{data:{code:"QASCOPED",kind:"pct",value:10,eligibleProductId:product.id,eligibleCategory:product.category,perCustomerLimit:1}});assert.equal(res.status(),201);const c=(await res.json()).coupon;try{assert.equal((await api.get(base+"/api/coupons?code=QASCOPED&subtotal=100.17").then(r=>r.json())).valid,false);const payload={code:"QASCOPED",items:[{productId:product.id,packId:"p1",qty:1}]};assert.equal((await cp.request.post(base+"/api/coupons",{data:payload}).then(r=>r.json())).discount,10.02);assert.equal((await cp.request.post(base+"/api/coupons",{data:{...payload,items:[{productId:product.id,packId:"invalid",qty:1}]}})).status(),400);assert.equal((await api.patch(root+"?id="+c.id,{data:{audience:"first"}})).status(),200);assert.equal((await cp.request.post(base+"/api/coupons",{data:payload}).then(r=>r.json())).valid,false);}finally{assert.equal((await api.delete(root+"?id="+c.id)).status(),200);}},p);
 await step("16i-sales intelligence scoped reconciliation and export",async()=>{const api=p.request,day=new Date(Date.now()+19800000).toISOString().slice(0,10),root=base+"/api/admin/sales-intelligence?from="+day+"&to="+day;assert.equal((await cp.request.get(root)).status(),401);const r=await api.get(root+"&source=website");assert.equal(r.status(),200);const d=await r.json();const start=new Date(day+"T00:00:00+05:30"),end=new Date(+start+86400000);const expected=await db.order.findMany({where:{source:"website",createdAt:{gte:start,lt:end},status:{notIn:["cancelled","payment_failed","payment_pending"]}}});assert.equal(d.kpis.orders,expected.length);assert.equal(Math.round(d.kpis.value*100),expected.reduce((n,o)=>n+Math.round(o.total*100),0));const x=await api.get(root+"&format=xlsx");assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");assert.equal((await api.get(base+"/api/admin/sales-intelligence?from=2020-01-01&to=2026-01-01")).status(),400);await go(p,"Sales & customer intelligence");await p.getByLabel("Channel",{exact:true}).selectOption("website");await p.getByText("Underlying orders",{exact:true}).waitFor();await fit(p);await shot(p,"owner-sales-intelligence");},p);
 await step("16j0-RD20 paginated batch register and sellable stock evidence",async()=>{const root=base+"/api/admin/batches",r=await p.request.get(root+"?page=1&pageSize=1");assert.equal(r.status(),200);const d=await r.json();assert.equal(d.batches.length,1);assert.ok(d.total>=1);assert.equal(d.pageSize,1);assert.ok(d.batches.every(b=>b.sellableQty>=0&&b.sellableQty<=b.qty));const found=await p.request.get(root+"?q="+encodeURIComponent(batch.batchCode.toLowerCase()));assert.equal(found.status(),200);assert.ok((await found.json()).batches.some(b=>b.id===batch.id));assert.equal((await p.request.get(root+"?page=NaN")).status(),400);assert.equal((await p.request.get(root+"?status=invalid")).status(),400);await go(p,"Inventory & batches");await p.getByText("Matching batches",{exact:true}).waitFor();await fit(p);},p);
 await step("16j-inventory analytics and reorder export",async()=>{const root=base+"/api/admin/inventory-intelligence";const r=await p.request.get(root+"?targetDays=60");assert.equal(r.status(),200);const d=await r.json();assert.equal(d.insights.categories.reduce((n,c)=>n+c.units,0),d.summary.remaining);assert.equal(d.summary.sellable+d.summary.notSellable,d.summary.remaining);assert.ok(d.summary.notSellable>=0);assert.ok(d.packs.every(pk=>pk.proposed===Math.max(0,Math.max(pk.minimum,Math.ceil(pk.delivered30*2))-pk.stock)));assert.equal((await p.request.get(root+"?targetDays=5")).status(),400);assert.equal((await cp.request.get(root)).status(),401);const x=await p.request.get(root+"?format=xlsx&targetDays=60");assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");await go(p,"Inventory intelligence");await p.getByText("Expiry risk matrix · remaining units").waitFor();await fit(p);await shot(p,"owner-inventory-intelligence");const evidence=d.reconciliation;assert.equal(evidence.total,evidence.matched+evidence.review);const row=evidence.rows.find(r=>r.batchId===batch.id);assert.ok(row);const current=await db.productBatch.findUniqueOrThrow({where:{id:batch.id}}),journal=await db.stockMovement.aggregate({where:{batchId:batch.id},_count:{_all:true},_sum:{delta:true}});assert.equal(row.quantity,current.qty);assert.equal(row.journalBalance,journal._count._all?journal._sum.delta??0:null);const exportFile=await p.request.get(root+"?format=reconciliation");assert.equal(exportFile.status(),200);assert.equal((await exportFile.body()).subarray(0,2).toString(),"PK");await p.getByRole("button",{name:"Stock reconciliation",exact:true}).click();await p.getByRole("heading",{name:"System stock reconciliation",exact:true}).waitFor();await p.setViewportSize({width:320,height:640});await fit(p);await p.setViewportSize({width:1440,height:1000});},p);
 await step("16j1-RD21 report reconciliation and filter validation",async()=>{const api=p.request,root=base+"/api/admin/reports",day=new Date(Date.now()+19800000).toISOString().slice(0,10);const sales=await api.get(root+"?type=sales&granularity=day&from="+day+"&to="+day);assert.equal(sales.status(),200);const s=await sales.json(),close=await api.get(base+"/api/admin/closing?date="+day).then(r=>r.json());assert.equal(Math.round(s.rows.reduce((n,r)=>n+r.gross_sales,0)*100),close.orderValuePaise);assert.equal(Math.round(s.rows.reduce((n,r)=>n+r.refunds,0)*100),close.refundPaise);const stock=await api.get(root+"?type=low_stock").then(r=>r.json());const kpis=await api.get(base+"/api/admin/stats").then(r=>r.json());assert.equal(stock.count,kpis.kpis.lowStockSkus);assert.ok(stock.rows.every(r=>r.stock<=r.reorder_minimum));assert.equal((await api.get(root+"?granularity=unknown")).status(),400);assert.ok(s.scope.asOf);},p);
 await step("16k-finance command centre reconciliation and export",async()=>{const day=new Date(Date.now()+19800000).toISOString().slice(0,10),root=base+"/api/admin/finance-insights?from="+day+"&to="+day;assert.equal((await cp.request.get(root)).status(),401);const res=await p.request.get(root);assert.equal(res.status(),200);const d=await res.json(),close=await p.request.get(base+"/api/admin/closing?date="+day).then(r=>r.json());assert.equal(d.totals.collection,close.collectionsPaise);assert.equal(d.totals.refund,close.refundPaise);assert.equal(d.totals.bank,close.bankPaise);assert.equal(d.totals.expense,close.expensesPaise);assert.equal(d.totals.netCollections,d.totals.collection-d.totals.refund);for(const q of d.queues)assert.equal(Object.values(q.bands).reduce((a,b)=>a+b,0),q.amountPaise);const x=await p.request.get(root+"&format=xlsx");assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");await go(p,"Finance Command Centre");await p.getByText("Exception workbench",{exact:true}).waitFor();await fit(p);await shot(p,"owner-finance-command-centre");},p);
 await step("16l-logistics command centre reconciliation and export",async()=>{const day=new Date(Date.now()+19800000).toISOString().slice(0,10),root=base+"/api/admin/logistics-insights?from="+day+"&to="+day;assert.equal((await cp.request.get(root)).status(),401);const res=await p.request.get(root);assert.equal(res.status(),200);const d=await res.json(),close=await p.request.get(base+"/api/admin/closing?date="+day).then(r=>r.json());assert.equal(d.summary.dispatched,close.dispatch);assert.equal(d.summary.delivered,close.delivered);assert.equal(d.pipeline.reduce((n,v)=>n+v.count,0),d.summary.open);assert.ok(d.summary.onTime<=d.summary.measured);const x=await p.request.get(root+"&format=xlsx");assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");await go(p,"Order & Logistics Command Centre");await p.getByText("Operational exception workbench",{exact:true}).waitFor();await fit(p);await shot(p,"owner-logistics-command-centre");},p);
 await step("16m-staff password recovery and security evidence",async()=>{const root=base+"/api/admin/users",employee=await db.user.findUniqueOrThrow({where:{email:"new-employee@example.invalid"}}),replacement="QA-Recovery-1234!";const before=employee.sessionEpoch;assert.equal((await p.request.patch(root,{data:{id:employee.id,resetPassword:replacement}})).status(),400);assert.equal((await p.request.patch(root,{data:{id:employee.id,resetPassword:replacement,resetMfa:true,reason:"QA verified identity"}})).status(),400);assert.equal((await p.request.patch(root,{data:{id:employee.id,resetPassword:replacement,reason:"QA verified identity"}})).status(),200);const after=await db.user.findUniqueOrThrow({where:{id:employee.id}});assert.equal(after.sessionEpoch,before+1);assert.equal(after.totpEnabled,employee.totpEnabled);assert.notEqual(after.passwordHash,employee.passwordHash);const entry=await db.auditLog.findFirstOrThrow({where:{entityId:employee.id,action:"staff.password_reset"}});assert.ok(!JSON.stringify(entry).includes(replacement));assert.equal((await p.request.patch(root,{data:{id:owner.id,isActive:false,reason:"QA self suspension"}})).status(),400);assert.equal((await cp.request.get(root)).status(),401);await go(p,"Employees & access");await p.getByText("Role permission matrix",{exact:true}).waitFor();await shot(p,"owner-employee-access");},p);
 await step("16n-commercial bundle checkout, exact pricing, idempotency and stock release",async()=>{const second=await db.product.create({data:{name:"QA Bundle Honey",slug:"qa-bundle-honey",category:"honey",image:"/logo.png",packs:JSON.stringify([{id:"p2",label:"500 g",price:150.23}])}}),sb=await db.productBatch.create({data:{productId:second.id,packId:"p2",packLabel:"500 g",sku:"QA-BUNDLE-HONEY",batchCode:"QA-BUNDLE-HONEY-BATCH",qty:6,bestBefore:new Date(Date.now()+90*86400000),mfgDate:new Date(Date.now()-86400000)}});const firstQty=(await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty;assert.ok(firstQty>=2);const root=base+"/api/admin/bundle-plans",planInput={name:"QA Commercial Bundle",description:"Two components",price:210.11,components:[{productId:product.id,packId:"p1",qty:1},{productId:second.id,packId:"p2",qty:1}],published:true};const res=await p.request.post(root,{data:planInput});assert.equal(res.status(),200);const plan=(await res.json()).plan;assert.equal(plan.revision,1);const draftResponse=await p.request.post(root,{data:{...planInput,name:"QA revision draft",published:false}});assert.equal(draftResponse.status(),200);const draft=(await draftResponse.json()).plan;try{const updates=await Promise.all([p.request.post(root,{data:{...draft,name:"QA revision A"}}),p.request.post(root,{data:{...draft,name:"QA revision B"}})]);assert.deepEqual(updates.map(r=>r.status()).sort(),[200,409]);assert.equal((await updates.find(r=>r.status()===200).json()).plan.revision,2);assert.equal((await p.request.post(root,{data:{...draft,id:randomUUID()}})).status(),404);}finally{await db.setting.deleteMany({where:{key:"bundle-plan:"+draft.id}});}try{const html=await p.request.get(base+"/").then(r=>r.text());assert.ok(html.includes("QA Commercial Bundle"));assert.ok(html.includes('data-bundle-shelf="horizontal"'));assert.ok(html.includes('data-bundle-kind="published"'));const evidence=await cp.request.post(base+"/api/store/basket-check",{data:{items:[{productId:"bundle:"+plan.id,packId:"bundle",qty:6},{productId:second.id,packId:"p2",qty:1}]}});assert.equal(evidence.status(),200);const lines=(await evidence.json()).lines;assert.equal(lines[0].maxQty,Math.min(5,firstQty));assert.equal(lines[1].maxQty,0);assert.ok(lines.every(l=>l.reason));const data={customerName:"QA recipient",phone:"9999999999",address:"QA fixture address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:"bundle:"+plan.id,packId:"bundle",qty:2,expectedUnitPrice:210.11}]};const post=(payload,key=randomUUID())=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":key},data:payload});assert.equal((await post({...data,items:[{...data.items[0],expectedUnitPrice:1}]})).status(),409);assert.equal((await post({...data,couponCode:"BAD"})).status(),400);const key=randomUUID(),r=await post(data,key);assert.equal(r.status(),201);const o=await r.json();assert.equal(Math.round((o.subtotal-o.discount)*100),42022);const stored=await db.order.findUniqueOrThrow({where:{id:o.orderId},include:{items:true,payments:true}});assert.equal(stored.items.reduce((n,i)=>n+i.qty,0),4);assert.equal(stored.payments[0].amount,stored.total);assert.equal(JSON.parse(stored.financialSnapshot).bundle.plan.id,plan.id);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,firstQty-2);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,4);const replay=await post(data,key);assert.equal(replay.status(),200);assert.equal((await replay.json()).orderId,o.orderId);assert.equal((await cp.request.patch(base+"/api/orders/"+o.orderId,{data:{action:"cancel",reason:"QA cancellation"}})).status(),200);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,firstQty);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,6);const mixed=await post({...data,items:[{...data.items[0],qty:1},{productId:product.id,packId:"p1",qty:1}]});assert.equal(mixed.status(),201);const mo=await mixed.json();assert.equal(Math.round((mo.subtotal-mo.discount)*100),31028);const ms=await db.order.findUniqueOrThrow({where:{id:mo.orderId},include:{items:true}}),snap=JSON.parse(ms.financialSnapshot);assert.equal(snap.version,2);assert.equal(snap.itemValues.reduce((n,i)=>n+i.netPaise,0),31028);assert.equal(ms.items.reduce((n,i)=>n+i.qty,0),3);assert.ok((await cp.request.get(base+"/api/orders/"+mo.orderId+"/invoice").then(r=>r.text())).includes("QA Commercial Bundle"));assert.equal((await cp.request.patch(base+"/api/orders/"+mo.orderId,{data:{action:"cancel",reason:"QA mixed cancellation"}})).status(),200);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,firstQty);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,6);
 const altResponse=await p.request.post(root,{data:{...planInput,name:"QA Family Bundle",price:200}});assert.equal(altResponse.status(),200);const alt=(await altResponse.json()).plan;
 try{
  await cp.goto(base);
  await cp.getByRole("button",{name:"Add Browser QA Groundnut Oil 1 L to basket"}).click();
  const bundleCard=cp.locator("article").filter({has:cp.getByRole("heading",{name:"QA Commercial Bundle",exact:true})});await bundleCard.getByRole("button",{name:"Quick view QA Commercial Bundle",exact:true}).click();const quickBundle=cp.getByRole("dialog",{name:"QA Commercial Bundle"});await quickBundle.getByText("Published bundle price",{exact:true}).waitFor();assert.ok(await quickBundle.getByText(/210.11/).count());await quickBundle.getByRole("button",{name:"Return to bundle shelf"}).click();await quickBundle.waitFor({state:"hidden"});await bundleCard.getByRole("button",{name:"Add bundle to basket"}).click();
  let cart=cp.getByRole("dialog");await cart.getByText("QA Commercial Bundle",{exact:true}).waitFor();await cart.getByText("Browser QA Groundnut Oil",{exact:true}).waitFor();
  await cart.getByRole("button",{name:"Close",exact:true}).click();
  await cp.locator("article").filter({has:cp.getByRole("heading",{name:"QA Family Bundle",exact:true})}).getByRole("button",{name:"Add bundle to basket"}).click();
  cart=cp.getByRole("dialog");await cart.getByText("QA Family Bundle",{exact:true}).waitFor();await cart.getByText("QA Commercial Bundle",{exact:true}).waitFor();await cart.getByText("Browser QA Groundnut Oil",{exact:true}).waitFor();await shot(cp,"rd01-mixed-cart");
  await cart.getByRole("button",{name:/^Remove /}).first().click();await cart.getByRole("button",{name:/^Remove /}).first().click();await cart.getByRole("button",{name:/^Remove /}).first().click();await cart.getByRole("button",{name:"Close",exact:true}).click();
  const single={...data,items:[{...data.items[0],qty:1}]};
  const concurrent=await Promise.all(Array.from({length:8},()=>post(single)));assert.equal(concurrent.filter(r=>r.status()===201).length,6);assert.equal(concurrent.filter(r=>r.status()===409).length,2);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,0);
  for(const r of concurrent.filter(r=>r.status()===201)){const saved=await r.json();assert.equal((await cp.request.patch(base+"/api/orders/"+saved.orderId,{data:{action:"cancel",reason:"QA concurrent bundle cancellation"}})).status(),200);}
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,6);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,firstQty);
  const multi=await post({...data,items:[{...data.items[0],qty:1},{productId:"bundle:"+alt.id,packId:"bundle",qty:1,expectedUnitPrice:200},{productId:product.id,packId:"p1",qty:1}]});assert.equal(multi.status(),201);const paid=await multi.json();
  const po=await db.order.findUniqueOrThrow({where:{id:paid.orderId},include:{items:true,payments:true}}),ev=JSON.parse(po.financialSnapshot);assert.equal(ev.bundles.length,2);assert.equal(ev.subtotalPaise,60097);assert.equal(ev.discountPaise,9069);assert.equal(ev.itemValues.reduce((n,i)=>n+i.netPaise,0),51028);assert.equal(ev.items.reduce((n,i)=>n+i.taxPaise,0),Math.round(po.taxTotal*100));assert.equal(ev.totalPaise,Math.round(po.total*100));
  const orderApi=base+"/api/admin/orders/"+po.id;
  for(const state of [{status:"confirmed"},{status:"processing"},{status:"ready",packing:{itemsVerified:true,conditionVerified:true,labelAttached:true,weightGrams:2500}},{status:"shipped",courier:"Xpressbees",trackingNumber:"QA-RD01-MULTI",handoverReference:"QA bundle handover"},{status:"delivered",deliveryReference:"QA bundle delivery"}])assert.equal((await p.request.patch(orderApi,{data:state})).status(),200);
  assert.equal((await p.request.patch(base+"/api/admin/payments?id="+po.payments[0].id,{data:{action:"collect",reference:"QA-RD01-COD"}})).status(),200);
  const honey=po.items.find(i=>i.productId===second.id),honeyValue=ev.itemValues.find(i=>i.id===honey.id);assert.equal(honey.qty,2);
  const req={orderId:po.id,type:"return",reason:"damaged",items:[{name:honey.name,packLabel:honey.packLabel,qty:1}]};const request=()=>cp.request.post(base+"/api/returns",{data:req});
  const rejection=await request();assert.equal(rejection.status(),201);const rejected=(await rejection.json()).request;assert.equal((await p.request.patch(base+"/api/admin/returns?id="+rejected.id,{data:{status:"rejected",adminNote:"QA rejection"}})).status(),200);
  const refunds=[];for(let j=0;j<2;j++){const r=await request();assert.equal(r.status(),201);const ret=(await r.json()).request;assert.equal(Math.round(ret.refundable*100),Math.floor(honeyValue.netPaise*(j+1)/2)-Math.floor(honeyValue.netPaise*j/2));assert.equal((await request()).status(),409);
   for(const status of ["approved","picked_up","completed"])assert.equal((await p.request.patch(base+"/api/admin/returns?id="+ret.id,{data:{status}})).status(),200);
   const rf=await db.refund.findFirstOrThrow({where:{returnId:ret.id}});assert.equal(rf.amount,ret.refundable);for(const status of ["approved","processing","completed"])assert.equal((await p.request.patch(base+"/api/admin/refunds?id="+rf.id,{data:{status,reference:"QA-RD01-REF-"+j}})).status(),200);refunds.push(rf.amount);
  }
  assert.equal(Math.round(refunds.reduce((n,v)=>n+v,0)*100),honeyValue.netPaise);assert.equal((await request()).status(),400);assert.equal((await db.payment.findUniqueOrThrow({where:{id:po.payments[0].id}})).status,"partially_refunded");assert.equal((await db.order.findUniqueOrThrow({where:{id:po.id}})).status,"delivered");assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:sb.id}})).qty,4);
 }finally{assert.equal((await p.request.post(root,{data:{...planInput,id:alt.id,revision:alt.revision,name:"QA Family Bundle",price:200,archived:true,published:false}})).status(),200);}
 }finally{assert.equal((await p.request.post(root,{data:{...planInput,id:plan.id,revision:plan.revision,archived:true,published:false}})).status(),200);}},p);
 await step("16o-RD02 price revision approval, Excel import, schedule and conflict protection",async()=>{
 const url=base+"/api/admin/catalogue-prices",post=data=>p.request.post(url,{data}),csv=price=>"productid,packid,price\n"+product.id+",p1,"+price,price=async()=>JSON.parse((await db.product.findUniqueOrThrow({where:{id:product.id}})).packs)[0].price;
 assert.equal((await cp.request.get(url+"?view=history")).status(),401);
 assert.equal((await post({rows:csv(110.17),apply:true})).status(),400);
 const download=await p.request.get(url);assert.equal(download.status(),200);
 await go(p,"Bulk price revisions");await p.getByLabel("Import edited Excel workbook").setInputFiles({name:"catalogue-prices.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:await download.body()});await p.getByRole("button",{name:"Submit for owner approval"}).waitFor();assert.equal(await p.getByRole("button",{name:"Submit for owner approval"}).isEnabled(),false);
 await p.getByLabel("Price revision CSV").fill(csv(110.17));await p.getByRole("button",{name:"Validate & preview"}).click();await p.getByLabel("Revision reason").fill("QA approved pricing change");await p.getByRole("button",{name:"Submit for owner approval"}).click();await p.getByText("QA approved pricing change",{exact:true}).waitFor({state:"attached"});
 const history=await p.request.get(url+"?view=history").then(r=>r.json()),first=history.revisions.find(r=>r.reason==="QA approved pricing change");assert.equal(first.status,"submitted");assert.equal(await price(),100.17);assert.equal((await post({action:"approve",id:first.id})).status(),200);assert.equal(await price(),110.17);assert.equal((await post({action:"approve",id:first.id})).status(),409);
 const preview=async target=>{const r=await post({action:"preview",rows:csv(target)});assert.equal(r.status(),200);return r.json();};
 const submit=async(target,fingerprint,effectiveAt)=>post({action:"submit",rows:csv(target),fingerprint,reason:"QA scheduled revision",effectiveAt});
 const old=await preview(120.17);assert.equal((await p.request.patch(base+"/api/admin/products/"+product.id,{data:{packs:[{id:"p1",label:"1 L",price:111.17}]}})).status(),200);assert.equal((await submit(120.17,old.fingerprint,new Date().toISOString())).status(),409);
 const fresh=await preview(120.17),due=new Date(Date.now()+12000);const scheduledResponse=await submit(120.17,fresh.fingerprint,due.toISOString());assert.equal(scheduledResponse.status(),201);const scheduled=(await scheduledResponse.json()).revision;assert.equal((await post({action:"approve",id:scheduled.id}).then(r=>r.json())).revision.status,"approved");assert.equal(await price(),111.17);
 const conflictPreview=await preview(130.17),conflictResponse=await submit(130.17,conflictPreview.fingerprint,due.toISOString());assert.equal(conflictResponse.status(),201);const conflict=(await conflictResponse.json()).revision;assert.equal((await post({action:"approve",id:conflict.id})).status(),200);
 assert.equal((await p.request.get(base+"/api/cron/maintenance")).status(),401);await delay(Math.max(0,+due-Date.now()+500));
 const cron=()=>fetch(base+"/api/cron/maintenance",{headers:{authorization:"Bearer "+cronKey}});const result=await cron();assert.equal(result.status,200);assert.deepEqual((await result.json()).priceRevisions,{applied:1,conflict:1,skipped:0});const final=await price();assert.ok([120.17,130.17].includes(final));assert.deepEqual((await (await cron()).json()).priceRevisions,{applied:0,conflict:0,skipped:0});const finalHistory=await p.request.get(url+"?view=history").then(r=>r.json());assert.deepEqual(finalHistory.revisions.filter(r=>[scheduled.id,conflict.id].includes(r.id)).map(r=>r.status).sort(),["applied","conflict"]);
 assert.equal(await db.auditLog.count({where:{action:"price.apply"}}),2);assert.equal((await p.request.patch(base+"/api/admin/products/"+product.id,{data:{packs:[{id:"p1",label:"1 L",price:100.17}]}})).status(),200);
 await p.getByRole("button",{name:"Refresh",exact:true}).click();await fit(p);await shot(p,"rd02-price-revision-register");
 },p);
 await step("16p-RD03 automatic targeted BOGO, tiered and coupon stacking acceptance",async()=>{
 const url=base+"/api/admin/promotion-rules",quoteUrl=base+"/api/store/promotion-quote",couponUrl=base+"/api/admin/coupons";
 const firstQty=(await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty;
 const honey=await db.product.findUniqueOrThrow({where:{slug:"qa-bundle-honey"}}),honeyBatch=await db.productBatch.findFirstOrThrow({where:{productId:honey.id}}),stock=honeyBatch.qty;
 const rule={name:"QA Buy two get one",enabled:true,kind:"bogo",scope:"product",target:product.id,minSpend:0,priority:1,stackable:false,allowCoupon:false,startsAt:null,endsAt:null,maxDiscount:null,percent:100,amount:0,buyQty:2,getQty:1,tiers:[]};
 assert.equal((await cp.request.get(url)).status(),401);assert.equal((await cp.request.post(url,{data:{rule}})).status(),401);
 const created=await p.request.post(url,{data:{rule}});assert.equal(created.status(),201);let bogo=(await created.json()).rule;let tier;let coupon;
 const items=[{productId:product.id,packId:"p1",qty:3},{productId:honey.id,packId:"p2",qty:1}];
 const quote=(code="",basket=items)=>cp.request.post(quoteUrl,{data:{code,items:basket}});
 const data={customerName:"QA promotions",phone:"9999999999",address:"QA promotion checkout",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items};
 const order=(payload)=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:payload});
 const update=async(r,changes)=>{const result=await p.request.post(url,{data:{id:r.id,revision:r.revision,rule:{...r,...changes}}});assert.equal(result.status(),200);return (await result.json()).rule;};
 try{
  const initial=await quote();assert.equal(initial.status(),200);const q=await initial.json();assert.equal(q.promotionDiscount,100.17);assert.equal(q.subtotal,450.74);assert.equal(q.allowCoupon,false);assert.equal(q.offers[0].name,rule.name);
  assert.equal((await quote("",[{...items[0],qty:2}]).then(r=>r.json())).promotionDiscount,0);
  assert.equal((await order(data)).status(),409);
  const cr=await p.request.post(couponUrl,{data:{code:"QARD03",kind:"flat",value:10}});assert.equal(cr.status(),201);coupon=(await cr.json()).coupon;
  assert.equal((await quote("QARD03")).status(),400);
  await go(p,"Promotion engine");await p.getByText(rule.name,{exact:true}).waitFor();await fit(p);await shot(p,"rd03-promotion-register");
  await cp.goto(base);await cp.getByRole("button",{name:"Add Browser QA Groundnut Oil 1 L to basket"}).click();await cp.getByRole("button",{name:/Open basket/}).click();const cart=cp.getByRole("dialog");
  await cart.getByRole("button",{name:"Increase quantity of Browser QA Groundnut Oil",exact:true}).click();await cart.getByRole("button",{name:"Increase quantity of Browser QA Groundnut Oil",exact:true}).click();
  await cart.getByRole("button",{name:"Checkout",exact:true}).click();await cp.getByRole("dialog").getByText(rule.name,{exact:true}).waitFor();await shot(cp,"rd03-customer-promotion-quote");await cp.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();await cp.getByRole("button",{name:/Open basket/}).click();await cp.getByRole("dialog").getByRole("button",{name:/^Remove /}).first().click();await cp.getByRole("dialog").getByRole("button",{name:"Close",exact:true}).click();
  bogo=await update(bogo,{stackable:true,allowCoupon:true});
  assert.equal((await order({...data,expectedPromotionQuote:q.fingerprint})).status(),409);
  const tr=await p.request.post(url,{data:{rule:{...rule,name:"QA Honey spend tiers",kind:"tiered",target:honey.id,priority:2,stackable:true,allowCoupon:true,percent:10,tiers:[{minSpend:100,percent:5},{minSpend:150,percent:10}]}}});assert.equal(tr.status(),201);tier=(await tr.json()).rule;
  const stacked=await quote("QARD03");assert.equal(stacked.status(),200);const sq=await stacked.json();assert.equal(sq.promotionDiscount,115.19);assert.equal(sq.couponDiscount,10);assert.equal(sq.offers.length,2);
  const placed=await order({...data,couponCode:"QARD03",expectedCouponDiscount:10,expectedPromotionQuote:sq.fingerprint});assert.equal(placed.status(),201);const result=await placed.json();
  assert.equal(Math.round(result.discount*100),12519);assert.equal(result.total,sq.total);
  const row=await db.order.findUniqueOrThrow({where:{id:result.orderId},include:{items:true,payments:true}}),snapshot=JSON.parse(row.financialSnapshot);
  assert.equal(snapshot.version,2);assert.equal(snapshot.promotions.length,2);assert.equal(snapshot.couponPaise,1000);assert.equal(snapshot.itemValues.reduce((n,i)=>n+i.netPaise,0),32555);assert.equal(snapshot.merchandiseTaxPaise,Math.round(row.taxTotal*100));assert.equal(row.payments[0].amount,result.total);
  assert.ok((await cp.request.get(base+"/api/orders/"+row.id+"/invoice").then(r=>r.text())).includes("QA Honey spend tiers"));
  assert.equal((await cp.request.patch(base+"/api/orders/"+row.id,{data:{action:"cancel",reason:"QA promotion cancellation"}})).status(),200);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batch.id}})).qty,firstQty);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:honeyBatch.id}})).qty,stock);
  assert.equal((await db.coupon.findUniqueOrThrow({where:{id:coupon.id}})).usedCount,0);
  const paidQuote=await quote("QARD03").then(r=>r.json()),paidResponse=await order({...data,address:"QA paid promotion return",couponCode:"QARD03",expectedCouponDiscount:10,expectedPromotionQuote:paidQuote.fingerprint});assert.equal(paidResponse.status(),201);
  const paid=await paidResponse.json(),po=await db.order.findUniqueOrThrow({where:{id:paid.orderId},include:{items:true,payments:true}}),ev=JSON.parse(po.financialSnapshot);
  const orderApi=base+"/api/admin/orders/"+po.id;
  for(const state of [{status:"confirmed"},{status:"processing"},{status:"ready",packing:{itemsVerified:true,conditionVerified:true,labelAttached:true,weightGrams:2500}},{status:"shipped",courier:"Xpressbees",trackingNumber:"QA-RD03-PAID",handoverReference:"QA promotion handover"},{status:"delivered",deliveryReference:"QA promotion delivery"}])assert.equal((await p.request.patch(orderApi,{data:state})).status(),200);
  assert.equal((await p.request.patch(base+"/api/admin/payments?id="+po.payments[0].id,{data:{action:"collect",reference:"QA-RD03-COD"}})).status(),200);
  const component=po.items.find(i=>i.productId===honey.id),itemValue=ev.itemValues.find(i=>i.id===component.id);assert.equal(component.qty,1);assert.ok(itemValue.netPaise<15023&&itemValue.netPaise>0);
  const retResponse=await cp.request.post(base+"/api/returns",{data:{orderId:po.id,type:"return",reason:"damaged",items:[{name:component.name,packLabel:component.packLabel,qty:1}]}});assert.equal(retResponse.status(),201);const ret=(await retResponse.json()).request;assert.equal(Math.round(ret.refundable*100),itemValue.netPaise);
  for(const status of ["approved","picked_up","completed"])assert.equal((await p.request.patch(base+"/api/admin/returns?id="+ret.id,{data:{status}})).status(),200);
  const refund=await db.refund.findFirstOrThrow({where:{returnId:ret.id}});assert.equal(Math.round(refund.amount*100),itemValue.netPaise);
  for(const status of ["approved","processing","completed"])assert.equal((await p.request.patch(base+"/api/admin/refunds?id="+refund.id,{data:{status,reference:"QA-RD03-REFUND"}})).status(),200);
  assert.equal((await db.payment.findUniqueOrThrow({where:{id:po.payments[0].id}})).status,"partially_refunded");assert.equal((await db.coupon.findUniqueOrThrow({where:{id:coupon.id}})).usedCount,1);
 }finally{bogo=await update(bogo,{enabled:false});if(tier)await update(tier,{enabled:false});if(coupon)await p.request.delete(couponUrl+"?id="+coupon.id);}
 },p);
 await step("16q-RD04 private coupon eligibility, concurrent account and global caps, redemption report",async()=>{
 const root=base+"/api/admin/coupons",quoteUrl=base+"/api/store/promotion-quote",reportUrl=base+"/api/admin/coupon-intelligence";
 const other=await db.user.create({data:{name:"QA Second Coupon Customer",email:"coupon-second@example.invalid",phone:"9999999998",role:"CUSTOMER",isVerified:true,passwordHash:hash()}}),second=await context(true);
 const sku=await db.product.create({data:{name:"QA Coupon Test Oil",slug:"qa-coupon-test-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"qa4",label:"1 L",price:100.17}])}}),stock=await db.productBatch.create({data:{productId:sku.id,packId:"qa4",packLabel:"1 L",sku:"QA-RD04",batchCode:"QA-RD04-BATCH",qty:40,bestBefore:new Date(Date.now()+90*86400000),mfgDate:new Date(Date.now()-86400000)}});
 const items=[{productId:sku.id,packId:"qa4",qty:1}],payload={customerName:"QA coupon recipient",phone:"9999999999",address:"QA coupon acceptance address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items};
 const coupon=(data)=>p.request.post(root,{data}),quote=(page,code)=>page.request.post(quoteUrl,{data:{code,items}}),order=(page,code,q)=>page.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:{...payload,couponCode:code,expectedCouponDiscount:q.couponDiscount,expectedPromotionQuote:q.fingerprint}});
 const cancel=async(page,id)=>assert.equal((await page.request.patch(base+"/api/orders/"+id,{data:{action:"cancel",reason:"QA coupon cancellation"}})).status(),200);
 const coupons=[];
 try{
  await customerLogin(second.page,other);
  const delivered=await db.order.count({where:{userId:buyer.id,deliveredAt:{not:null}}});assert.ok(delivered>=2);
  assert.equal((await coupon({code:"QAINVALID4",kind:"flat",value:10,audience:"first",minDeliveredOrders:1})).status(),400);
  assert.equal((await coupon({code:"QASTAFF4",kind:"flat",value:10,eligibleCustomerIds:[owner.id]})).status(),400);
  const privateRes=await coupon({code:"QARD04PRIVATE",kind:"flat",value:10,minDeliveredOrders:2,eligibleCustomerIds:[buyer.id],perCustomerLimit:1,maxUses:10});assert.equal(privateRes.status(),201);const privateCoupon=(await privateRes.json()).coupon;coupons.push(privateCoupon);
  const choices=await p.request.get(root+"?customerSearch="+encodeURIComponent(buyer.email)).then(r=>r.json());assert.ok(choices.customers.some(c=>c.id===buyer.id));
  assert.equal((await cp.request.get(root+"?customerSearch=Browser")).status(),401);
  assert.equal((await quote(second.page,"QARD04PRIVATE")).status(),400);
  assert.equal((await cp.request.get(base+"/api/coupons?code=QARD04PRIVATE&subtotal=100.17").then(r=>r.json())).valid,false);
  const pq=await quote(cp,"QARD04PRIVATE").then(r=>r.json());assert.equal(pq.couponDiscount,10);
  const privateAttempts=await Promise.all(Array.from({length:5},()=>order(cp,"QARD04PRIVATE",pq)));assert.equal(privateAttempts.filter(r=>r.status()===201).length,1);assert.ok(privateAttempts.every(r=>[201,400,409].includes(r.status())));
  const first=await privateAttempts.find(r=>r.status()===201).json();assert.equal((await db.coupon.findUniqueOrThrow({where:{id:privateCoupon.id}})).usedCount,1);
  await cancel(cp,first.orderId);assert.equal((await db.coupon.findUniqueOrThrow({where:{id:privateCoupon.id}})).usedCount,0);
  assert.equal((await quote(cp,"QARD04PRIVATE")).status(),200);
  const loyalty=await coupon({code:"QARD04LOYALTY",kind:"flat",value:10,minDeliveredOrders:delivered+1});assert.equal(loyalty.status(),201);coupons.push((await loyalty.json()).coupon);assert.equal((await quote(cp,"QARD04LOYALTY")).status(),400);
  const sharedRes=await coupon({code:"QARD04CAP",kind:"flat",value:10,perCustomerLimit:2,maxUses:3});assert.equal(sharedRes.status(),201);const shared=(await sharedRes.json()).coupon;coupons.push(shared);
  const q1=await quote(cp,"QARD04CAP").then(r=>r.json()),q2=await quote(second.page,"QARD04CAP").then(r=>r.json());
  const attempts=await Promise.all([...[0,1,2].map(()=>order(cp,"QARD04CAP",q1)),...[0,1,2].map(()=>order(second.page,"QARD04CAP",q2))]);
  assert.equal(attempts.filter(r=>r.status()===201).length,3);assert.ok(attempts.every(r=>[201,400,409].includes(r.status())));
  const saved=await db.order.findMany({where:{couponCode:"QARD04CAP",status:{not:"cancelled"}}});assert.equal(saved.length,3);assert.equal(new Set(saved.map(o=>o.userId)).size,2);assert.ok(saved.filter(o=>o.userId===buyer.id).length<=2);assert.ok(saved.filter(o=>o.userId===other.id).length<=2);
  assert.equal((await db.coupon.findUniqueOrThrow({where:{id:shared.id}})).usedCount,3);
  const report=await p.request.get(reportUrl+"?code=QARD04CAP");assert.equal(report.status(),200);const metrics=await report.json();assert.equal(metrics.kpis.confirmed,3);assert.equal(metrics.kpis.couponSaving,30);assert.equal(metrics.kpis.uniqueCustomers,2);assert.equal(metrics.rows[0].variance,0);assert.equal(metrics.rows[0].remaining,0);assert.equal(metrics.recordCount,3);
  const promoReport=await p.request.get(reportUrl+"?code=QARD03").then(r=>r.json());assert.equal(promoReport.kpis.couponSaving,10);assert.equal(promoReport.kpis.confirmed,1);assert.equal(promoReport.kpis.cancelled,1);
  assert.equal((await cp.request.get(reportUrl)).status(),401);const x=await p.request.get(reportUrl+"?code=QARD04CAP&format=xlsx");assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");
  await go(p,"Coupon redemption intelligence");await p.getByText("Coupon performance & usage control",{exact:true}).waitFor();await p.getByRole("button",{name:"QARD04CAP",exact:true}).click();await p.getByText("Showing 3 of 3",{exact:false}).waitFor();await fit(p);await shot(p,"rd04-redemption-intelligence");
  for(const o of saved)await cancel(o.userId===buyer.id?cp:second.page,o.id);
  assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:stock.id}})).qty,40);assert.equal((await db.coupon.findUniqueOrThrow({where:{id:shared.id}})).usedCount,0);
  const after=await p.request.get(reportUrl+"?code=QARD04CAP").then(r=>r.json());assert.equal(after.kpis.cancelled,3);assert.equal(after.kpis.confirmed,0);assert.equal(after.rows[0].variance,0);
 }finally{for(const c of coupons)await p.request.delete(root+"?id="+c.id);await second.ctx.close();}
 },p);
 await step("16r-RD05 zero-code website publication, private media, scheduled snapshot and rollback",async()=>{
 const url=base+"/api/admin/website-cms",media=base+"/api/admin/website-media",admin=p.request;
 const read=async()=>{const r=await admin.get(url);assert.equal(r.status(),200);return (await r.json()).state;};
 const command=(version,action,extra={})=>admin.post(url,{data:{version,action,...extra}});
 const apply=async(version,action,extra={})=>{const r=await command(version,action,extra);assert.equal(r.status(),200,await r.text());return (await r.json()).state;};
 const homepage=async()=>{const r=await cp.request.get(base+"/");assert.equal(r.status(),200);return r.text();};
 assert.equal((await cp.request.get(url)).status(),401);assert.equal((await cp.request.get(media)).status(),401);
 const initial=await read(),original=structuredClone(initial.published);
 const sharp=(await import("sharp")).default,photo=await sharp({create:{width:64,height:64,channels:3,background:"#49776b"}}).png().toBuffer();
 const upload=await admin.post(media,{data:{photo:"data:image/png;base64,"+photo.toString("base64")}});assert.equal(upload.status(),201);const image=(await upload.json()).id,imageUrl=base+"/api/website-media/"+image;
 assert.equal((await cp.request.get(imageUrl)).status(),404);assert.equal((await admin.get(imageUrl)).status(),200);
 assert.equal((await cp.request.get(base+"/api/uploads?id="+image)).status(),404);
 const invalid={...original,sections:original.sections.map(s=>s.id==="shop"?{...s,enabled:false}:s)};
 assert.equal((await command(initial.version,"save",{document:invalid})).status(),400);
 const d={...original,core:{...original.core,heroTitle:"QA unpublished hero",announcement:"QA content release"},heroImage:{mediaId:image,alt:"QA hero image"},sections:original.sections.map(s=>s.id==="editorial"?{...s,enabled:true,heading:"QA editorial section",body:"QA editorial copy"}:s.id==="compare"?{...s,enabled:false}:s),navigation:[{id:"shop",label:"QA Shop"},{id:"editorial",label:"QA Editorial"}],banners:[{id:randomUUID(),enabled:true,title:"QA visible banner",body:"First banner",image:{mediaId:image,alt:"QA featured banner"},buttonLabel:"Browse",href:"#shop",startsAt:null,endsAt:null,couponCode:"",tone:"forest"},{id:randomUUID(),enabled:true,title:"QA future banner",body:"Future banner text",image:{mediaId:"",alt:""},buttonLabel:"Browse",href:"#shop",startsAt:new Date(Date.now()+86400000).toISOString(),endsAt:null,couponCode:"",tone:"cream"}],gallery:[{id:randomUUID(),image:{mediaId:image,alt:"QA gallery image"},caption:"QA gallery caption"}]};
 let current=await apply(initial.version,"save",{document:d});assert.ok(!(await homepage()).includes("QA unpublished hero"));assert.equal((await cp.request.get(imageUrl)).status(),404);
 assert.equal((await command(initial.version,"publish")).status(),409);
 await go(p,"Website content & banners");await p.getByText("Draft content preview",{exact:true}).waitFor();await p.getByLabel("Hero heading",{exact:true}).fill("QA published hero");await p.getByRole("button",{name:"Save draft",exact:true}).click();await p.getByText(/Revision \d+ · Draft saved/).waitFor();current=await read();assert.equal(current.draft.core.heroTitle,"QA published hero");
 await fit(p);await shot(p,"rd05-website-publishing-studio");
 assert.ok(!(await homepage()).includes("QA published hero"));current=await apply(current.version,"publish");const firstRevision=current.history[0].id;const html=await homepage();for(const text of ["QA published hero","QA editorial section","QA visible banner","QA gallery caption","QA Shop"])assert.ok(html.includes(text),text);assert.ok(!html.includes("QA future banner"));assert.ok(!html.includes('id="compare"'));assert.equal((await cp.request.get(imageUrl)).headers()["content-type"],"image/webp");
 await cp.goto(base);await cp.getByRole("heading",{name:"QA published hero",exact:true}).waitFor();await cp.getByRole("heading",{name:"QA editorial section",exact:true}).waitFor();await fit(cp);await shot(cp,"rd05-published-mobile");
 const next={...current.draft,core:{...current.draft.core,heroTitle:"QA scheduled snapshot"}};current=await apply(current.version,"save",{document:next});const due=new Date(Date.now()+9000);current=await apply(current.version,"schedule",{at:due.toISOString()});current=await apply(current.version,"save",{document:{...next,core:{...next.core,heroTitle:"QA later private draft"}}});assert.ok(!(await homepage()).includes("QA scheduled snapshot"));await delay(Math.max(0,+due-Date.now()+500));
 const cron=()=>fetch(base+"/api/cron/maintenance",{headers:{authorization:"Bearer "+cronKey}});const published=await cron();assert.equal(published.status,200);assert.deepEqual((await published.json()).websitePublication,{published:1,conflict:0});current=await read();assert.equal(current.draft.core.heroTitle,"QA later private draft");assert.equal(current.published.core.heroTitle,"QA scheduled snapshot");assert.ok((await homepage()).includes("QA scheduled snapshot"));assert.ok(!(await homepage()).includes("QA later private draft"));assert.deepEqual((await (await cron()).json()).websitePublication,{published:0,conflict:0});
 current=await apply(current.version,"restore",{revisionId:firstRevision});assert.ok((await homepage()).includes("QA scheduled snapshot"));current=await apply(current.version,"publish");assert.ok((await homepage()).includes("QA published hero"));
 current=await apply(current.version,"save",{document:original});current=await apply(current.version,"publish");assert.ok(!(await homepage()).includes("QA published hero"));assert.equal((await cp.request.get(imageUrl)).status(),404);
 },p);
 await step("16s-RD06 category, product gallery, workbook import and lifecycle acceptance",async()=>{
 const api=p.request,categoryUrl=base+"/api/admin/product-categories",importUrl=base+"/api/admin/catalogue-import",productUrl=base+"/api/admin/products",mediaUrl=base+"/api/admin/catalogue-media";
 assert.equal((await cp.request.get(categoryUrl)).status(),401);assert.equal((await cp.request.get(importUrl)).status(),401);assert.equal((await cp.request.post(mediaUrl,{data:{photo:"x"}})).status(),401);
 const category={key:"qa-specialty",label:"QA Specialty",description:"QA managed category",sortOrder:5,active:true};const catResponse=await api.post(categoryUrl,{data:category});assert.equal(catResponse.status(),201);let cat=(await catResponse.json()).category;
 assert.equal((await api.post(categoryUrl,{data:{...category,revision:0}})).status(),409);
 const sharp=(await import("sharp")).default,photo=await sharp({create:{width:64,height:64,channels:3,background:"#b9a579"}}).png().toBuffer();
 const upload=await api.post(mediaUrl,{data:{photo:"data:image/png;base64,"+photo.toString("base64")}});assert.equal(upload.status(),201);const additional=(await upload.json()).url;assert.equal((await cp.request.get(base+additional)).status(),404);
 const {reportWorkbook}=await import("../src/lib/server/xlsx.ts");
 const columns=["slug","name","category","tagline","description","material","source","unit","primary_image","tax_rate","visibility","pack_id","pack_label","sku","price","mrp"];
 const row={slug:"qa-rd06-product",name:"QA catalogue product",category:category.key,tagline:"QA draft",description:"QA description, with comma",material:"Seeds",source:"Farm",unit:"L",primary_image:"/logo.png",tax_rate:5,visibility:"draft",pack_id:"qa-p1",pack_label:"1 L",sku:"QA-RD06-P1",price:100.17,mrp:120};
 const second={...row,pack_id:"qa-p2",pack_label:"2 L",sku:"QA-RD06-P2",price:200.34,mrp:240};
 const file=rows=>reportWorkbook(columns,rows,[]);
 const preview=async rows=>api.post(importUrl,{headers:{"content-type":"application/octet-stream"},data:file(rows)});
 const apply=async q=>api.post(importUrl,{data:{rows:q.rows,fingerprint:q.fingerprint}});
 assert.equal((await preview([row,row])).status(),400);assert.equal((await preview([{...row,price:120.001}])).status(),400);assert.equal((await preview([{...row,visibility:"active"}])).status(),400);
 const workbook=await preview([row,second]);assert.equal(workbook.status(),200);const initial=await workbook.json();assert.equal(initial.changes[0].action,"create");
 assert.equal(await db.product.count({where:{slug:row.slug}}),0);
 assert.equal((await apply(initial)).status(),200);assert.equal((await apply(initial)).status(),409);
 const draft=await db.product.findUniqueOrThrow({where:{slug:row.slug}}),url=productUrl+"/"+draft.id;assert.equal(draft.isActive,false);assert.equal(JSON.parse(draft.packs).length,2);assert.equal(await db.productBatch.count({where:{productId:draft.id}}),0);
 const activeRows=[row,second].map(r=>({...r,visibility:"hidden",name:"QA catalogue revised"}));
 const previewUpdate=await preview(activeRows);assert.equal(previewUpdate.status(),200);const revision=await previewUpdate.json();assert.equal(revision.changes[0].action,"update");
 assert.equal((await preview([{...activeRows[0],price:101},activeRows[1]])).status(),409);
 assert.equal((await api.patch(url,{data:{tagline:"QA concurrent edit"}})).status(),200);assert.equal((await apply(revision)).status(),409);
 const fresh=await preview(activeRows);assert.equal(fresh.status(),200);assert.equal((await apply(await fresh.json())).status(),200);
 assert.equal((await api.patch(url,{data:{gallery:[additional],isActive:false}})).status(),200);assert.equal((await cp.request.get(base+additional)).status(),404);
 assert.equal((await api.patch(url,{data:{gallery:["/api/catalogue-media/aaaaaaaaaaaaaaaaaaaaaaaa"]}})).status(),400);
 assert.equal((await api.patch(url,{data:{isActive:true}})).status(),200);assert.equal((await cp.request.get(base+additional)).headers()["content-type"],"image/webp");
 assert.equal((await api.post(categoryUrl,{data:{...category,active:false,revision:cat.revision}})).status(),409);
 await cp.goto(base+"/products/"+row.slug);await cp.getByRole("heading",{name:"QA catalogue revised",exact:true}).waitFor();await cp.getByRole("button",{name:"View product image 2",exact:true}).click();await cp.getByRole("img",{name:"QA catalogue revised — image 2",exact:true}).waitFor();await fit(cp);await shot(cp,"rd06-product-gallery");
 await cp.goto(base);await cp.getByRole("button",{name:/QA Specialty/}).click();await cp.getByText("QA catalogue revised",{exact:true}).first().waitFor();await fit(cp);
 await go(p,"Categories & catalogue import");await p.getByText("QA Specialty",{exact:true}).waitFor();await p.getByLabel("Import catalogue workbook").setInputFiles({name:"catalogue.xlsx",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",buffer:file([row,second].map(r=>({...r,visibility:"active",name:"QA catalogue revised"})))});await p.getByRole("button",{name:"Apply validated import"}).waitFor();assert.equal(await p.getByRole("button",{name:"Apply validated import"}).isEnabled(),false);await fit(p);await shot(p,"rd06-catalogue-administration");
 const exported=await api.get(importUrl+"?mode=export");assert.equal(exported.status(),200);assert.equal((await exported.body()).subarray(0,2).toString(),"PK");
 assert.equal((await api.patch(url,{data:{isActive:false}})).status(),200);assert.equal((await cp.request.get(base+additional)).status(),404);assert.equal((await cp.request.get(base+"/products/"+row.slug)).status(),404);
 const archived=await api.post(categoryUrl,{data:{...category,active:false,revision:cat.revision}});assert.equal(archived.status(),200);cat=(await archived.json()).category;
 assert.equal((await api.patch(url,{data:{isActive:true}})).status(),409);
 assert.equal((await api.delete(url)).status(),200);
 assert.equal((await api.delete(productUrl+"/"+product.id).then(r=>r.json())).deactivated,true);assert.ok(await db.product.findUnique({where:{id:product.id}}));assert.equal((await api.patch(productUrl+"/"+product.id,{data:{isActive:true}})).status(),200);
 },p);
 await step("16t-RD07 advanced sales attribution, hierarchy and retention acceptance",async()=>{
 const url=base+"/api/admin/sales-advanced",date=new Date(Date.now()+19800000).toISOString().slice(0,10),q="?from="+date+"&to="+date;
 assert.equal((await cp.request.get(url+q)).status(),401);
 const response=await p.request.get(url+q);assert.equal(response.status(),200);const report=await response.json();
 const leaf=report.rows.filter(r=>r.level==="pack"),products=report.rows.filter(r=>r.level==="product"),categories=report.rows.filter(r=>r.level==="category");
 for(const list of [leaf,products,categories])assert.equal(Math.round(list.reduce((n,r)=>n+r.net,0)*100),Math.round(report.current.net*100));
 assert.equal(Math.round((report.current.gross-report.current.unknownGross-report.current.discount-report.current.attributedRefund)*100),Math.round(report.current.net*100));
 assert.ok(report.current.exactOrders>0);assert.ok(report.current.attributedRefund>0);
 const filtered=await p.request.get(url+q+"&product="+product.id);assert.equal(filtered.status(),200);const item=await filtered.json();assert.equal(Math.round(item.current.net*100),Math.round(products.filter(r=>r.productId===product.id).reduce((n,r)=>n+r.net,0)*100));assert.ok(item.rows.filter(r=>r.level==="product").every(r=>r.productId===product.id));
 assert.equal(report.cohorts.length,12);const last=report.cohorts.at(-1);assert.equal(last.cohort,date.slice(0,7));assert.ok(last.size>0);assert.equal(last.months[0].percent,100);assert.equal(last.months[1],null);assert.equal(last.months[0].partial,true);assert.deepEqual(item.cohorts,report.cohorts);
 for(const format of ["xlsx","cohort-xlsx"]){const x=await p.request.get(url+q+"&format="+format);assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");}
 await go(p,"Advanced sales & retention");await p.getByText("Category → Product → Pack",{exact:true}).waitFor();const table=p.getByRole("table");await table.getByRole("button",{name:"oils",exact:true}).click();await p.getByText("Comparative net merchandise by product",{exact:true}).waitFor();await table.getByRole("button",{name:"Browser QA Groundnut Oil",exact:true}).click();await p.getByText("Comparative net merchandise by pack",{exact:true}).waitFor();await fit(p);await shot(p,"rd07-sales-drilldown");
 await p.getByRole("button",{name:"Retention cohorts",exact:true}).click();await p.getByText("Monthly first-purchase retention",{exact:true}).waitFor();await fit(p);await shot(p,"rd07-retention-cohorts");
 },p);
 await step("Retail scope: procurement blocked and direct online stock allocation",async()=>{
 const api=p.request,root=base+"/api/admin/",before=await db.productBatch.aggregate({where:{productId:product.id,packId:"p1"},_sum:{qty:true}});
 const retired=await db.$queryRaw`SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema=\'public\' AND table_name IN (\'Supplier\',\'StockReceipt\',\'PurchaseOrder\',\'PurchaseOrderLine\',\'ProcurementReceipt\')`;
 assert.equal(retired[0].count,0);
 await nav(p).getByLabel("Find workspace",{exact:true}).fill("Supply chain & procurement");assert.equal(await nav(p).getByRole("button",{name:"Supply chain & procurement",exact:true}).count(),0);await nav(p).getByLabel("Find workspace",{exact:true}).clear();
 assert.equal((await api.get(root+"procurement")).status(),403);
 assert.equal((await api.post(root+"procurement",{data:{action:"create"}})).status(),403);
 assert.equal((await api.get(root+"supply-chain")).status(),403);
 assert.equal((await api.post(root+"inventory-intelligence",{data:{action:"supplier",name:"Not a retail feature"}})).status(),400);
 const day=n=>new Date(Date.now()+n*86400000+19800000).toISOString().slice(0,10);
 const payload={productId:product.id,packId:"p1",batchCode:"QA-ONLINE-ALLOCATION",qty:10,mfgDate:day(-1),bestBefore:day(90)};
 assert.equal((await api.post(root+"batches",{data:{...payload,receipt:{supplierId:"blocked",reference:"QA",unitCostPaise:10}}})).status(),403);
 assert.equal((await api.post(root+"batches",{data:payload})).status(),201);
 const after=await db.productBatch.aggregate({where:{productId:product.id,packId:"p1"},_sum:{qty:true}});assert.equal(after._sum.qty,(before._sum.qty??0)+10);
 await go(p,"Inventory intelligence");await p.getByRole("button",{name:"Stock levels",exact:true}).waitFor();assert.equal(await p.getByRole("button",{name:"Suppliers",exact:true}).count(),0);assert.equal(await p.getByRole("button",{name:"Purchase receipts",exact:true}).count(),0);assert.equal(await p.getByRole("heading",{name:/Supplier receipt activity/}).count(),0);const inventoryResponse=await api.get(root+"inventory-intelligence");assert.equal(inventoryResponse.status(),200);assert.equal("supplierActivity" in (await inventoryResponse.json()).insights,false);await shot(p,"retail-online-stock");
 },p);
 await step("16v-RD09 cash journal, expense payments and financial reconciliation",async()=>{
 const url=base+"/api/admin/cash-journal",reportUrl=base+"/api/admin/financial-management",expenseUrl=base+"/api/admin/profitability",api=p.request,day=new Date(Date.now()+19800000).toISOString().slice(0,10),scope="?from="+day+"&to="+day+"&account=qa-bank";
 assert.equal((await cp.request.get(url)).status(),401);assert.equal((await cp.request.get(reportUrl+scope)).status(),401);
 const opsContext=await context();try{await loginStaff(opsContext.page,await actor("OPERATIONS","-cashbook"));assert.equal((await opsContext.page.request.get(url)).status(),403);}finally{await opsContext.ctx.close();}
 const expenseResult=await api.post(expenseUrl,{data:{action:"record",category:"marketing",amount:"100.00",date:day,reference:"QA-RD09-EXP",note:"QA expense evidence"}});assert.equal(expenseResult.status(),201);const expense=(await expenseResult.json()).expense;
 const entry=(kind,sourceId,amount,reference)=>api.post(url,{data:{action:"record",account:"QA-BANK",date:day,kind,sourceId,amount,reference,note:"QA statement evidence"}});
 const reverse=id=>api.post(url,{data:{action:"reverse",id,reason:"QA correction of statement evidence"}});
 const attempts=await Promise.all([entry("expense",expense.id,"70","QA-EXP-A"),entry("expense",expense.id,"70","QA-EXP-B")]);assert.equal(attempts.filter(r=>r.status()===201).length,1);assert.equal(attempts.filter(r=>r.status()===409).length,1);const expPay=(await attempts.find(r=>r.status()===201).json()).entry;
 assert.equal((await api.post(expenseUrl,{data:{action:"reverse",id:expense.id,reason:"QA expense correction"}})).status(),409);
 assert.equal((await entry("expense",expense.id,"30","QA-EXP-C")).status(),201);assert.equal((await entry("expense",expense.id,"1","QA-EXP-D")).status(),409);
 assert.equal((await entry("supplier","blocked","200","QA-PO-BLOCKED")).status(),403);
 assert.equal((await api.get(reportUrl+scope+"&format=procurement")).status(),400);
 // Explicit isolated fixture: reconciled bank credit already recorded, no provider transfer.
 const fixture=await makeOrder(buyer.id,"QA-RD09-BANK","placed"),payment=await db.payment.findFirstOrThrow({where:{orderId:fixture.id}});
 await db.payment.update({where:{id:payment.id},data:{status:"success",collectedAt:new Date(),feePaise:17,feeTaxPaise:0,expectedNetPaise:10000,bankNetPaise:10000,reconciled:true,settlementDate:new Date(day+"T00:00:00+05:30"),settlementRef:"QA-SETTLED"}});
 assert.equal((await entry("settlement",payment.id,"99.99","QA-SET-INVALID")).status(),409);
 assert.equal((await entry("settlement",payment.id,"100","QA-SET-CREDIT")).status(),201);assert.equal((await entry("settlement",payment.id,"100","QA-SET-REPLAY")).status(),409);
 assert.equal((await entry("other_credit",undefined,"5","qa-set-credit")).status(),409);
 const other=await entry("other_credit",undefined,"500","QA-CAPITAL");assert.equal(other.status(),201);
 const fetchReport=async()=>{const r=await api.get(reportUrl+scope);assert.equal(r.status(),200,await r.text());return r.json();};
 let report=await fetchReport();assert.equal(report.cash.credit,60000);assert.equal(report.cash.debit,10000);assert.equal(report.cash.net,50000);assert.equal(report.cash.trend.reduce((n,r)=>n+r.net,0),report.cash.net);
 const ex=report.expenses.find(e=>e.reference==="QA-RD09-EXP");assert.equal(ex.paid,10000);assert.equal(ex.outstanding,0);
 assert.ok(!report.reconciliation.some(r=>r.orderNo===fixture.orderNo));
 // Deliberately inconsistent historical payment metadata in disposable QA only.
 await db.payment.update({where:{id:payment.id},data:{bankNetPaise:9500}});
 report=await fetchReport();const excess=report.reconciliation.find(r=>r.orderNo===fixture.orderNo);assert.equal(excess.status,"unmatched");assert.equal(excess.differencePaise,-500);assert.equal(excess.journalCount,1);assert.ok(report.summary.excessJournal>=500);
 await db.payment.update({where:{id:payment.id},data:{bankNetPaise:10500}});
 report=await fetchReport();assert.equal(report.reconciliation.find(r=>r.orderNo===fixture.orderNo).differencePaise,500);assert.ok(report.summary.unmatchedBank>=500);
 await db.payment.update({where:{id:payment.id},data:{bankNetPaise:10000}});
 
 const month=await api.get(expenseUrl+"?month="+day.slice(0,7));assert.equal(month.status(),200);
 for(const format of ["cash","expenses","contribution","reconciliation"]){const x=await api.get(reportUrl+scope+"&format="+format);assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");}
 await go(p,"Management finance & cashbook");await p.getByRole("heading",{name:"Daily bank cash movement",exact:true}).waitFor();await fit(p);await shot(p,"rd09-cashbook");
 await p.getByRole("button",{name:"Reconciliation",exact:true}).click();await p.getByText("Journal excess",{exact:true}).waitFor();await p.setViewportSize({width:768,height:1024});await fit(p);await shot(p,"f06-reconciliation-tablet");await p.setViewportSize({width:390,height:844});await fit(p);await p.setViewportSize({width:1440,height:1000});
 await p.getByRole("button",{name:"Management contribution",exact:true}).click();await p.getByRole("heading",{name:"Delivered-order management contribution",exact:true}).waitFor();await fit(p);await shot(p,"rd09-contribution");
 assert.equal((await reverse(expPay.id)).status(),200);assert.equal((await reverse(expPay.id)).status(),409);report=await fetchReport();assert.equal(report.cash.debit,3000);assert.equal(report.cash.net,57000);assert.equal(report.expenses.find(e=>e.reference==="QA-RD09-EXP").outstanding,7000);
 assert.equal((await entry("other_debit",undefined,"1",expPay.reference)).status(),409);
 },p);
 await step("16w-RD10 CRM lifetime evidence, segmentation, consent and follow-up concurrency",async()=>{
 const url=base+"/api/admin/crm",api=p.request,now=new Date(),day=new Date(+now+86400000+19800000).toISOString().slice(0,10);
 assert.equal((await cp.request.get(url)).status(),401);assert.equal((await cp.request.post(url,{data:{action:"create"}})).status(),401);
 const testCustomer=await db.user.create({data:{name:"QA Retention Customer",email:"rd10-retention@example.invalid",role:"CUSTOMER",passwordHash:hash(),isVerified:true,marketingOptIn:true,marketingConsentAt:new Date(+now-100*86400000)}});
 const noConsent=await db.user.create({data:{name:"QA No Consent",email:"rd10-no-consent@example.invalid",role:"CUSTOMER",passwordHash:hash(),isVerified:true}});
 const o=await makeOrder(testCustomer.id,"QA-RD10-LIFETIME","delivered");await db.order.update({where:{id:o.id},data:{createdAt:new Date(+now-100*86400000),deliveredAt:new Date(+now-95*86400000),couponCode:"QA-RD10"}});
 const payment=await db.payment.findFirstOrThrow({where:{orderId:o.id}});await db.payment.update({where:{id:payment.id},data:{status:"partially_refunded",collectedAt:new Date(+now-95*86400000)}});
 await db.refund.create({data:{refundNo:"QA-RD10-REFUND",orderId:o.id,paymentId:payment.id,amount:10.17,status:"completed",processedAt:new Date(+now-90*86400000),reference:"QA-RD10-REF"}});
 await makeOrder(testCustomer.id,"QA-RD10-FAILED","payment_failed");
 const detail=async id=>{const r=await api.get(url+"?id="+id);assert.equal(r.status(),200,await r.text());return (await r.json()).detail;};
 let d=await detail(testCustomer.id);assert.equal(d.metrics.confirmed,1);assert.equal(d.metrics.delivered,1);assert.equal(d.metrics.segment,"Lapsed");assert.equal(d.metrics.orderValuePaise,10017);assert.equal(d.metrics.netCollectedPaise,9000);assert.equal(d.metrics.refundPaise,1017);assert.equal(d.metrics.couponOrders,1);assert.equal(d.metrics.retentionOpportunity,true);assert.equal(d.orderCount,2);assert.equal(d.metrics.products[0].units,1);
 const data={action:"create",customerId:testCustomer.id,assigneeId:owner.id,kind:"retention",dueDay:day,note:"QA retention follow-up without sending a message"};
 assert.equal((await api.post(url,{data:{...data,customerId:noConsent.id}})).status(),409);
 assert.equal((await api.post(url,{data:{...data,customerId:owner.id}})).status(),409);
 assert.equal((await api.post(url,{data:{...data,assigneeId:noConsent.id}})).status(),400);
 const competing=await Promise.all([api.post(url,{data}),api.post(url,{data})]);assert.equal(competing.filter(r=>r.status()===201).length,1);assert.equal(competing.filter(r=>r.status()===409).length,1);const task=(await competing.find(r=>r.status()===201).json()).task;
 const finish=(id,revision,status)=>api.post(url,{data:{action:"finish",id,revision,status,outcome:"QA recorded follow-up outcome"}});
 await db.user.update({where:{id:testCustomer.id},data:{marketingOptIn:false}});
 assert.equal((await finish(task.id,task.revision,"completed")).status(),409);d=await detail(testCustomer.id);assert.equal(d.metrics.marketingEligible,false);assert.equal(d.tasks[0].eligible,false);assert.equal((await finish(task.id,task.revision,"cancelled")).status(),200);assert.equal((await finish(task.id,task.revision,"cancelled")).status(),409);
 await db.user.update({where:{id:testCustomer.id},data:{marketingOptIn:true,marketingConsentAt:new Date()}});
 const service=await db.supportTicket.create({data:{ticketNo:"QA-RD10-SERVICE",userId:testCustomer.id,name:testCustomer.name,email:testCustomer.email,subject:"QA service complaint",category:"delivery",priority:"high",status:"open"}});
 assert.equal((await api.post(url,{data})).status(),409);d=await detail(testCustomer.id);assert.equal(d.metrics.openCases,1);assert.equal(d.metrics.highPriorityCases,1);assert.equal(d.metrics.retentionOpportunity,false);
 const recovery=await api.post(url,{data:{...data,kind:"service",note:"QA service recovery follow-up"}});assert.equal(recovery.status(),201);const serviceTask=(await recovery.json()).task;
 assert.equal((await finish(serviceTask.id,serviceTask.revision,"completed")).status(),200);
 await db.supportTicket.update({where:{id:service.id},data:{status:"resolved"}});
 d=await detail(testCustomer.id);assert.equal(d.metrics.retentionOpportunity,true);assert.equal(d.taskCount,2);
 const res=await api.get(url+"?q="+encodeURIComponent(testCustomer.email)+"&segment=Lapsed&mode=retention");assert.equal(res.status(),200);const portfolio=await res.json();assert.equal(portfolio.total,1);assert.equal(portfolio.customers[0].id,testCustomer.id);assert.equal(portfolio.segments.reduce((n,r)=>n+r.customers,0),portfolio.summary.accounts);
 const x=await api.get(url+"?format=xlsx&q="+encodeURIComponent(testCustomer.email));assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");
 await go(p,"Customer intelligence & retention");await p.getByRole("heading",{name:"Customer lifecycle segments",exact:true}).waitFor();await p.getByLabel("Search customer",{exact:true}).fill(testCustomer.email);await p.getByRole("button",{name:testCustomer.name,exact:true}).click();await p.getByRole("heading",{name:testCustomer.name,exact:true}).waitFor();await p.getByRole("heading",{name:"Purchase preferences",exact:true}).waitFor();await fit(p);await shot(p,"rd10-customer-360");
 await p.getByRole("button",{name:"Follow-up workbench",exact:true}).click();await p.getByRole("heading",{name:"Assigned follow-up workbench",exact:true}).waitFor();await fit(p);await shot(p,"rd10-followups");
 },p);
 await step("16x-RD11 employee governance, role restrictions, session revocation and accountability",async()=>{
 const url=base+"/api/admin/staff-governance",usersUrl=base+"/api/admin/users",api=p.request;
 assert.equal((await cp.request.get(url)).status(),401);
 assert.equal((await api.post(usersUrl,{data:{name:"Weak QA employee",email:"weak-rd11@example.invalid",password:"weakpass",role:"OPERATIONS"}})).status(),400);
 const staff=await actor("OPERATIONS","-rd11-revoke"),limited=await actor("OPERATIONS","-rd11-limited"),ownerRow=await db.user.findUniqueOrThrow({where:{id:owner.id}});
 const payload=(s,restrictions)=>({id:s.id,revision:s.staffRevision,department:"Operations",jobTitle:"QA Catalogue Coordinator",restrictions,reason:"QA verified scope and department assignment"});
 assert.equal((await api.patch(url,{data:payload(ownerRow,{products:"none"})})).status(),400);
 assert.equal((await api.patch(url,{data:payload(staff,{dashboard:"none"})})).status(),400);
 assert.equal((await api.patch(url,{data:payload(staff,{users:"view"})})).status(),400);
 assert.equal((await api.patch(url,{data:payload(staff,{payments:"manage"})})).status(),400);
 const oldContext=await context();try{
  await loginStaff(oldContext.page,staff);assert.equal((await oldContext.page.request.get(base+"/api/admin/products")).status(),200);
  assert.equal((await oldContext.page.request.get(url)).status(),403);
  const body=payload(staff,{products:"view",inventory:"none",orders:"none"});
  const competing=await Promise.all([api.patch(url,{data:body}),api.patch(url,{data:body})]);assert.equal(competing.filter(r=>r.status()===200).length,1);assert.equal(competing.filter(r=>r.status()===409).length,1);
  const updated=await db.user.findUniqueOrThrow({where:{id:staff.id}});assert.equal(updated.sessionEpoch,staff.sessionEpoch+1);assert.equal(updated.staffRevision,staff.staffRevision+1);assert.equal(updated.department,"Operations");
  assert.equal((await oldContext.page.request.get(base+"/api/auth/me")).status(),401);
 }finally{await oldContext.ctx.close();}
 assert.equal((await api.patch(url,{data:payload(limited,{products:"view",inventory:"none",orders:"none"})})).status(),200);
 const restricted=await context();try{
  await loginStaff(restricted.page,limited);
  const me=await restricted.page.request.get(base+"/api/auth/me").then(r=>r.json());
  assert.ok(me.modules.includes("products"));assert.ok(!me.manageableModules.includes("products"));assert.ok(!me.modules.includes("inventory"));assert.ok(!me.modules.includes("orders"));
  await nav(restricted.page).getByLabel("Find workspace",{exact:true}).fill("Orders");assert.equal(await nav(restricted.page).getByRole("button",{name:"Orders",exact:true}).count(),0);await nav(restricted.page).getByLabel("Find workspace",{exact:true}).fill("Categories & catalogue import");assert.equal(await nav(restricted.page).getByRole("button",{name:"Categories & catalogue import",exact:true}).count(),0);await nav(restricted.page).getByLabel("Find workspace",{exact:true}).clear();
  assert.equal((await restricted.page.request.get(base+"/api/admin/products")).status(),200);
  assert.equal((await restricted.page.request.patch(base+"/api/admin/products/"+product.id,{data:{name:"QA unauthorized edit"}})).status(),403);
  assert.equal((await restricted.page.request.get(base+"/api/admin/catalogue-prices?view=history")).status(),403);
  assert.equal((await restricted.page.request.get(base+"/api/admin/inventory-intelligence")).status(),403);
  assert.equal((await restricted.page.request.get(base+"/api/admin/orders")).status(),403);
  assert.equal((await restricted.page.request.get(url)).status(),403);
  assert.equal((await restricted.page.request.get(base+"/api/orders/"+packing.id+"/invoice")).status(),403);
 }finally{await restricted.ctx.close();}
 const r=await api.get(url+"?days=30");assert.equal(r.status(),200);const report=await r.json(),row=report.staff.find(s=>s.id===limited.id),ownerMetric=report.staff.find(s=>s.id===owner.id);
 assert.equal(row.department,"Operations");assert.equal(row.permissions.find(p=>p.module==="products").effective,"view");assert.equal(row.permissions.find(p=>p.module==="inventory").effective,"none");assert.equal(row.permissions.find(p=>p.module==="dashboard").effective,"manage");assert.ok(ownerMetric.activity.actions>0);assert.ok(ownerMetric.activity.completed>=1);
 assert.equal((await api.get(url+"?format=xlsx").then(r=>r.body())).subarray(0,2).toString(),"PK");
 const audit=await db.auditLog.findFirstOrThrow({where:{entityId:limited.id,action:"staff.governance_update"}});assert.ok(!JSON.stringify(audit).includes(limited.passwordHash));assert.ok(!JSON.stringify(audit).includes(limited.totpSecret));
 await go(p,"Employee governance & accountability");await p.getByRole("heading",{name:"Employee accountability register",exact:true}).waitFor();await p.getByRole("textbox",{name:"Search staff",exact:true}).fill(limited.email);await p.getByRole("button",{name:"Edit governance",exact:true}).click();await p.getByLabel("Restriction products",{exact:true}).waitFor();assert.equal(await p.getByLabel("Restriction products",{exact:true}).inputValue(),"view");await fit(p);await shot(p,"rd11-governance");
 },p);
 await step("16y-RD12 customer purchase history, repeat basket, refund receipts and notifications",async()=>{
 const url=base+"/api/account/purchases",now=new Date();
 assert.equal((await p.request.get(url)).status(),403);
 assert.equal((await cp.request.get(url+"?mode=repeat&order="+secretOrder.id)).status(),404);
 const itemProduct=await db.product.create({data:{name:"QA Repeat Essentials",slug:"qa-repeat-essentials",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"repeat-pack",label:"1 L",price:135.27}])}});
 const stock=await db.productBatch.create({data:{productId:itemProduct.id,packId:"repeat-pack",packLabel:"1 L",sku:"QA-REPEAT",batchCode:"QA-RD12-BATCH",qty:5,bestBefore:new Date(+now+90*86400000),mfgDate:new Date(+now-86400000)}});
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-RD12-PURCHASE",customerName:"QA recipient",phone:"9999999999",address:"QA fixture address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:300.51,shipping:0,total:300.51,status:"delivered",deliveredAt:now,invoiceNo:"QA-RD12-INVOICE",invoiceAt:now,items:{create:{name:itemProduct.name,packLabel:"1 L",qty:3,qtyCancelled:1,qtyReturned:1,unitPrice:100.17,lineTotal:300.51,productId:itemProduct.id,batchId:stock.id}},payments:{create:{method:"cod",amount:300.51,status:"partially_refunded",collectedAt:now}}},include:{payments:true}});
 const refund=await db.refund.create({data:{orderId:order.id,paymentId:order.payments[0].id,refundNo:"QA-RD12-REFUND",amount:100.17,status:"completed",processedAt:now,reference:"QA-RD12-BANK"}});
 const pending=await db.refund.create({data:{orderId:order.id,paymentId:order.payments[0].id,refundNo:"QA-RD12-PENDING",amount:20,status:"pending"}});
 const get=async query=>{const r=await cp.request.get(url+query);assert.equal(r.status(),200,await r.text());return r.json();};
 const quote=await get("?mode=repeat&order="+order.id);assert.equal(quote.lines.length,1);assert.equal(quote.lines[0].quantity,1);assert.equal(quote.lines[0].item.unitPrice,135.27);assert.equal(quote.lines[0].requested,1);
 const overview=await get("");assert.ok(overview.returnEligible.includes(order.id));assert.ok(overview.refunds.some(r=>r.id===refund.id&&r.orderNo===order.orderNo));
 assert.equal((await cp.request.get(base+"/api/orders/"+order.orderNo+"/invoice?credit="+refund.id)).status(),200);assert.equal((await cp.request.get(base+"/api/orders/"+order.orderNo+"/invoice?credit="+pending.id)).status(),404);
 const beforeOrders=await db.order.count({where:{userId:buyer.id}});await cp.goto(base+"/account?tab=orders&order="+order.id);await cp.getByRole("dialog").getByRole("button",{name:"Buy again",exact:true}).click();await cp.getByRole("heading",{name:"Review repeat purchase",exact:true}).waitFor();await shot(cp,"rd12-repeat-purchase");
 cp.once("dialog",dialog=>dialog.accept());await cp.getByRole("button",{name:"Add available items to basket",exact:true}).click();await cp.waitForFunction(()=>JSON.parse(localStorage.getItem("dhara-cart")||"{}").state?.items?.some(i=>i.name==="QA Repeat Essentials"&&i.qty===1&&i.unitPrice===135.27));assert.equal(await db.order.count({where:{userId:buyer.id}}),beforeOrders);
 await db.product.update({where:{id:itemProduct.id},data:{isActive:false}});assert.equal((await get("?mode=repeat&order="+order.id)).lines[0].item,null);await db.product.update({where:{id:itemProduct.id},data:{isActive:true}});
 await cp.goto(base+"/account?tab=returns");await cp.getByRole("heading",{name:"Refund history",exact:true}).waitFor();assert.ok(await cp.locator('a[href*="credit='+refund.id+'"]').count());await fit(cp);await shot(cp,"rd12-refund-history");
 const own=await db.notification.create({data:{userId:buyer.id,type:"system",title:"QA RD12 notification",body:"QA notice"}}),foreign=await db.notification.create({data:{userId:other.id,type:"system",title:"QA private notice",body:"QA private notice"}});
 await db.notification.createMany({data:Array.from({length:55},(_,i)=>({userId:buyer.id,type:"system",title:"QA RD12 notice "+i,body:"QA notice"}))});
 const nurl=base+"/api/account/notifications",n1=await cp.request.get(nurl+"?unread=1").then(r=>r.json()),n2=await cp.request.get(nurl+"?unread=1&page=2").then(r=>r.json());assert.ok(n1.unread>=56);assert.equal(n1.notifications.length,50);assert.ok(n2.notifications.length>=6);assert.ok(!n1.notifications.some(n=>n.id===foreign.id));
 assert.equal((await cp.request.patch(nurl,{data:{ids:[own.id,foreign.id]}})).status(),200);assert.equal((await db.notification.findUniqueOrThrow({where:{id:own.id}})).read,true);assert.equal((await db.notification.findUniqueOrThrow({where:{id:foreign.id}})).read,false);
 await cp.goto(base+"/account?tab=notifications");await cp.getByRole("button",{name:"Unread only",exact:true}).click();await cp.getByRole("button",{name:"Mark all read",exact:true}).click();await cp.getByText("0 unread notifications",{exact:true}).waitFor();assert.equal(await db.notification.count({where:{userId:buyer.id,read:false}}),0);await shot(cp,"rd12-notifications");
 await cp.goto(base+"/account");await cp.getByRole("button",{name:"Show suggestions",exact:true}).click();await cp.getByRole("link",{name:/QA Repeat Essentials/}).waitFor();await fit(cp);await shot(cp,"rd12-suggestions");
 },cp);
 await step("16z-RD13 consent, actual checkout attribution, campaign reports and SEO readiness",async()=>{
 const url=base+"/api/store/commerce-visit",reportUrl=base+"/api/admin/marketing-intelligence",now=new Date(),day=new Date(+now+19800000).toISOString().slice(0,10),scope="?from="+day+"&to="+day;
 assert.equal((await cp.request.get(reportUrl)).status(),401);
 const event=(token,action,channel)=>cp.request.post(url,{data:{token,action,...(channel?{channel}:{})}});
 assert.equal((await event(randomUUID(),"start","private@example.invalid")).status(),400);
 const abandoned=randomUUID();assert.equal((await event(abandoned,"begin_checkout")).status(),200);assert.equal(await db.commerceVisit.findUnique({where:{id:createHash("sha256").update("dhara-commerce-visit:"+abandoned).digest("hex")}}),null);
 await cp.goto(base+"?utm_medium=email");await cp.getByRole("button",{name:"Reject analytics",exact:true}).click();assert.equal(await cp.evaluate(()=>sessionStorage.getItem("dhara-commerce-visit-v1")),null);
 await cp.getByRole("button",{name:"Manage analytics preferences",exact:true}).click();await cp.getByRole("button",{name:"Accept analytics",exact:true}).click();
 await cp.waitForFunction(()=>!!sessionStorage.getItem("dhara-commerce-visit-v1"));const token=await cp.evaluate(()=>JSON.parse(sessionStorage.getItem("dhara-commerce-visit-v1")).token),id=createHash("sha256").update("dhara-commerce-visit:"+token).digest("hex");
 await cp.waitForFunction(async()=>{const t=JSON.parse(sessionStorage.getItem("dhara-commerce-visit-v1"));return !!t?.token;});
 // Explicit API checks of stage idempotence; browser opt-in established above.
 for(const action of ["start","view_item","add_to_cart","begin_checkout","begin_checkout"])assert.equal((await event(token,action,"email")).status(),200);
 const visit=await db.commerceVisit.findUniqueOrThrow({where:{id}});assert.equal(visit.channel,"email");assert.ok(visit.checkoutAt&&visit.basketAt&&visit.viewedAt);
 const sku=await db.product.findUniqueOrThrow({where:{slug:"qa-repeat-essentials"}}),price=JSON.parse(sku.packs)[0].price,checkoutKey=randomUUID(),payload={customerName:"QA marketing checkout",phone:"9999999999",address:"QA marketing address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:sku.id,packId:"repeat-pack",qty:1,expectedUnitPrice:price}]};
 const orderResponse=await cp.request.post(base+"/api/orders",{headers:{"idempotency-key":checkoutKey,"x-commerce-visit":token},data:payload});assert.equal(orderResponse.status(),201,await orderResponse.text());const order=await orderResponse.json();
 assert.equal((await db.commerceVisitOrder.findUniqueOrThrow({where:{orderId:order.orderId}})).visitId,id);
 const replay=await cp.request.post(base+"/api/orders",{headers:{"idempotency-key":checkoutKey,"x-commerce-visit":token},data:payload});assert.equal(replay.status(),200);assert.equal(await db.commerceVisitOrder.count({where:{visitId:id}}),1);
 // A closed campaign uses a prior-day fixture with precise captured/refunded evidence.
 const priorDay=new Date(+now-86400000+19800000).toISOString().slice(0,10),start=new Date(priorDay+"T00:00:00+05:30"),end=new Date(+start+86400000);
 const newBuyer=await db.user.create({data:{name:"QA RD13 campaign buyer",email:"qa-rd13-campaign@example.invalid",role:"CUSTOMER",passwordHash:hash(),isVerified:true}});
 const fixture=await makeOrder(newBuyer.id,"QA-RD13-CAMPAIGN","delivered");await db.order.update({where:{id:fixture.id},data:{createdAt:new Date(+start+3600000),deliveredAt:new Date(+start+7200000),couponCode:"QA-RD13-CAMP",discount:5.17}});
 const fp=await db.payment.findFirstOrThrow({where:{orderId:fixture.id}});await db.payment.update({where:{id:fp.id},data:{status:"partially_refunded",collectedAt:new Date(+start+7200000)}});
 await db.refund.create({data:{refundNo:"QA-RD13-CAMPAIGN-REF",orderId:fixture.id,paymentId:fp.id,amount:10.17,status:"completed",processedAt:new Date(+start+10800000),reference:"QA-RD13-CAMP"}});
 await db.marketingCampaign.create({data:{name:"QA RD13 campaign",channel:"email",couponCode:"QA-RD13-CAMP",startsAt:start,endsAt:end,spendPaise:5000}});
 const campaignReport=await p.request.get(reportUrl+"?from="+priorDay+"&to="+priorDay);assert.equal(campaignReport.status(),200,await campaignReport.text());const c=(await campaignReport.json()).campaigns.find(c=>c.coupon==="QA-RD13-CAMP");
 assert.equal(c.orders,1);assert.equal(c.newBuyers,1);assert.equal(c.orderValuePaise,10017);assert.equal(c.netCollectedPaise,9000);assert.equal(c.discountPaise,517);assert.equal(c.spendPaise,5000);assert.equal(c.fullWindow,"yes");assert.equal(c.costPerNewBuyerPaise,5000);assert.equal(c.orderValueToSpend,10017/5000);
 const r=await p.request.get(reportUrl+scope);assert.equal(r.status(),200,await r.text());const report=await r.json(),email=report.funnel.channels.find(c=>c.channel==="email");assert.equal(email.visits,1);assert.equal(email.converted,1);assert.equal(email.orders,1);assert.equal(email.orderValuePaise,Math.round(order.total*100));assert.equal(email.netCollectedPaise,0);assert.equal(email.conversion,100);assert.ok(report.confirmedOrders>=report.funnel.summary.orders);assert.equal(report.seo.indexingAllowed,false);assert.equal(report.seo.publicFeedEnabled,false);assert.ok(report.seo.rows.some(x=>x.issues.includes("HTTPS product image required")));assert.equal((await cp.request.get(base+"/api/merchant-feed")).status(),404);
 assert.ok(report.productRows.some(x=>x.product===sku.name&&x.attributedOrders>=1&&x.orderedUnits>=1));
 for(const format of ["channels","campaigns","seo","acquisition","products"]){const x=await p.request.get(reportUrl+scope+"&format="+format);assert.equal(x.status(),200);assert.equal((await x.body()).subarray(0,2).toString(),"PK");}
 await go(p,"Marketing intelligence & SEO");await p.getByRole("heading",{name:"Measured shopping stages",exact:true}).waitFor();await fit(p);await shot(p,"rd13-funnel");await p.getByRole("button",{name:"SEO & product feed",exact:true}).click();await p.getByRole("heading",{name:"Technical SEO & merchant feed readiness",exact:true}).waitFor();await fit(p);await shot(p,"rd13-seo");
 await cp.getByRole("button",{name:"Manage analytics preferences",exact:true}).click();const withdrawal=cp.waitForResponse(r=>r.url().endsWith("/api/store/commerce-visit")&&r.request().postDataJSON()?.action==="withdraw");await cp.getByRole("button",{name:"Reject analytics",exact:true}).click();assert.equal((await withdrawal).status(),200);assert.equal(await db.commerceVisit.findUnique({where:{id}}),null);assert.equal(await db.commerceVisitOrder.count({where:{visitId:id}}),0);assert.ok(await db.order.findUnique({where:{id:order.orderId}}));
 await db.commerceVisit.create({data:{id:"expired-rd13-visit",channel:"direct",startedAt:new Date(+now-31*86400000)}});const cron=await fetch(base+"/api/cron/maintenance",{headers:{authorization:"Bearer "+cronKey}});assert.equal(cron.status,200);assert.equal(await db.commerceVisit.findUnique({where:{id:"expired-rd13-visit"}}),null);
 },p);
 await step("16za-RD14 executive comparisons, linked workbook and scheduled snapshot concurrency",async()=>{
 const url=base+"/api/admin/executive-report",now=new Date(),day=new Date(+now+19800000).toISOString().slice(0,10),start=new Date(day+"T00:00:00+05:30"),end=new Date(+start+86400000),scope="?from="+day+"&to="+day;
 assert.equal((await cp.request.get(url+scope)).status(),401);
 const opsContext=await context();try{await loginStaff(opsContext.page,await actor("OPERATIONS","-rd14"));assert.equal((await opsContext.page.request.get(url+scope)).status(),403);}finally{await opsContext.ctx.close();}
 const r=await p.request.get(url+scope);assert.equal(r.status(),200,await r.text());const report=await r.json(),where={gte:start,lt:end},confirmed=await db.order.findMany({where:{createdAt:where,status:{notIn:["cancelled","payment_pending","payment_failed"]}},select:{total:true}}),collections=await db.payment.findMany({where:{collectedAt:where,status:{in:["success","partially_refunded","refunded"]}},select:{amount:true}}),refunds=await db.refund.findMany({where:{processedAt:where,status:"completed"},select:{amount:true}});
 const excludedRetailMetrics=["openPurchaseOrders","remainingCommitmentPaise","receivedUnpaidPaise","excessAdvancePaise"];for(const key of excludedRetailMetrics)assert.ok(!(key in report.snapshot));assert.ok("sellableBatchUnits" in report.snapshot);assert.ok("expiring30Units" in report.snapshot);
 const sum=rows=>rows.reduce((n,v)=>n+Math.round(v*100),0);
 assert.equal(report.kpis.orders.current,confirmed.length);assert.equal(report.kpis.orderValuePaise.current,sum(confirmed.map(o=>o.total)));assert.equal(report.kpis.netCollectionsPaise.current,sum(collections.map(o=>o.amount))-sum(refunds.map(o=>o.amount)));
 assert.equal(report.current.length,1);assert.equal(report.previous.length,1);assert.equal(report.current[0].day,day);assert.equal(report.sourceRows.reduce((n,s)=>n+s.orders,0),confirmed.length);assert.equal(report.sourceRows.reduce((n,s)=>n+s.valuePaise,0),report.kpis.orderValuePaise.current);
 const bank=await db.cashJournalEntry.findMany({where:{bookedAt:where,reversedAt:null}});assert.equal(report.kpis.netBankMovementPaise.current,bank.reduce((n,e)=>n+e.amountPaise*(["settlement","other_credit"].includes(e.kind)?1:-1),0));
 assert.equal((await p.request.get(url+"?from=2025-01-01&to="+day)).status(),400);
 const x=await p.request.get(url+scope+"&format=xlsx");assert.equal(x.status(),200);const bytes=await x.body();assert.equal(bytes.subarray(0,2).toString(),"PK");const raw=bytes.toString("utf8");assert.ok(raw.includes('name="Current daily"'));assert.ok(raw.includes('name="Previous daily"'));assert.ok(raw.includes('name="Current operations"'));for(const key of excludedRetailMetrics)assert.ok(!raw.includes(key));assert.ok(raw.includes("<f>SUM(&apos;Current daily&apos;!B2:B2)</f>"));
 const sched=await p.request.post(url,{data:{action:"create",name:"QA Daily Executive",cadence:"daily"}});assert.equal(sched.status(),201);const schedule=(await sched.json()).schedule;
 const cron=()=>fetch(base+"/api/cron/maintenance",{headers:{authorization:"Bearer "+cronKey}});
 const attempts=await Promise.all([cron(),cron()]);assert.ok(attempts.every(r=>r.status===200));const readiness=await p.request.get(base+"/api/admin/integration-status");assert.equal(readiness.status(),200);const evidence=await readiness.json();assert.equal(evidence.maintenance.status,"success");assert.ok(evidence.maintenance.lastSuccessAt);assert.equal(evidence.maintenance.stale,false);assert.equal((await cp.request.get(base+"/api/admin/integration-status")).status(),401);assert.ok(!JSON.stringify(evidence).includes(cronKey));const local=new Date(Date.now()+19800000);
 if(local.getUTCHours()>=6){const runs=await db.executiveReportRun.findMany({where:{scheduleId:schedule.id}});assert.equal(runs.length,1);const run=runs[0],snapshot=JSON.parse(run.snapshot);assert.equal(snapshot.scope.from,snapshot.scope.to);const saved=await p.request.get(url+"?run="+run.id);assert.equal(saved.status(),200);assert.deepEqual(await saved.json(),snapshot);assert.equal((await p.request.get(url+"?run="+run.id+"&format=xlsx")).status(),200);assert.equal((await cp.request.get(url+"?run="+run.id)).status(),401);assert.equal((await cron()).status,200);assert.equal(await db.executiveReportRun.count({where:{scheduleId:schedule.id}}),1);}
 const paused=await p.request.post(url,{data:{action:"toggle",id:schedule.id,revision:schedule.revision,active:false,reason:"QA schedule pause"}});assert.equal(paused.status(),200);assert.equal((await p.request.post(url,{data:{action:"toggle",id:schedule.id,revision:schedule.revision,active:true,reason:"QA stale schedule update"}})).status(),409);
 await go(p,"Executive reporting");await p.getByRole("heading",{name:"Management period comparison",exact:true}).waitFor();await fit(p);await shot(p,"rd14-executive-overview");
 assert.equal(await p.getByText("Open purchase orders",{exact:true}).count(),0);await p.getByRole("button",{name:/Sellable units/}).click();await p.getByRole("heading",{name:"Inventory intelligence",exact:true}).first().waitFor();await go(p,"Executive reporting");await p.getByRole("heading",{name:"Management period comparison",exact:true}).waitFor();
 await p.getByRole("button",{name:"Scheduled reports",exact:true}).click();await p.getByRole("heading",{name:"Scheduled executive reports",exact:true}).waitFor();await p.getByText("QA Daily Executive",{exact:true}).first().waitFor();await fit(p);await shot(p,"rd14-scheduled-reports");
 },p);
 await step("16zb-RD15 enterprise dashboard filters and responsive evidence",async()=>{
 await p.setViewportSize({width:1440,height:1000});await go(p,"Overview");
 await p.getByLabel("Trend measure").selectOption("orders");await p.getByRole("button",{name:"Show trend data",exact:true}).click();await p.getByText("Daily trend evidence",{exact:true}).waitFor();await fit(p);await shot(p,"rd15-overview-trend");await p.getByRole("button",{name:"Hide trend data",exact:true}).click();
 await go(p,"Executive reporting");await p.getByRole("heading",{name:"Management period comparison",exact:true}).waitFor();
 const quick=p.waitForResponse(r=>r.url().includes("/api/admin/executive-report?from=")&&r.ok());await p.getByRole("button",{name:"Last 7 days",exact:true}).click();const report=await (await quick).json();assert.equal(report.current.length,7);assert.equal(report.previous.length,7);
 await p.getByLabel("Chart measure").selectOption("orders");await p.getByRole("button",{name:"Show chart data",exact:true}).click();await p.getByText("Confirmed orders — daily evidence",{exact:true}).waitFor();await fit(p);await shot(p,"rd15-executive-comparison");
 for(const width of [1024,768,390]){await p.setViewportSize({width,height:844});await fit(p);await shot(p,"rd15-executive-"+width);}
 await p.setViewportSize({width:1440,height:1000});await p.getByRole("button",{name:"Hide chart data",exact:true}).click();
 },p);
 await step("16zc-RD15 module chart evidence and responsive administration",async()=>{
 const modules=[["Sales & customer intelligence","Sales trend"],["Finance Command Centre","Financial movement"],["Management finance & cashbook","Bank cash movement"],["Customer intelligence & retention","Lifecycle segments"],["Marketing intelligence & SEO","Measured shopping stages"],["Order & Logistics Command Centre","Logistics trend"]];
 for(const [label,evidence] of modules){
  await p.setViewportSize({width:1440,height:1000});await go(p,label);
  const summary=p.getByText("Show "+evidence.toLowerCase()+" data",{exact:true});await summary.waitFor();await summary.click();
  await p.getByRole("table").filter({has:p.getByText(evidence,{exact:true})}).first().waitFor();
  await fit(p);await shot(p,"rd15-"+evidence.toLowerCase().replaceAll(" ","-")+"-desktop");
  await p.setViewportSize({width:390,height:844});await fit(p);await shot(p,"rd15-"+evidence.toLowerCase().replaceAll(" ","-")+"-mobile");
 }
 await p.setViewportSize({width:1440,height:1000});
 },p);
 await step("16zd-RD15 executive channel rank and customer quick navigation",async()=>{
 await go(p,"Executive reporting");await p.getByRole("heading",{name:"Sales source breakdown",exact:true}).waitFor();
 await p.getByLabel("Rank sales sources by").selectOption("orders");const first=p.getByRole("button",{name:/^Filter source /}).first();
 if(await first.count()){await first.click();assert.equal(await first.getAttribute("aria-pressed"),"true");await p.getByRole("button",{name:"Clear source filter"}).click();assert.equal(await first.getAttribute("aria-pressed"),"false");}
 await fit(p);await shot(p,"rd15-source-ranking");
 await cp.goto(base+"/account");await cp.getByRole("heading",{name:"Welcome to My Dhara"}).waitFor();
 await cp.getByRole("button",{name:/^Total Orders:.*open orders/}).click();assert.equal(await cp.getByRole("tab",{name:/^Orders/}).getAttribute("aria-selected"),"true");await fit(cp);
 await cp.getByRole("tab",{name:"Overview",exact:true}).click();await cp.getByRole("button",{name:/^Pending Refund:.*open returns and refunds/}).click();assert.equal(await cp.getByRole("tab",{name:"Returns & Refunds",exact:true}).getAttribute("aria-selected"),"true");await fit(cp);await shot(cp,"rd15-customer-quick-access");
 },p);
 await step("16ze-RD15 transactional workspace filters and mobile editors",async()=>{
 await p.setViewportSize({width:1440,height:1000});await go(p,"Bundle management");
 await p.getByLabel("Search saved bundles").fill("no-matching-bundle-rd15");await p.getByText("No matching bundle plans.",{exact:true}).waitFor();await p.getByLabel("Search saved bundles").fill("");
 await p.getByLabel("Bundle state").selectOption("published");assert.equal(await p.getByLabel("Bundle state").inputValue(),"published");await p.getByLabel("Bundle state").selectOption("all");await fit(p);await shot(p,"rd15-bundle-workbench");
 await p.setViewportSize({width:390,height:844});await fit(p);await shot(p,"rd15-bundle-mobile");await p.setViewportSize({width:1440,height:1000});
 await go(p,"Bulk price revisions");const approval=p.getByRole("button",{name:/^Awaiting approval/});await approval.click();assert.equal(await p.getByLabel("Revision status").inputValue(),"submitted");await approval.click();assert.equal(await p.getByLabel("Revision status").inputValue(),"all");await fit(p);await shot(p,"rd15-price-approval");
 for(const label of ["Categories & catalogue import","Promotion engine","Coupons & offers","Inventory & batches","Payments & collections","Returns & replacements","Employees & access"]){
  await go(p,label);await p.setViewportSize({width:390,height:844});await fit(p);await shot(p,"rd15-transaction-"+label.toLowerCase().replace(/[^a-z0-9]+/g,"-"));await p.setViewportSize({width:1440,height:1000});
 }
 await go(p,"Product catalogue");await p.getByRole("button",{name:"New product",exact:true}).click();await p.getByRole("dialog").waitFor();await p.setViewportSize({width:390,height:844});await fit(p);const editor=await p.getByRole("dialog").boundingBox();assert.ok(editor&&editor.x>=-1&&editor.x+editor.width<=391);await shot(p,"rd15-product-editor-mobile");await p.keyboard.press("Escape");await p.getByRole("dialog").waitFor({state:"hidden"});await p.setViewportSize({width:1440,height:1000});
 },p);
 await step("16zf-RD15 financial heatmap, retention measures and online expiry filter",async()=>{
 await p.setViewportSize({width:1440,height:1000});await go(p,"Executive reporting");await p.getByRole("heading",{name:"Daily financial & commerce heatmap"}).waitFor();
 const heat=p.getByRole("table",{name:"Daily financial and commerce evidence"});await heat.waitFor();assert.equal(await heat.locator("tbody tr").count(),8);
 await p.getByLabel("Heatmap period").selectOption("previous");assert.equal(await p.getByLabel("Heatmap period").inputValue(),"previous");await fit(p);await shot(p,"rd15-financial-heatmap");
 await p.setViewportSize({width:390,height:844});await fit(p);await shot(p,"rd15-financial-heatmap-mobile");await p.setViewportSize({width:1440,height:1000});
 await go(p,"Advanced sales & retention");await p.getByRole("button",{name:"Retention cohorts",exact:true}).click();await p.getByLabel("Cohort measure").selectOption("customers");assert.equal(await p.getByLabel("Cohort measure").inputValue(),"customers");await fit(p);await shot(p,"rd15-cohort-accounts");
 await go(p,"Inventory intelligence");const expiryTab=p.getByRole("button",{name:"Expiry & ageing",exact:true});await expiryTab.click();assert.equal(await expiryTab.getAttribute("aria-pressed"),"true");const expiryTable=p.getByRole("table",{name:"Online batch expiry and ageing",exact:true});await expiryTable.waitFor();await expiryTable.locator("thead th[scope=col]").filter({hasText:"Days to expiry"}).waitFor();await p.getByPlaceholder("Filter visible records").fill("QA-ONLINE-ALLOCATION");const expiryBatch=expiryTable.getByRole("button",{name:"QA-ONLINE-ALLOCATION",exact:true});await expiryBatch.waitFor();assert.equal(await expiryTable.locator("tbody tr").count(),1);await fit(p);await shot(p,"retail-online-ageing");
 },p);
 await step("QA03 stale shipping, invalid PIN and pre-dispatch cancellation",async()=>{
  const root=base+"/api/admin/settings",api=p.request,prior=(await api.get(root).then(r=>r.json())).settings;
  const data={customerName:"QA policy buyer",phone:"9999999999",address:"QA policy regression address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:product.id,packId:"p1",qty:1,expectedUnitPrice:100.17}]};
  const post=payload=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:payload});
  const stock=async()=>db.productBatch.findMany({where:{productId:product.id,packId:"p1"},select:{id:true,qty:true},orderBy:{id:"asc"}});
  const initial=await stock(),count=await db.order.count({where:{address:data.address}});
  try{
   assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:79,freeShippingThreshold:999}})).status(),200);
   const stale=await post({...data,expectedShipping:59});assert.equal(stale.status(),409);assert.match((await stale.json()).error,/Delivery charges changed/);
   assert.equal((await post({...data,pincode:"000000",expectedShipping:79})).status(),400);
   assert.deepEqual(await stock(),initial);assert.equal(await db.order.count({where:{address:data.address}}),count);
   const fresh=await post({...data,expectedShipping:79});assert.equal(fresh.status(),201,await fresh.text());
   const created=await fresh.json();assert.equal(created.shipping,79);
   const lines=await db.orderItem.findMany({where:{orderId:created.orderId},select:{batchId:true,qty:true}});
   assert.equal(lines.length,1);assert.equal(lines[0].qty,1);assert.ok(initial.some(b=>b.id===lines[0].batchId&&b.qty>=1));
   assert.deepEqual(await stock(),initial.map(b=>({...b,qty:b.qty-(b.id===lines[0].batchId?1:0)})));
   await db.order.update({where:{id:created.orderId},data:{status:"ready"}});
   const detail=base+"/api/orders/"+created.orderId;
   assert.equal((await cp.request.get(detail).then(r=>r.json())).order.canCancel,true);
   const cancel=await cp.request.patch(detail,{data:{action:"cancel",reason:"QA pre-dispatch cancellation"}});assert.equal(cancel.status(),200,await cancel.text());
   assert.deepEqual(await stock(),initial);assert.equal((await db.order.findUniqueOrThrow({where:{id:created.orderId}})).status,"cancelled");
   assert.equal((await cp.request.patch(detail,{data:{action:"cancel",reason:"QA duplicate cancellation"}} )).status(),409);assert.deepEqual(await stock(),initial);
  }finally{assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },cp);
 await step("QA04 return eligibility, mixed replacement refund and payout reference integrity",async()=>{
  const root=base+"/api/admin/settings",prior=(await p.request.get(root).then(r=>r.json())).settings.returnWindowDays;
  for(const route of ["returns","refunds"]){assert.equal((await p.request.get(base+"/api/admin/"+route+"?page=NaN")).status(),400);assert.equal((await p.request.get(base+"/api/admin/"+route+"?pageSize=101")).status(),400);}
  const prod=await db.product.create({data:{name:"QA Return Policy Oil",slug:"qa-return-policy-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"qa4",label:"1 L",price:100}])}});
  const stock=await db.productBatch.create({data:{productId:prod.id,packId:"qa4",packLabel:"1 L",sku:"QA04-1L",batchCode:"QA04-RETURN",qty:10,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
  const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA04-MIXED-RETURN",customerName:"QA buyer",phone:"9999999999",address:"QA return fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:200,shipping:0,total:200,status:"delivered",deliveredAt:new Date(Date.now()-10*86400000),items:{create:{name:prod.name,packLabel:"1 L",qty:2,unitPrice:100,lineTotal:200,productId:prod.id,batchId:stock.id}},payments:{create:{method:"cod",amount:200,status:"success"}}}});
  const detail=base+"/api/orders/"+order.id,overview=base+"/api/account/purchases?mode=overview",returnApi=base+"/api/returns";
  const eligible=async expected=>{assert.equal((await cp.request.get(detail).then(r=>r.json())).order.canReturn,expected);assert.equal((await cp.request.get(overview).then(r=>r.json())).returnEligible.includes(order.id),expected);};
  const req=type=>cp.request.post(returnApi,{data:{orderId:order.id,type,reason:"damaged",items:[{name:prod.name,packLabel:"1 L",qty:1}]}});
  const act=(id,data)=>p.request.patch(base+"/api/admin/returns?id="+id,{data});
  try{
   assert.equal((await p.request.patch(root,{data:{returnWindowDays:7}})).status(),200);await eligible(false);assert.equal((await req("return")).status(),409);
   assert.equal((await p.request.patch(root,{data:{returnWindowDays:14}})).status(),200);await eligible(true);
   const rep=await req("replacement");assert.equal(rep.status(),201,await rep.text());const replacement=(await rep.json()).request;await eligible(false);
   for(const status of ["approved","picked_up"])assert.equal((await act(replacement.id,{status})).status(),200);
   assert.equal((await act(replacement.id,{status:"replacement_shipped"})).status(),400);
   assert.equal((await act(replacement.id,{status:"replacement_shipped",courier:"QA courier",trackingNumber:"QA04-TRACK"})).status(),200);
   assert.equal((await act(replacement.id,{status:"completed"})).status(),200);
   assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:stock.id}})).qty,9);await eligible(true);
   const ret=await req("return");assert.equal(ret.status(),201,await ret.text());const returned=(await ret.json()).request;assert.equal(returned.refundable,100);
   for(const status of ["approved","picked_up","completed"])assert.equal((await act(returned.id,{status})).status(),200);
   assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).status,"delivered");await eligible(false);
   assert.equal((await act(returned.id,{status:"completed"})).status(),409);
   const refund=await db.refund.findFirstOrThrow({where:{returnId:returned.id}}),refundApi=base+"/api/admin/refunds?id="+refund.id;
   for(const status of ["approved","processing"])assert.equal((await p.request.patch(refundApi,{data:{status}})).status(),200);
   assert.equal((await p.request.patch(refundApi,{data:{status:"completed",reference:" "}})).status(),400);
   assert.equal((await p.request.patch(refundApi,{data:{status:"completed",reference:"QA04-MANUAL-REF"}})).status(),200);
   assert.equal((await p.request.patch(refundApi,{data:{status:"completed",reference:"QA04-MANUAL-REF"}})).status(),409);
   assert.equal(await db.refund.count({where:{returnId:returned.id}}),1);
  }finally{assert.equal((await p.request.patch(root,{data:{returnWindowDays:prior}})).status(),200);await db.product.update({where:{id:prod.id},data:{isActive:false}});}
 },cp);
 await step("QA05 customer verification, password recovery, addresses and privacy lifecycle",async()=>{
  const a=await context(false),b=await context(false),x=a.page.request,y=b.page.request;
  const account=await db.user.create({data:{name:"QA05 customer",email:"qa05-"+randomUUID()+"@example.invalid",role:"CUSTOMER",isVerified:false,passwordHash:hash(),loginAttempts:3}});
  const email=account.email,verify=base+"/api/auth/verify",login=base+"/api/auth/login",me=base+"/api/auth/me";
  const code="719203",replacement="QA05-New-Password-2026!";
  const issue=async(purpose,expiresAt=new Date(Date.now()+600000))=>db.otpCode.create({data:{email,userId:account.id,purpose,codeHash:createHmac("sha256",process.env.SESSION_SECRET).update(JSON.stringify([email,purpose,code])).digest("hex"),expiresAt}});
  try{
   assert.equal((await x.post(login,{data:{email,password}})).status(),403);
   assert.equal((await x.get(me)).status(),401);
   await issue("signup",new Date(Date.now()-1000));
   assert.equal((await x.post(verify,{data:{email,code}})).status(),400);
   await issue("signup");
   assert.equal((await x.post(verify,{data:{email,code:"000000"}})).status(),400);
   assert.equal((await x.post(verify,{data:{email,code}})).status(),200);
   assert.equal((await x.get(me)).status(),200);
   assert.equal((await y.post(verify,{data:{email,code}})).status(),400);
   assert.equal((await y.post(login,{data:{email,password}})).status(),200);
   await db.user.update({where:{id:account.id},data:{lockedUntil:new Date(Date.now()+900000),loginAttempts:4}});
   assert.equal((await x.post(login,{data:{email,password}})).status(),423);
   await issue("reset");
   const reset=await x.post(verify+"?action=reset",{data:{email,code,password:replacement}});
   assert.equal(reset.status(),200,await reset.text());
   const row=await db.user.findUniqueOrThrow({where:{id:account.id}});assert.equal(row.lockedUntil,null);assert.equal(row.loginAttempts,0);
   assert.equal((await y.get(me)).status(),401);
   assert.equal((await y.post(verify+"?action=reset",{data:{email,code,password}})).status(),400);
   assert.equal((await y.post(login,{data:{email,password}})).status(),401);
   assert.equal((await y.post(login,{data:{email,password:replacement}})).status(),200);
   const addressApi=base+"/api/account/addresses",data={name:"QA customer",phone:"9999999999",line1:"QA address fixture",city:"Hyderabad",pincode:"500001"};
   assert.equal((await x.post(addressApi,{data:{...data,pincode:"000000"}})).status(),400);
   const created=await x.post(addressApi,{data});assert.equal(created.status(),201);const address=(await created.json()).address;
   assert.equal((await x.patch(addressApi+"/"+address.id,{data:{pincode:"000000"}})).status(),400);
   assert.equal((await x.patch(addressApi+"/"+address.id,{data:{pincode:"560001"}})).status(),200);
   assert.equal((await cp.request.delete(addressApi+"/"+address.id)).status(),404);
   assert.equal((await x.delete(addressApi+"/"+address.id)).status(),200);
   const profile=base+"/api/account/profile",request=profile+"?action=delete-request",cancel=profile+"?action=delete-cancel";
   await db.user.update({where:{id:account.id},data:{marketingOptIn:true}});
   assert.equal((await p.request.post(request,{data:{reason:"QA staff must not delete account"}})).status(),403);
   const first=await x.post(request,{data:{reason:"QA privacy request"}});assert.equal(first.status(),200);const firstAt=(await first.json()).requestedAt;
   const repeat=await x.post(request,{data:{reason:"QA duplicate privacy request"}});assert.equal(repeat.status(),200);assert.equal((await repeat.json()).requestedAt,firstAt);
   assert.equal(await db.auditLog.count({where:{entityId:account.id,action:"user.delete.request"}}),1);
   assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).marketingOptIn,false);
   assert.equal((await x.post(cancel)).status(),200);assert.equal((await x.post(cancel)).status(),200);
   assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).deleteRequestAt,null);
   assert.equal(await db.auditLog.count({where:{entityId:account.id,action:"user.delete.cancel"}}),1);
   assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).marketingOptIn,false);
  }finally{await a.ctx.close();await b.ctx.close();}
 },cp);
 await step("QA06 dashboard period and catalogue batch eligibility integrity",async()=>{
  const api=p.request,stats=base+"/api/admin/stats",products=base+"/api/admin/products",batches=base+"/api/admin/batches";
  assert.equal((await api.get(stats+"?period=invalid")).status(),400);
  for(const period of ["7","30","90","all"]){
   const response=await api.get(stats+"?period="+period);assert.equal(response.status(),200);const result=await response.json();
   const confirmed=await db.order.findMany({where:{status:{notIn:["cancelled","payment_failed","payment_pending"]},createdAt:{...(result.period.from?{gte:new Date(result.period.from)}:{}),lt:new Date(result.period.to)}},select:{total:true}});
   assert.equal(result.intelligence.confirmedOrders,confirmed.length);assert.equal(Math.round(result.kpis.grossSales*100),confirmed.reduce((n,r)=>n+Math.round(r.total*100),0));
   assert.equal(Math.round(result.channelSeries.reduce((n,r)=>n+r.value,0)*100),Math.round(result.kpis.grossSales*100));
  }
  const res=await api.post(products,{data:{name:"QA06 batch date test",slug:"qa06-batch-date-test",category:"oils",image:"/logo.png",packs:[{id:"p1",label:"1 L",price:100}]}});
  assert.equal(res.status(),201);const prod=(await res.json()).product,path=products+"/"+prod.id;
  const bestBefore=new Date(Date.now()+180*86400000).toISOString().slice(0,10),mfgDate=new Date(Date.now()-86400000).toISOString().slice(0,10);
  const payload={productId:prod.id,packId:"p1",batchCode:"QA06-BATCH-DATE",qty:5,bestBefore,mfgDate};
  try{
   assert.equal((await api.post(batches,{data:{...payload,mfgDate:"2020-02-30"}})).status(),400);
   assert.equal((await api.post(batches,{data:{...payload,bestBefore:"2099-02-30"}})).status(),400);
   assert.equal(await db.productBatch.count({where:{productId:prod.id}}),0);
   const valid=await api.post(batches,{data:payload});assert.equal(valid.status(),201,await valid.text());const batchId=(await valid.json()).batch.id;
   assert.equal((await api.post(batches,{data:payload})).status(),409);
   const listed=async()=> (await api.get(products+"?q=QA06%20batch%20date%20test").then(r=>r.json())).products.find(x=>x.id===prod.id);
   assert.equal((await listed()).stockByPack.p1,5);
   assert.equal((await api.patch(path,{data:{isActive:false}})).status(),200);
   assert.equal((await listed()).stockByPack.p1,0);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batchId}})).qty,5);
   assert.equal((await api.get(base+"/products/"+prod.slug)).status(),404);
   assert.equal((await api.delete(path).then(r=>r.json())).deactivated,true);
   assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:batchId}})).qty,5);
  }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});}
 },p);
 await step("Retail direct pack cost: private inputs and immutable order cost snapshots",async()=>{
 const api=p.request,root=base+"/api/admin/products",settings=base+"/api/admin/settings",prior=(await api.get(settings).then(r=>r.json())).settings;
 const made=await api.post(root,{data:{name:"QA Retail Cost",slug:"qa-retail-cost",category:"oils",image:"/logo.png",packs:[{id:"p1",label:"1 L",price:100,costPaise:6500}]}});
 assert.equal(made.status(),201);const prod=(await made.json()).product,path=root+"/"+prod.id;
 assert.equal(prod.costByPack.p1,6500);assert.equal(prod.packs[0].costPaise,undefined);
 const day=n=>new Date(Date.now()+n*86400000+19800000).toISOString().slice(0,10);
 const order=async()=>{
  const r=await cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:{customerName:"QA Retail cost",phone:"9999999999",address:"QA Retail cost snapshot",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:prod.id,packId:"p1",qty:1,expectedUnitPrice:100}],expectedShipping:59}});
  assert.equal(r.status(),201,await r.text());const {orderId}=await r.json();const item=await db.orderItem.findFirstOrThrow({where:{orderId,productId:prod.id}});return {orderId,itemId:item.id};
 };
 try{
  assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:59,freeShippingThreshold:999}})).status(),200);
  assert.equal((await api.patch(path,{data:{packs:[{id:"p1",label:"1 L",price:100,costPaise:-1}]}})).status(),400);
  const added=await api.post(base+"/api/admin/batches",{data:{productId:prod.id,packId:"p1",batchCode:"QA-RETAIL-COST",qty:10,mfgDate:day(-1),bestBefore:day(90)}});assert.equal(added.status(),201);
  const first=await order();assert.equal((await db.orderItemCost.findUniqueOrThrow({where:{itemId:first.itemId}})).unitCostPaise,6500);
  assert.equal((await api.patch(path,{data:{packs:[{id:"p1",label:"1 L",price:100,costPaise:7000}]}})).status(),200);
  const next=await order();assert.equal((await db.orderItemCost.findUniqueOrThrow({where:{itemId:next.itemId}})).unitCostPaise,7000);
  assert.equal((await db.orderItemCost.findUniqueOrThrow({where:{itemId:first.itemId}})).unitCostPaise,6500);
  assert.equal(JSON.parse((await db.product.findUniqueOrThrow({where:{id:prod.id}})).packs)[0].costPaise,undefined);
  const support=await context();try{await loginStaff(support.page,await actor("SUPPORT","-retail-cost"));const data=await support.page.request.get(path).then(r=>r.json());assert.equal(data.product.costByPack,undefined);}finally{await support.ctx.close();}
  assert.equal((await cp.request.get(path)).status(),401);
  await go(p,"Product catalogue");await shot(p,"retail-product-cost-catalogue");
 }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});await api.patch(settings,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}});}
 },p);
 await step("ADM03 actual cancellation, paid-order protection and atomic audit",async()=>{
  const api=p.request,settings=base+"/api/admin/settings",prior=(await api.get(settings).then(r=>r.json())).settings;
  const prod=await db.product.create({data:{name:"QA ADM03 fulfilment oil",slug:"qa-adm03-fulfilment-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:125.17}])}});
  const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM03",batchCode:"QA-ADM03-LOT",qty:20,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
  const qty=async()=>(await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty;
  const create=async name=>{const res=await cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:{customerName:name,phone:"9999999999",address:"QA ADM03 <parcel> address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:prod.id,packId:"p1",qty:2,expectedUnitPrice:125.17}],expectedShipping:59}});assert.equal(res.status(),201,await res.text());const {orderId}=await res.json();return db.order.findUniqueOrThrow({where:{id:orderId}});};
  const open=async o=>{await go(p,"Orders");await p.getByPlaceholder("Search order, customer, phone, invoice, AWB…").fill(o.orderNo);await p.getByRole("button",{name:o.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByRole("heading",{name:new RegExp(o.orderNo)}).waitFor();return d;};
  try{
   assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:59,freeShippingThreshold:999}})).status(),200);
   const order=await create("QA ADM03 cancellation");assert.equal(await qty(),18);const url=base+"/api/admin/orders/"+order.id;
   let d=await open(order);await d.getByRole("button",{name:"Cancel order",exact:true}).click();let cancel=p.getByRole("dialog",{name:"Cancel order "+order.orderNo+"?"});
   assert.ok(await cancel.getByRole("button",{name:"Yes, cancel & release stock"}).isDisabled());
   await cancel.getByLabel("Reason (stored on the order + audit log)").fill("QA buyer requested cancellation");
   const saved=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await cancel.getByRole("button",{name:"Yes, cancel & release stock"}).click();assert.equal((await saved).status(),200);await cancel.waitFor({state:"hidden"});await d.waitFor({state:"hidden"});
   const cancelled=await db.order.findUniqueOrThrow({where:{id:order.id},include:{items:true,payments:true}});
   assert.equal(cancelled.status,"cancelled");assert.ok(cancelled.cancelledAt);assert.equal(cancelled.cancelReason,"QA buyer requested cancellation");assert.equal(cancelled.items[0].qtyCancelled,2);assert.equal(cancelled.payments[0].status,"failed");assert.equal(await qty(),20);
   assert.equal(await db.orderEvent.count({where:{orderId:order.id,status:"cancelled",actorName:owner.name}}),1);
   assert.equal(await db.auditLog.count({where:{entityId:order.id,action:"order.admin_cancel",actorId:owner.id}}),1);
   assert.equal(await db.notification.count({where:{userId:buyer.id,type:"cancellation",title:"Order "+order.orderNo+" cancelled"}}),1);
   assert.equal((await api.patch(url,{data:{action:"cancel",cancelReason:"QA duplicate"}})).status(),409);assert.equal(await qty(),20);
   assert.equal((await api.get(base+"/api/admin/fulfilment/print?kind=label&ids="+order.id)).status(),409);
   d=await open(order);await d.getByText("Cancelled: QA buyer requested cancellation",{exact:true}).waitFor();assert.equal(await d.getByRole("button",{name:"Cancel order",exact:true}).count(),0);await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
   const paid=await create("QA ADM03 paid protection");const paidUrl=base+"/api/admin/orders/"+paid.id;
   await db.payment.updateMany({where:{orderId:paid.id},data:{status:"success",collectedAt:new Date()}});
   assert.equal((await api.patch(paidUrl,{data:{action:"cancel",cancelReason:"QA paid cancellation"}})).status(),409);assert.equal(await qty(),18);
   d=await open(paid);assert.equal(await d.getByRole("button",{name:"Cancel order",exact:true}).count(),0);await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
   const concurrent=await create("QA ADM03 concurrent cancellation");assert.equal(await qty(),16);const cUrl=base+"/api/admin/orders/"+concurrent.id;
   const pair=await Promise.all([1,2].map(i=>api.patch(cUrl,{data:{action:"cancel",cancelReason:"QA concurrent attempt "+i,expectedUpdatedAt:concurrent.updatedAt.toISOString()}})));
   assert.deepEqual(pair.map(r=>r.status()).sort(),[200,409]);assert.equal(await qty(),18);assert.equal(await db.orderEvent.count({where:{orderId:concurrent.id,status:"cancelled"}}),1);
   assert.equal((await db.stockMovement.aggregate({where:{batchId:lot.id},_sum:{delta:true}}))._sum.delta,await qty());
   await shot(p,"adm03-cancellation-register");
  }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },p);
 await step("ADM03 real print documents, duplicate AWB, blocked dispatch and delivery exceptions",async()=>{
  const api=p.request,settings=base+"/api/admin/settings",prior=(await api.get(settings).then(r=>r.json())).settings;
  const prod=await db.product.create({data:{name:"QA ADM03 dispatch oil",slug:"qa-adm03-dispatch-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100}])}});
  const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM03-D",batchCode:"QA-ADM03-DISPATCH",qty:10,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
  try{
   assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:59,freeShippingThreshold:999}})).status(),200);
   const made=await cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:{customerName:"QA ADM03 dispatch",phone:"9999999999",address:"QA ADM03 <parcel> address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:prod.id,packId:"p1",qty:1,expectedUnitPrice:100}],expectedShipping:59}});
   assert.equal(made.status(),201,await made.text());const {orderId}=await made.json(),order=await db.order.findUniqueOrThrow({where:{id:orderId}}),url=base+"/api/admin/orders/"+order.id;
   const qty=async()=>(await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty;assert.equal(await qty(),9);
   await go(p,"Orders");await p.getByPlaceholder("Search order, customer, phone, invoice, AWB…").fill(order.orderNo);
   const open=async()=>{await p.getByRole("button",{name:order.orderNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByRole("heading",{name:new RegExp(order.orderNo)}).waitFor();return d;};
   const act=async(d,name)=>{const saved=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await d.getByRole("button",{name,exact:true}).click();const res=await saved;assert.equal(res.status(),200,await res.text());await d.waitFor({state:"hidden"});};
   let d=await open();await act(d,"confirmed");d=await open();await act(d,"processing");d=await open();
   assert.ok(await d.getByRole("button",{name:"Verify packing & mark ready"}).isDisabled());
   for(const [name,filename] of [["A4 address label","a4"],["4 × 6 address label","thermal"],["Picking slip","picking"],["Packing slip","packing"]]){
    const href=await d.getByRole("link",{name,exact:true}).getAttribute("href"),page=await p.context().newPage();
    try{const res=await page.goto(base+href);assert.equal(res.status(),200);await page.getByText(order.orderNo,{exact:false}).first().waitFor();
     const html=await page.content();assert.ok(html.includes("QA ADM03")||html.includes("QA-ADM03"));assert.ok(html.includes("500001")||filename==="picking");assert.equal(await page.locator("script").count(),0);
     if(filename==="a4"||filename==="thermal"){assert.ok(html.includes("&lt;parcel&gt;"));assert.ok(html.includes("COD")&&html.includes("159.00"));}
     const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true,path:dir+"/adm03-"+filename+".pdf"});assert.equal(pdf.subarray(0,4).toString(),"%PDF");
    }finally{await page.close();}
   }
   for(const name of ["Product and batch quantities checked","Seal and packaging condition verified","Address label attached"])await d.getByRole("checkbox",{name}).check();
   await d.getByLabel("Parcel weight (grams)").fill("1000");await act(d,"Verify packing & mark ready");d=await open();
   await d.getByLabel("AWB / tracking no.").fill("qa-awb-01");
   let save=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Save tracking & notify buyer"}).click();assert.equal((await save).status(),409);await d.getByRole("alert").waitFor();assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).trackingNumber,null);
   await d.getByLabel("AWB / tracking no.").fill("QA-ADM03-UNIQUE");await act(d,"Save tracking & notify buyer");d=await open();
   const manifest=await api.get(base+"/api/admin/fulfilment/print?kind=manifest&ids="+order.id);assert.equal(manifest.status(),200);assert.ok((await manifest.text()).includes("QA-ADM03-UNIQUE"));
   assert.equal((await api.patch(base+"/api/admin/batches",{data:{batchId:lot.id,action:"quarantine"}})).status(),200);
   await d.getByLabel("Courier handover reference").fill("QA handover proof");p.once("dialog",x=>x.accept());save=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Confirm courier handover"}).click();assert.equal((await save).status(),409);await d.getByRole("alert").waitFor();assert.equal((await db.order.findUniqueOrThrow({where:{id:order.id}})).status,"ready");assert.equal(await qty(),9);
   assert.equal((await api.patch(base+"/api/admin/batches",{data:{batchId:lot.id,action:"reactivate"}})).status(),200);
   p.once("dialog",x=>x.accept());await act(d,"Confirm courier handover");d=await open();await act(d,"out for delivery");d=await open();
   assert.ok(await d.getByRole("button",{name:"delivery failed",exact:true}).isDisabled());await d.getByLabel("Delivery exception reason").fill("QA recipient unavailable");await act(d,"delivery failed");
   d=await open();await d.getByLabel("Delivery exception reason").fill("QA courier returning parcel");await act(d,"returned to origin");
   const final=await db.order.findUniqueOrThrow({where:{id:order.id}});assert.equal(final.status,"returned_to_origin");assert.equal(final.trackingNumber,"QA-ADM03-UNIQUE");assert.ok(final.dispatchedAt);assert.equal(await qty(),9);assert.equal((await db.orderItem.findFirstOrThrow({where:{orderId:order.id}})).qtyCancelled,0);
   const events=await db.orderEvent.findMany({where:{orderId:order.id,kind:"status"}});assert.ok(events.some(e=>e.status==="delivery_failed"&&e.detail==="QA recipient unavailable"));assert.ok(events.some(e=>e.status==="returned_to_origin"&&e.detail==="QA courier returning parcel"));
   const exceptions=await api.get(base+"/api/admin/orders?status=exceptions&q="+encodeURIComponent(order.orderNo)).then(r=>r.json());assert.equal(exceptions.total,1);assert.equal(exceptions.orders[0].id,order.id);
   assert.equal((await api.patch(url,{data:{action:"cancel",cancelReason:"QA invalid RTO cancel"}})).status(),409);assert.equal(await qty(),9);
   await shot(p,"adm03-returned-to-origin");
  }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },p);
 await step("ADM04 actual coupon UI lifecycle and concurrent duplicate protection",async()=>{
 const root=base+"/api/admin/coupons",api=p.request,code="QAADM04UI";
 await go(p,"Coupons & offers");await p.getByRole("button",{name:"New coupon",exact:true}).click();
 let d=p.getByRole("dialog");await d.getByLabel("Code (A–Z, 0–9)").fill(code);await d.getByLabel("Value (₹)").fill("15");await d.getByLabel("Min order (₹)").fill("0");
 let response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await d.getByRole("button",{name:"Create coupon",exact:true}).click();assert.equal((await response).status(),201);await d.waitFor({state:"hidden"});
 const c=await db.coupon.findUniqueOrThrow({where:{code}});assert.equal(c.value,15);assert.equal(c.minSubtotal,0);
 await p.getByPlaceholder("Search coupon code…").fill(code);const row=p.getByRole("row").filter({hasText:code});await row.getByRole("button",{name:"Edit",exact:true}).click();d=p.getByRole("dialog");await d.getByLabel("Value (₹)").fill("25");
 response=p.waitForResponse(r=>r.url()===root+"?id="+c.id&&r.request().method()==="PATCH");await d.getByRole("button",{name:"Save coupon",exact:true}).click();assert.equal((await response).status(),200);await d.waitFor({state:"hidden"});assert.equal((await db.coupon.findUniqueOrThrow({where:{id:c.id}})).value,25);
 await row.getByRole("button",{name:"Pause",exact:true}).click();await row.getByRole("button",{name:"Activate",exact:true}).waitFor();assert.equal((await db.coupon.findUniqueOrThrow({where:{id:c.id}})).active,false);
 await row.getByRole("button",{name:"Activate",exact:true}).click();await row.getByRole("button",{name:"Pause",exact:true}).waitFor();assert.equal((await db.coupon.findUniqueOrThrow({where:{id:c.id}})).active,true);
 assert.equal(await db.auditLog.count({where:{entityId:c.id,action:{in:["coupon.create","coupon.update"]}}}),4);
 p.once("dialog",x=>x.accept());await row.getByRole("button",{name:"Delete "+code}).click();await row.waitFor({state:"hidden"});assert.equal(await db.coupon.count({where:{id:c.id}}),0);
 const data={code:"QAADM04RACE",kind:"flat",value:10};const pair=await Promise.all([api.post(root,{data}),api.post(root,{data})]);assert.deepEqual(pair.map(r=>r.status()).sort(),[201,409]);const saved=await db.coupon.findUniqueOrThrow({where:{code:data.code}});assert.equal(await db.auditLog.count({where:{entityId:saved.id,action:"coupon.create"}}),1);assert.equal((await api.delete(root+"?id="+saved.id)).status(),200);
 },p);
 await step("ADM04 bundle UI lifecycle, owner publication authority and actual checkout reconciliation",async()=>{
 const root=base+"/api/admin/bundle-plans",settings=base+"/api/admin/settings",api=p.request,prior=(await api.get(settings).then(r=>r.json())).settings;
 const prod=await db.product.create({data:{name:"QA ADM04 bundle oil",slug:"qa-adm04-bundle-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100.17},{id:"p2",label:"500 ml",price:75.19}])}});
 const lots=await Promise.all([["p1","1 L",6],["p2","500 ml",4]].map(([packId,packLabel,qty])=>db.productBatch.create({data:{productId:prod.id,packId,packLabel,sku:"QA-ADM04-"+packId,batchCode:"QA-ADM04-"+packId,qty,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}})));
 const stock=async()=>Promise.all(lots.map(b=>db.productBatch.findUniqueOrThrow({where:{id:b.id}}).then(x=>x.qty)));
 let plan;const name="QA ADM04 family bundle";const c=await context();
 try{
  assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:59,freeShippingThreshold:999}})).status(),200);
  await go(p,"Bundle management");await p.getByLabel("Bundle name").fill(name);await p.getByLabel("Description",{exact:true}).fill("QA component stock and price");
  const selector=p.getByLabel("Choose product pack");
  for(const label of ["QA ADM04 bundle oil · 1 L","QA ADM04 bundle oil · 500 ml"]){
   const option=selector.locator("option").filter({hasText:label});await selector.selectOption(await option.getAttribute("value"));await p.getByRole("button",{name:"Add pack",exact:true}).click();
  }
  await p.getByLabel("Bundle price (₹)").fill("180");assert.ok(await p.getByRole("button",{name:"Save bundle",exact:true}).isDisabled());
  await p.getByLabel("Bundle price (₹)").fill("150.11");let response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await p.getByRole("button",{name:"Save bundle",exact:true}).click();let res=await response;assert.equal(res.status(),200,await res.text());plan=(await res.json()).plan;
  assert.equal(plan.published,false);assert.equal(plan.revision,1);assert.equal((await db.setting.findUniqueOrThrow({where:{key:"bundle-plan:"+plan.id}})).value,JSON.stringify(plan));
  const row=p.locator('[data-bundle-plan="'+plan.id+'"]');await row.getByText(/Draft/).waitFor();assert.ok(!(await api.get(base+"/").then(r=>r.text())).includes(name));
  await row.getByRole("button",{name:"Edit",exact:true}).click();await p.getByLabel("Publish bundle (requires commercial release)").check();response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await p.getByRole("button",{name:"Save bundle",exact:true}).click();res=await response;assert.equal(res.status(),200,await res.text());plan=(await res.json()).plan;assert.equal(plan.revision,2);assert.equal(plan.published,true);await row.getByText(/Published/).waitFor();
  await loginStaff(c.page,await actor("OPERATIONS","-adm04-bundle"));await go(c.page,"Bundle management");await c.page.getByLabel("Bundle name").waitFor();assert.ok(await c.page.getByLabel("Publish bundle (requires commercial release)").isDisabled());const staffRow=c.page.locator('[data-bundle-plan="'+plan.id+'"]');assert.ok(await staffRow.getByRole("button",{name:"Edit",exact:true}).isDisabled());assert.ok(await staffRow.getByRole("button",{name:"Archive",exact:true}).isDisabled());
  assert.equal((await c.page.request.post(root,{data:{...plan,archived:true,published:false}})).status(),403);
  assert.equal((await cp.request.get(root)).status(),401);
  assert.ok((await api.get(base+"/").then(r=>r.text())).includes(name));
  const payload={customerName:"QA bundle shopper",phone:"9999999999",address:"QA ADM04 bundle checkout",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items:[{productId:"bundle:"+plan.id,packId:"bundle",qty:2,expectedUnitPrice:150.11}],expectedShipping:59};
  const post=data=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data});
  assert.equal((await post({...payload,couponCode:"QAADM04UI"})).status(),400);assert.deepEqual(await stock(),[6,4]);
  const ordered=await post(payload);assert.equal(ordered.status(),201,await ordered.text());const o=await ordered.json();assert.equal(Math.round(o.total*100),35922);
  const stored=await db.order.findUniqueOrThrow({where:{id:o.orderId},include:{items:true,payments:true}}),snap=JSON.parse(stored.financialSnapshot);
  assert.equal(snap.bundle.plan.id,plan.id);assert.equal(snap.bundle.plan.revision,2);assert.equal(snap.itemValues.reduce((n,i)=>n+i.netPaise,0),30022);assert.equal(Math.round(stored.payments[0].amount*100),35922);assert.deepEqual(await stock(),[4,2]);
  assert.equal((await api.patch(base+"/api/admin/orders/"+o.orderId,{data:{action:"cancel",cancelReason:"QA bundle reconciliation"}})).status(),200);assert.deepEqual(await stock(),[6,4]);
  await go(p,"Bundle management");await row.getByRole("button",{name:"Archive",exact:true}).waitFor();p.once("dialog",d=>d.accept());response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await row.getByRole("button",{name:"Archive",exact:true}).click();res=await response;assert.equal(res.status(),200,await res.text());plan=(await res.json()).plan;assert.equal(plan.archived,true);assert.equal(plan.published,false);await row.getByText(/Archived/).waitFor();
  assert.equal((await post(payload)).status(),409);assert.deepEqual(await stock(),[6,4]);assert.equal(await db.auditLog.count({where:{entityId:plan.id,action:"bundle.plan.save"}}),3);
  await shot(p,"adm04-bundle-archive");
 }finally{await c.ctx.close();if(plan)await db.setting.deleteMany({where:{key:"bundle-plan:"+plan.id}});await db.product.update({where:{id:prod.id},data:{isActive:false}});assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },p);
 await step("ADM04 actual promotion UI, stale quote rejection and exact stacked checkout",async()=>{
 const api=p.request,root=base+"/api/admin/promotion-rules",quoteUrl=base+"/api/store/promotion-quote",settings=base+"/api/admin/settings",prior=(await api.get(settings).then(r=>r.json())).settings;
 const prod=await db.product.create({data:{name:"QA ADM04 promotion oil",slug:"qa-adm04-promo-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100.17}])}});
 const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM04-PROMO",batchCode:"QA-ADM04-PROMO",qty:10,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
 let rule,coupon;const name="QA ADM04 capped offer",items=[{productId:prod.id,packId:"p1",qty:2,expectedUnitPrice:100.17}];
 const quote=async(code="")=>{const q=await cp.request.post(quoteUrl,{data:{code,items}});assert.equal(q.status(),200,await q.text());return q.json();};
 const payload={customerName:"QA promotion shopper",phone:"9999999999",address:"QA ADM04 promotion checkout",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",items,expectedShipping:59};
 const post=data=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data});
 const qty=async()=>(await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty;
 const save=async(expected)=>{const response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await p.getByRole("button",{name:"Save promotion",exact:true}).click();const res=await response;assert.equal(res.status(),expected,await res.text());return (await res.json()).rule;};
 try{
  assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:59,freeShippingThreshold:999}})).status(),200);
  await go(p,"Promotion engine");await p.getByLabel("Promotion name").fill(name);await p.getByLabel("Applies to").selectOption("product");await p.getByLabel("Target",{exact:true}).selectOption(prod.id);await p.getByLabel("Maximum discount (₹, optional)").fill("15.25");await p.getByLabel("Enable promotion").check();await p.getByLabel("Allow additional coupon").check();
  rule=await save(201);const row=p.locator('[data-promotion-rule="'+rule.id+'"]');await row.getByText(name,{exact:true}).waitFor();const first=await quote();assert.equal(Math.round(first.promotionDiscount*100),1525);assert.equal(Math.round(first.total*100),24409);
  await row.getByRole("button",{name:"Edit rule",exact:true}).click();await p.getByLabel("Offer type").selectOption("fixed");await p.getByLabel("Discount amount (₹)").fill("17.13");await p.getByLabel("Maximum discount (₹, optional)").clear();rule=await save(200);await row.getByText(/Rev 2/).waitFor();
  assert.equal((await post({...payload,expectedPromotionQuote:first.fingerprint})).status(),409);assert.equal(await qty(),10);
  assert.equal((await api.post(base+"/api/admin/coupons",{data:{code:"QAADM04STACK",kind:"flat",value:5.25}})).status(),400);assert.equal(await db.coupon.count({where:{code:"QAADM04STACK"}}),0);
  const c=await api.post(base+"/api/admin/coupons",{data:{code:"QAADM04STACK",kind:"flat",value:5}});assert.equal(c.status(),201,await c.text());coupon=(await c.json()).coupon;
  const current=await quote("QAADM04STACK");assert.equal(Math.round(current.promotionDiscount*100),1713);assert.equal(Math.round(current.couponDiscount*100),500);assert.equal(Math.round(current.total*100),23721);
  const order=await post({...payload,couponCode:"QAADM04STACK",expectedCouponDiscount:5,expectedPromotionQuote:current.fingerprint});assert.equal(order.status(),201,await order.text());const {orderId}=await order.json();
  const stored=await db.order.findUniqueOrThrow({where:{id:orderId},include:{payments:true}}),snap=JSON.parse(stored.financialSnapshot);
  assert.equal(snap.promotions[0].revision,2);assert.equal(snap.promotions[0].id,rule.id);assert.equal(snap.couponPaise,500);assert.equal(snap.itemValues.reduce((n,i)=>n+i.netPaise,0),17821);assert.equal(Math.round(stored.total*100),23721);assert.equal(Math.round(stored.payments[0].amount*100),23721);assert.equal(await qty(),8);
  assert.equal((await api.patch(base+"/api/admin/orders/"+orderId,{data:{action:"cancel",cancelReason:"QA promotion reconciliation"}})).status(),200);assert.equal(await qty(),10);
  await db.product.update({where:{id:prod.id},data:{isActive:false}});await go(p,"Overview");await go(p,"Promotion engine");await row.getByRole("button",{name:"Edit rule",exact:true}).click();await p.getByLabel("Enable promotion").uncheck();rule=await save(200);assert.equal(rule.enabled,false);assert.equal(rule.revision,3);await row.getByText(/Disabled/).waitFor();
  assert.equal(await db.auditLog.count({where:{entityId:rule.id,action:{in:["promotion.create","promotion.update"]}}}),3);await shot(p,"adm04-promotion-disabled");
 }finally{if(rule)await db.setting.deleteMany({where:{key:"promotion-rule:"+rule.id}});if(coupon)await db.coupon.update({where:{id:coupon.id},data:{active:false}});await db.product.update({where:{id:prod.id},data:{isActive:false}});assert.equal((await api.patch(settings,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },p);
 await step("ADM05 actual customer block and unblock, session revocation and concurrent account protection",async()=>{
 const root=base+"/api/admin/customers",api=p.request,account=await actor("CUSTOMER","-adm05"),c=await context();
 try{
  assert.equal((await c.page.request.post(base+"/api/auth/login",{data:{email:account.email,password}})).status(),200);
  assert.equal((await c.page.request.get(base+"/api/auth/me")).status(),200);
  await go(p,"Customer 360 & CRM");await p.getByPlaceholder("Search name, email, phone…").fill(account.email);
  const row=p.getByRole("row").filter({hasText:account.email});await row.getByRole("button",{name:"Block",exact:true}).waitFor();
  await row.getByRole("button",{name:account.name,exact:true}).click();let d=p.getByRole("dialog");await d.getByText("No orders.",{exact:true}).waitFor();await d.getByText("No support cases.",{exact:true}).waitFor();await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
  const initial=(await db.user.findUniqueOrThrow({where:{id:account.id}})).sessionEpoch;
  p.once("dialog",x=>x.accept());let result=p.waitForResponse(r=>r.url()===root&&r.request().method()==="PATCH");await row.getByRole("button",{name:"Block",exact:true}).click();assert.equal((await result).status(),200);
  await row.getByRole("button",{name:"Unblock",exact:true}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).sessionEpoch,initial+1);
  assert.equal((await c.page.request.get(base+"/api/auth/me")).status(),401);
  assert.equal((await api.patch(root,{data:{id:account.id,isActive:true,expectedSessionEpoch:initial}})).status(),409);
  assert.equal((await api.patch(root,{data:{id:account.id,isActive:false}})).status(),200);assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).sessionEpoch,initial+1);
  p.once("dialog",x=>x.accept());result=p.waitForResponse(r=>r.url()===root&&r.request().method()==="PATCH");await row.getByRole("button",{name:"Unblock",exact:true}).click();assert.equal((await result).status(),200);
  await row.getByRole("button",{name:"Block",exact:true}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).sessionEpoch,initial+2);
  assert.equal((await c.page.request.get(base+"/api/auth/me")).status(),401);assert.equal((await c.page.request.post(base+"/api/auth/login",{data:{email:account.email,password}})).status(),200);
  assert.equal(await db.auditLog.count({where:{entityId:account.id,action:{in:["customer.block","customer.unblock"]}}}),2);
  const pair=await Promise.all([false,true].map(isActive=>api.patch(root,{data:{id:account.id,isActive,expectedSessionEpoch:initial+2}})));assert.ok(pair.every(r=>[200,409].includes(r.status())));assert.equal((await db.user.findUniqueOrThrow({where:{id:account.id}})).isActive,false);
  await shot(p,"adm05-customer-directory");
 }finally{await c.ctx.close();}
 },p);
 await step("ADM05 actual support thread lifecycle, interruption and customer notification",async()=>{
 const root=base+"/api/admin/tickets",res=await cp.request.post(base+"/api/support/tickets",{data:{subject:"QA ADM05 support request",category:"delivery",orderNo:packing.orderNo,message:"QA customer needs an update"}});assert.equal(res.status(),201,await res.text());const {ticket}=await res.json();
 await go(p,"Support tickets");await p.getByPlaceholder("Search ticket no, subject, customer…").fill(ticket.ticketNo);await p.getByRole("button",{name:ticket.ticketNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByText("QA customer needs an update",{exact:true}).waitFor();
 const act=async(name,status)=>{const response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="PATCH");await d.getByRole("button",{name,exact:true}).click();assert.equal((await response).status(),status);};
 await act("Assign to me",200);await p.waitForFunction(()=>!document.querySelector('[aria-label="Send reply"]')?.disabled||Boolean(document.querySelector('[role="dialog"]')));await act("Set high priority",200);await d.getByRole("button",{name:"Set normal priority",exact:true}).waitFor();
 await d.getByRole("textbox",{name:"Reply"}).fill("QA ADM05 staff response");await p.route("**/api/admin/tickets",route=>route.abort(),{times:1});await d.getByRole("button",{name:"Send reply"}).click();await d.getByRole("alert").getByText(/Connection interrupted/).waitFor();assert.equal(await db.ticketMessage.count({where:{ticketId:ticket.id,sender:"admin"}}),0);
 await act("Send reply",201);await d.getByText("QA ADM05 staff response",{exact:true}).waitFor();assert.equal(await db.ticketMessage.count({where:{ticketId:ticket.id,sender:"admin"}}),1);
 await act("Resolve",200);await d.getByRole("button",{name:"Reopen ticket",exact:true}).waitFor();await act("Reopen ticket",200);await d.getByRole("button",{name:"Resolve",exact:true}).waitFor();await act("Resolve",200);await d.getByRole("button",{name:"Close ticket",exact:true}).waitFor();await act("Close ticket",200);await d.getByRole("button",{name:"Close ticket",exact:true}).waitFor({state:"hidden"});
 const stored=await db.supportTicket.findUniqueOrThrow({where:{id:ticket.id}});assert.equal(stored.status,"closed");assert.equal(stored.assignedTo,owner.id);assert.equal(stored.priority,"high");assert.equal(await db.notification.count({where:{userId:buyer.id,title:"Support replied to "+ticket.ticketNo}}),1);assert.equal(await db.auditLog.count({where:{entityId:ticket.id,action:{startsWith:"ticket."}}}),7);
 await shot(p,"adm05-closed-support");await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
 },p);
 await step("ADM05 actual return UI and refund initiation without duplicate or premature payout",async()=>{
 const api=p.request,root=base+"/api/admin/returns",prod=await db.product.create({data:{name:"QA ADM05 return oil",slug:"qa-adm05-return-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100}])}});
 const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM05-RET",batchCode:"QA-ADM05-RET",qty:10,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM05-RETURN",customerName:"QA return buyer",phone:"9999999999",address:"QA return fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:200,shipping:0,total:200,status:"delivered",deliveredAt:new Date(),items:{create:{name:prod.name,packLabel:"1 L",qty:2,unitPrice:100,lineTotal:200,productId:prod.id,batchId:lot.id}},payments:{create:{method:"cod",amount:200,status:"success"}}}});
 try{
  const response=await cp.request.post(base+"/api/returns",{data:{orderId:order.id,type:"return",reason:"damaged",items:[{name:prod.name,packLabel:"1 L",qty:1}]}});assert.equal(response.status(),201,await response.text());const {request:r}=await response.json(),url=root+"?id="+r.id;
  await go(p,"Returns & replacements");await p.getByPlaceholder("Search return no, order, customer…").fill(r.returnNo.toLowerCase());
  const open=async()=>{await p.getByRole("button",{name:r.returnNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByText("Return for refund",{exact:true}).waitFor();return d;};
  let d=await open();await d.getByLabel("Note to the buyer (sent as a notification)").fill("QA approved inspection");p.once("dialog",x=>x.accept());let saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name:"Approve",exact:true}).click();assert.equal((await saved).status(),200);await d.waitFor({state:"hidden"});assert.equal(await db.refund.count({where:{returnId:r.id}}),0);
  d=await open();saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name:/picked up/i}).click();assert.equal((await saved).status(),200);await d.waitFor({state:"hidden"});
  d=await open();p.once("dialog",x=>x.accept());saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name:"Accept return & create refund",exact:true}).click();assert.equal((await saved).status(),200);await d.waitFor({state:"hidden"});
  const refund=await db.refund.findFirstOrThrow({where:{returnId:r.id}});assert.equal(refund.amount,100);assert.equal(refund.status,"pending");assert.equal(await db.refund.count({where:{returnId:r.id}}),1);assert.equal((await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty,10);
  assert.equal((await api.patch(url,{data:{status:"completed"}})).status(),409);assert.equal(await db.refund.count({where:{returnId:r.id}}),1);const auditRows=await db.auditLog.findMany({where:{entityId:r.id,action:{startsWith:"return."}},select:{action:true,actorId:true}});assert.deepEqual(auditRows.map(x=>x.action).sort(),["return.approved","return.completed","return.create","return.picked_up"]);assert.equal(auditRows.find(x=>x.action==="return.create").actorId,buyer.id);assert.ok(auditRows.filter(x=>x.action!=="return.create").every(x=>x.actorId===owner.id));
  d=await open();await d.getByText(refund.refundNo,{exact:false}).waitFor();await shot(p,"adm05-return-refund-pending");await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
 }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});}
 },p);
 await step("ADM05 replacement UI with private photo evidence, stock validation and dispatch reconciliation",async()=>{
 const api=p.request,root=base+"/api/admin/returns",prod=await db.product.create({data:{name:"QA ADM05 replacement oil",slug:"qa-adm05-replace-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:120}])}});
 const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM05-REP",batchCode:"QA-ADM05-REP",qty:6,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM05-REPLACE",customerName:"QA replacement buyer",phone:"9999999999",address:"QA replacement fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:120,shipping:0,total:120,status:"delivered",deliveredAt:new Date(),items:{create:{name:prod.name,packLabel:"1 L",qty:1,unitPrice:120,lineTotal:120,productId:prod.id,batchId:lot.id}},payments:{create:{method:"cod",amount:120,status:"success"}}}});
 const outsider=await context();const qty=async()=>(await db.productBatch.findUniqueOrThrow({where:{id:lot.id}})).qty;
 try{
 const sharp=(await import("sharp")).default,photo=await sharp({create:{width:64,height:64,channels:3,background:"#49776b"}}).png().toBuffer();
 const up=await cp.request.put(base+"/api/returns",{data:{photo:"data:image/png;base64,"+photo.toString("base64")}});assert.equal(up.status(),201,await up.text());const {url:attachment}=await up.json();
 const other=await actor("CUSTOMER","-adm05-private");assert.equal((await outsider.page.request.post(base+"/api/auth/login",{data:{email:other.email,password}})).status(),200);assert.equal((await outsider.page.request.get(base+attachment)).status(),404);assert.equal((await api.get(base+attachment)).status(),200);
 const made=await cp.request.post(base+"/api/returns",{data:{orderId:order.id,type:"replacement",reason:"damaged",items:[{name:prod.name,packLabel:"1 L",qty:1}],photos:[attachment]}});assert.equal(made.status(),201,await made.text());const {request:r}=await made.json(),url=root+"?id="+r.id;
 await go(p,"Returns & replacements");await p.getByPlaceholder("Search return no, order, customer…").fill(r.returnNo);
 const open=async()=>{await p.getByRole("button",{name:r.returnNo,exact:true}).click();const d=p.getByRole("dialog");await d.getByText("Replacement",{exact:true}).waitFor();return d;};
 const act=async(d,name,confirm=false)=>{if(confirm)p.once("dialog",x=>x.accept());const saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name,exact:true}).click();const res=await saved;assert.equal(res.status(),200,await res.text());await d.waitFor({state:"hidden"});};
 let d=await open();const img=d.getByRole("img",{name:"Return evidence"});await img.waitFor();assert.equal(await img.getAttribute("src"),attachment);await p.waitForFunction(()=>{const img=document.querySelector('img[alt="Return evidence"]');return img?.complete&&img.naturalWidth>0;});
 await act(d,"Approve",true);d=await open();await act(d,"Mark picked up");d=await open();
 await d.getByLabel("Replacement courier").fill("Xpressbees");await d.getByLabel("Replacement tracking number").fill("bad space");assert.ok(await d.getByRole("button",{name:"Allocate stock & record dispatch"}).isDisabled());assert.equal((await api.patch(url,{data:{status:"replacement_shipped",courier:"Xpressbees",trackingNumber:"bad space"}})).status(),400);
 await d.getByLabel("Replacement tracking number").fill("QA-ADM05-REPLACE");await db.product.update({where:{id:prod.id},data:{isActive:false}});
 let saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name:"Allocate stock & record dispatch"}).click();assert.equal((await saved).status(),409);await d.getByRole("alert").waitFor();assert.equal(await qty(),6);
 await db.product.update({where:{id:prod.id},data:{isActive:true}});await act(d,"Allocate stock & record dispatch");assert.equal(await qty(),5);
 const shipped=await db.returnRequest.findUniqueOrThrow({where:{id:r.id}}),shipment=JSON.parse(shipped.replacementShipment);assert.equal(shipment.trackingNumber,"QA-ADM05-REPLACE");assert.equal(shipped.status,"replacement_shipped");assert.equal(await db.replacementCost.count({where:{returnId:r.id}}),1);
 assert.equal((await api.patch(url,{data:{status:"replacement_shipped",courier:"Xpressbees",trackingNumber:"QA-ADM05-REPLACE"}})).status(),409);assert.equal(await qty(),5);
 d=await open();await d.getByText(/QA-ADM05-REPLACE/).last().waitFor();await act(d,"Confirm replacement delivered",true);
 const completed=await db.returnRequest.findUniqueOrThrow({where:{id:r.id}});assert.equal(completed.status,"completed");assert.ok(completed.replacementDeliveredAt);assert.equal(await db.refund.count({where:{returnId:r.id}}),0);assert.equal(await qty(),5);assert.equal(await db.notification.count({where:{userId:buyer.id,title:{startsWith:"Return "+r.returnNo+" — "}}}),4);
 await shot(p,"adm05-replacement-completed");
 }finally{await outsider.ctx.close();await db.product.update({where:{id:prod.id},data:{isActive:false}});}
 },p);
 await step("ADM05 review moderation UI, private evidence and read-only permission enforcement",async()=>{
 const root=base+"/api/admin/reviews",api=p.request,prod=await db.product.create({data:{name:"QA ADM05 review oil",slug:"qa-adm05-review-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"p1",label:"1 L",price:100}])}});
 const lot=await db.productBatch.create({data:{productId:prod.id,packId:"p1",packLabel:"1 L",sku:"QA-ADM05-REV",batchCode:"QA-ADM05-REV",qty:5,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}});
 await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM05-REVIEW",customerName:"QA review buyer",phone:"9999999999",address:"QA review fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:100,shipping:0,total:100,status:"delivered",deliveredAt:new Date(),items:{create:{name:prod.name,packLabel:"1 L",qty:1,unitPrice:100,lineTotal:100,productId:prod.id,batchId:lot.id}},payments:{create:{method:"cod",amount:100,status:"success"}}}});
 const staff=await context();let review;
 try{
 const sharp=(await import("sharp")).default,photo=await sharp({create:{width:64,height:64,channels:3,background:"#b9a579"}}).png().toBuffer();
 const upload=await cp.request.post(base+"/api/uploads",{data:{purpose:"reviews",photo:"data:image/png;base64,"+photo.toString("base64")}});assert.equal(upload.status(),201);const {url:attachment}=await upload.json();
 const made=await cp.request.post(base+"/api/reviews",{data:{productId:prod.id,rating:4,title:"QA ADM05 verified review",body:"Sample review for moderation and evidence test.",photos:[attachment]}});assert.equal(made.status(),201,await made.text());review=(await made.json()).review;const url=root+"/"+review.id;
 const publicReviews=async()=>(await cp.request.get(base+"/api/reviews?slug="+prod.slug).then(r=>r.json())).reviews;
 assert.deepEqual(await publicReviews(),[]);assert.equal((await cp.request.patch(url,{data:{approved:true}})).status(),401);
 await go(p,"Reviews");const card=p.locator('[data-review-id="'+review.id+'"]');await card.getByText("QA ADM05 verified review",{exact:true}).waitFor();assert.equal(await card.getByRole("img",{name:"Review photo"}).getAttribute("src"),attachment);
 const click=async name=>{const saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await card.getByRole("button",{name,exact:true}).click();assert.equal((await saved).status(),200);};
 await click("Un-verify");await card.getByRole("button",{name:"Verify",exact:true}).waitFor();assert.deepEqual(await publicReviews(),[]);
 await click("Verify");await card.getByRole("button",{name:"Un-verify",exact:true}).waitFor();assert.deepEqual(await publicReviews(),[]);
 await click("Publish");await card.getByRole("button",{name:"Hide",exact:true}).waitFor();const pub=await publicReviews();assert.equal(pub.length,1);assert.deepEqual(pub[0].photos,[]);
 await loginStaff(staff.page,await actor("FINANCE","-adm05-review"));await go(staff.page,"Reviews");const readonly=staff.page.locator('[data-review-id="'+review.id+'"]');await readonly.waitFor();assert.equal(await readonly.getByRole("button",{name:"Hide",exact:true}).count(),0);assert.equal((await staff.page.request.patch(url,{data:{approved:false}})).status(),403);assert.equal((await staff.page.request.delete(url)).status(),403);
 await click("Hide");await card.getByRole("button",{name:"Publish",exact:true}).waitFor();assert.deepEqual(await publicReviews(),[]);
 assert.equal((await api.patch(url,{data:{approved:true,expected:{approved:true,verified:true}}})).status(),409);
 const before=await db.auditLog.count({where:{entityId:review.id,action:"review.moderate"}});assert.equal(before,4);
 p.once("dialog",x=>x.accept());const saved=p.waitForResponse(x=>x.url()===url&&x.request().method()==="DELETE");await card.getByRole("button",{name:"Delete",exact:true}).click();assert.equal((await saved).status(),200);await card.waitFor({state:"hidden"});assert.equal(await db.review.count({where:{id:review.id}}),0);assert.equal(await db.auditLog.count({where:{entityId:review.id,action:"review.delete"}}),1);
 await shot(p,"adm05-review-moderation");
 }finally{await staff.ctx.close();await db.product.update({where:{id:prod.id},data:{isActive:false}});}
 },p);
 await step("ADM06 manual collection, adjustment and exact bank reconciliation transaction integrity",async()=>{
 const api=p.request,root=base+"/api/admin/payments";
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM06-SETTLE",customerName:"QA finance buyer",phone:"9999999999",address:"QA finance fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:250.75,shipping:0,total:250.75,status:"confirmed",payments:{create:{method:"cod",amount:250.75,status:"pending"}}},include:{payments:true}});
 const id=order.payments[0].id,url=root+"?id="+id,patch=data=>api.patch(url,{data}),fresh=()=>db.payment.findUniqueOrThrow({where:{id}});
 const auditCount=action=>db.auditLog.count({where:{entityId:id,action,actorId:owner.id}});
 const collect={action:"collect",reference:"QA-ADM06-COD"};
 for(const qs of ["page=NaN","page=0","page=1.5","pageSize=101","pageSize=Infinity"])assert.equal((await api.get(root+"?"+qs)).status(),400);
 assert.equal((await patch(collect)).status(),409);assert.equal((await fresh()).status,"pending");
 await db.order.update({where:{id:order.id},data:{status:"delivered",deliveredAt:new Date()}});
 assert.deepEqual((await Promise.all([patch(collect),patch(collect)])).map(r=>r.status()).sort(),[200,409]);assert.equal((await fresh()).status,"success");assert.equal(await auditCount("payment.manual_collection"),1);
 const adjustment={action:"adjustment",kind:"debit",amount:"10.25",reference:"QA-ADM06-DEBIT",evidence:"Verified test bank statement"};
 assert.deepEqual((await Promise.all([patch(adjustment),patch(adjustment)])).map(r=>r.status()).sort(),[201,409]);assert.equal(await auditCount("payment.adjustment"),1);
 const entries=await db.settlementAdjustment.findMany({where:{paymentId:id}});assert.equal(entries.length,1);assert.equal(entries[0].amountPaise,1025);
 const today=new Date(Date.now()+19800000).toISOString().slice(0,10),reconcile={action:"reconcile",charges:"2.00",chargesGst:"0.36",netSettlement:"238.14",settlementDate:today,settlementRef:"QA-ADM06-UTR"};
 assert.equal((await patch({...reconcile,netSettlement:"238.15"})).status(),409);
 assert.equal((await patch({...reconcile,settlementDate:"2026-02-30"})).status(),409);assert.equal((await fresh()).reconciled,false);assert.equal(await auditCount("payment.bank_reconcile"),0);
 assert.deepEqual((await Promise.all([patch(reconcile),patch(reconcile)])).map(r=>r.status()).sort(),[200,409]);
 const settled=await fresh();assert.equal(settled.reconciled,true);assert.equal(settled.bankNetPaise,23814);assert.equal(settled.feePaise,236);assert.equal(settled.feeTaxPaise,36);assert.equal(await auditCount("payment.bank_reconcile"),1);
 assert.equal((await patch({...adjustment,reference:"QA-ADM06-LATE"})).status(),409);assert.equal(await db.settlementAdjustment.count({where:{paymentId:id}}),1);
 },p);
 await step("ADM06 manual refund UI lifecycle, interrupted approval and concurrent balance protection",async()=>{
 const api=p.request,root=base+"/api/admin/refunds";
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM06-REFUND",customerName:"QA refund buyer",phone:"9999999999",address:"QA refund fixture",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:100.17,shipping:0,total:100.17,status:"delivered",deliveredAt:new Date(),payments:{create:{method:"cod",amount:100.17,status:"success"}}},include:{payments:true}});
 const paymentId=order.payments[0].id;
 const make=(refundNo,amount)=>db.refund.create({data:{refundNo,orderId:order.id,paymentId,amount,status:"pending"}});
 const r=await make("QA-ADM06-REF-A",40.17),other=await make("QA-ADM06-REF-B",70),last=await make("QA-ADM06-REF-C",60);
 const url=root+"?id="+r.id,patch=(id,data)=>api.patch(root+"?id="+id,{data});
 assert.equal((await patch(r.id,{status:"completed",reference:"QA-INVALID"})).status(),409);
 await go(p,"Refunds");await p.getByPlaceholder("Search refund, order or customer…").fill(r.refundNo);
 const open=async()=>{await p.getByText(r.refundNo,{exact:true}).click();const d=p.getByRole("dialog");await d.getByRole("heading").filter({hasText:r.refundNo}).waitFor();return d;};
 const act=async(d,name,confirm=false)=>{if(confirm)p.once("dialog",x=>x.accept());const response=p.waitForResponse(x=>x.url()===url&&x.request().method()==="PATCH");await d.getByRole("button",{name,exact:true}).click();assert.equal((await response).status(),200);await d.waitFor({state:"hidden"});};
 let d=await open();assert.equal(await d.getByRole("button",{name:"Complete refund",exact:true}).count(),0);
 await p.route("**/api/admin/refunds?id="+r.id,rt=>rt.abort(),{times:1});await d.getByRole("button",{name:"Approve",exact:true}).click();await d.getByRole("alert").getByText(/Connection interrupted/).waitFor();assert.equal((await db.refund.findUniqueOrThrow({where:{id:r.id}})).status,"pending");
 await act(d,"Approve");d=await open();await act(d,"Mark processing");d=await open();
 assert.equal((await patch(r.id,{status:"completed",reference:"x"})).status(),400);
 assert.equal((await patch(other.id,{status:"approved"})).status(),200);assert.equal((await patch(other.id,{status:"processing"})).status(),409);
 assert.equal((await patch(last.id,{status:"approved"})).status(),200);
 await d.getByLabel("Bank / gateway reference (UTR, refund id…)").fill("QA-ADM06-UTR-A");await act(d,"Complete refund",true);
 assert.equal((await db.payment.findUniqueOrThrow({where:{id:paymentId}})).status,"partially_refunded");
 assert.equal((await patch(r.id,{status:"completed",reference:"QA-DUP"})).status(),409);
 assert.deepEqual((await Promise.all([patch(last.id,{status:"processing"}),patch(last.id,{status:"processing"})])).map(x=>x.status()).sort(),[200,409]);
 assert.deepEqual((await Promise.all([patch(last.id,{status:"completed",reference:"QA-ADM06-UTR-C"}),patch(last.id,{status:"completed",reference:"QA-ADM06-UTR-C"})])).map(x=>x.status()).sort(),[200,409]);
 assert.equal((await db.payment.findUniqueOrThrow({where:{id:paymentId}})).status,"refunded");
 const logs=await db.auditLog.findMany({where:{entityId:r.id,actorId:owner.id}});assert.deepEqual(logs.map(x=>x.action).sort(),["refund.approved","refund.completed","refund.processing"]);
 assert.equal(await db.notification.count({where:{userId:buyer.id,title:{startsWith:"Refund "+r.refundNo+" — "}}}),3);
 d=await open();assert.equal(await d.getByRole("button",{name:"Complete refund",exact:true}).count(),0);await shot(p,"adm06-refund-completed");await p.keyboard.press("Escape");await d.waitFor({state:"hidden"});
 },p);
 await step("ADM06 cashbook UI record, duplicate evidence rejection, reversal and exact filtered movement",async()=>{
 const api=p.request,day=new Date(Date.now()+19800000).toISOString().slice(0,10),root=base+"/api/admin/cash-journal",account="qa-adm06-bank";
 const reportUrl=base+"/api/admin/financial-management?from="+day+"&to="+day+"&account="+account;
 await go(p,"Management finance & cashbook");
 await p.getByRole("heading",{name:"Record bank statement evidence",exact:true}).waitFor();
 const fill=async(ref,amount)=>{await p.getByLabel("Account label",{exact:true}).fill(account);await p.getByLabel("Statement reference",{exact:true}).fill(ref);await p.getByLabel("Booked date",{exact:true}).fill(day);await p.getByLabel("Movement type",{exact:true}).selectOption("other_credit");await p.getByLabel("Amount (₹)",{exact:true}).fill(amount);await p.getByLabel("Statement evidence / note",{exact:true}).fill("QA actual cashbook UI evidence");};
 const submit=p.getByRole("button",{name:"Record cash entry",exact:true});
 await fill("QA-ADM06-CASH","125.37");const cashRequest=u=>u.pathname==="/api/admin/cash-journal",abortCash=r=>r.request().method()==="POST"?r.abort():r.continue();
 await p.route(cashRequest,abortCash);try{const failed=p.waitForEvent("requestfailed",{predicate:r=>cashRequest(new URL(r.url()))&&r.method()==="POST"});await submit.click();await failed;await p.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor({state:"visible"});assert.equal(await db.cashJournalEntry.count({where:{account,reference:"QA-ADM06-CASH"}}),0);}finally{await p.unroute(cashRequest,abortCash);}
 let saved=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await submit.click();assert.equal((await saved).status(),201);await p.getByText("QA-ADM06-CASH",{exact:true}).first().waitFor();
 const entry=await db.cashJournalEntry.findUniqueOrThrow({where:{account_reference:{account,reference:"QA-ADM06-CASH"}}});assert.equal(entry.amountPaise,12537);
 await fill("qa-adm06-cash","125.37");saved=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await submit.click();assert.equal((await saved).status(),409);await p.getByRole("alert").getByText(/already recorded/).waitFor();
 let report=await api.get(reportUrl).then(r=>r.json());assert.equal(report.cash.credit,12537);assert.equal(report.cash.net,12537);
 const reverse=p.locator("div.flex.justify-between").filter({has:p.getByText("QA-ADM06-CASH",{exact:true})}).filter({has:p.getByRole("button",{name:"Reverse entry",exact:true})}).last();
 p.once("dialog",d=>d.accept("QA reversal of wrong bank evidence"));saved=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await reverse.getByRole("button",{name:"Reverse entry",exact:true}).click();assert.equal((await saved).status(),200);
 report=await api.get(reportUrl).then(r=>r.json());assert.equal(report.cash.net,0);assert.equal(report.journal.find(r=>r.id===entry.id).status,"reversed");
 assert.equal((await api.post(root,{data:{action:"reverse",id:entry.id,reason:"QA duplicate reversal"}})).status(),409);
 const logs=await db.auditLog.findMany({where:{entityId:entry.id,actorId:owner.id}});assert.deepEqual(logs.map(x=>x.action).sort(),["cash.record","cash.reverse"]);
 const refund=await db.refund.findUniqueOrThrow({where:{refundNo:"QA-ADM06-REF-A"}}),yesterday=new Date(Date.now()+19800000-86400000).toISOString().slice(0,10);
 const refundEntry={action:"record",account,reference:"QA-ADM06-REFUND-DEBIT",date:yesterday,kind:"refund",sourceId:refund.id,amount:"40.17",note:"QA manual refund bank debit"};
 assert.equal((await api.post(root,{data:refundEntry})).status(),409);
 assert.equal((await api.post(root,{data:{...refundEntry,date:day}})).status(),201);
 assert.equal((await api.post(root,{data:{...refundEntry,date:day,reference:"QA-ADM06-REFUND-DUP"}})).status(),409);
 report=await api.get(reportUrl).then(r=>r.json());assert.equal(report.cash.debit,4017);assert.equal(report.cash.net,-4017);await shot(p,"adm06-cashbook-reversal");
 },p);
 await step("ADM06 GST invoice and credit note UI with exact tax, source identity and duplicate rejection",async()=>{
 const api=p.request,root=base+"/api/admin/tax-documents",day=new Date(Date.now()+19800000).toISOString().slice(0,10),now=new Date();
 const order=await db.order.create({data:{userId:buyer.id,orderNo:"QA-ADM06-GST",customerName:"QA GST buyer",phone:"9999999999",address:"QA GST address",city:"Hyderabad",pincode:"500001",paymentMethod:"cod",subtotal:105,shipping:0,total:105,status:"delivered",deliveredAt:now,invoiceNo:"QA-ADM06-INVOICE",invoiceAt:now,payments:{create:{method:"cod",amount:105,status:"partially_refunded",collectedAt:now}}},include:{payments:true}});
 const refund=await db.refund.create({data:{refundNo:"QA-ADM06-GST-REF",orderId:order.id,paymentId:order.payments[0].id,amount:42,status:"completed",processedAt:now,reference:"QA-GST-UTR"}});
 const baseDoc={kind:"invoice",orderNo:order.orderNo,number:"QA/GST/06I",issuedOn:day,supplierName:"QA fixture supplier",supplierAddress:"QA supplier address",supplierGstin:"36AAAAA0000A1Z0",recipientName:order.customerName,recipientAddress:order.address,placeOfSupply:"36",reviewReference:"QA accountant fixture only",externalIssueConfirmed:true,externalComplianceConfirmed:true,reverseCharge:false,lines:[{description:"QA oil",hsn:"1515",quantity:1,unit:"NOS",taxablePaise:10000,rate:5,cgstPaise:250,sgstPaise:250,igstPaise:0}]};
 assert.equal((await api.post(root,{data:{...baseDoc,lines:[{...baseDoc.lines[0],cgstPaise:249}]}})).status(),400);
 const invoices=await Promise.all([api.post(root,{data:baseDoc}),api.post(root,{data:baseDoc})]);assert.deepEqual(invoices.map(r=>r.status()).sort(),[201,409]);const invoice=(await invoices.find(r=>r.status()===201).json()).document;
 const credit={...baseDoc,kind:"credit_note",number:"QA/GST/06C",refundId:refund.id,lines:[{...baseDoc.lines[0],taxablePaise:4000,cgstPaise:100,sgstPaise:100}]};
 assert.equal((await api.post(root,{data:{...credit,placeOfSupply:"27",lines:[{...credit.lines[0],cgstPaise:0,sgstPaise:0,igstPaise:200}]}})).status(),409);
 assert.equal((await api.post(root,{data:{...credit,recipientGstin:"36BBBBB0000B1Z0"}})).status(),409);
 await go(p,"GST documents");await p.getByLabel("Document type",{exact:true}).selectOption("credit_note");await p.getByLabel("Order number",{exact:true}).fill(order.orderNo);await p.getByRole("button",{name:"Look up order"}).click();await p.getByLabel("Completed refund",{exact:true}).selectOption(refund.id);
 for(const [label,value] of [["External document number",credit.number],["Issue date",day],["Supplier legal name",credit.supplierName],["Supplier GSTIN",credit.supplierGstin],["Supplier address",credit.supplierAddress],["Place of supply (2-digit state code)","36"],["Accountant review reference",credit.reviewReference],["Description line 1","QA oil"],["HSN line 1","1515"],["Taxable value (₹) line 1","40"],["GST rate (%) line 1","5"],["CGST (₹) line 1","1"],["SGST (₹) line 1","1"]])await p.getByLabel(label,{exact:true}).fill(value);
 await p.getByLabel("The document has already been issued externally.").check();await p.getByLabel("The accountant has confirmed applicable statutory requirements, including IRN where required.").check();
 const save=p.getByRole("button",{name:"Register verified document"}),response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="POST");await save.click();assert.equal((await response).status(),201);await p.getByText("Credit note · QA/GST/06C",{exact:false}).waitFor();
 const stored=await db.taxDocument.findUniqueOrThrow({where:{refundId:refund.id}});assert.equal(stored.originalDocumentId,invoice.id);assert.equal(JSON.parse(stored.snapshot).lines[0].taxablePaise,4000);
 assert.equal((await api.post(root,{data:{...credit,number:"QA/GST/06D"}})).status(),409);
 for(const id of [invoice.id,stored.id])assert.equal(await db.auditLog.count({where:{entityId:id,action:"tax_document.register",actorId:owner.id}}),1);
 const print=await cp.request.get(base+"/api/orders/"+order.id+"/tax-document?document="+stored.id);assert.equal(print.status(),200);const html=await print.text();assert.ok(html.includes("Total ₹42.00")&&html.includes("Original QA/GST/06I"));await shot(p,"adm06-gst-credit-note");
 },p);
 await step("ADM07 report UI GST reconciliation, accessible sort and invalid filter recovery",async()=>{
 const day=new Date(Date.now()+19800000).toISOString().slice(0,10),root=base+"/api/admin/reports",q="?type=gst&granularity=month&from="+day+"&to="+day;
 const data=await p.request.get(root+q).then(r=>r.json()),invoice=data.rows.find(r=>r.document_no==="QA/GST/06I"),credit=data.rows.find(r=>r.document_no==="QA/GST/06C");
 assert.equal(invoice.gross,105);assert.equal(credit.gross,-42);assert.equal(Math.round((invoice.gross+credit.gross)*100),6300);assert.equal(Math.round((invoice.total_tax+credit.total_tax)*100),300);
 await go(p,"Business intelligence");await p.getByLabel("Report type",{exact:true}).click();await p.getByRole("option",{name:"GST & tax report",exact:true}).click();
 await p.getByLabel("From date",{exact:true}).fill(day);await p.getByLabel("To date",{exact:true}).fill(day);
 await p.getByText("QA/GST/06C",{exact:true}).waitFor();const sort=p.getByRole("button",{name:"Sort by gross",exact:true});await sort.focus();await p.keyboard.press("Enter");assert.equal(await sort.locator("..").getAttribute("aria-sort"),"ascending");await p.keyboard.press("Enter");assert.equal(await sort.locator("..").getAttribute("aria-sort"),"descending");
 const csv=p.waitForEvent("download");await p.getByRole("link",{name:"Export CSV",exact:true}).click();assert.ok((await csv).suggestedFilename().endsWith(".csv"));
 const excel=p.waitForEvent("download");await p.getByRole("link",{name:"Export Excel (.xlsx)",exact:true}).click();assert.ok((await excel).suggestedFilename().endsWith(".xlsx"));
 const yesterday=new Date(Date.now()+19800000-86400000).toISOString().slice(0,10);await p.getByLabel("To date",{exact:true}).fill(yesterday);await p.getByRole("alert").getByText(/Report unavailable/).waitFor();assert.equal(await p.getByRole("button",{name:"Export CSV",exact:true}).isEnabled(),false);
 await p.getByLabel("To date",{exact:true}).fill(day);await p.getByText("QA/GST/06C",{exact:true}).waitFor();assert.equal(await p.getByRole("link",{name:"Export CSV",exact:true}).count(),1);
 const opsReport=await context();try{await loginStaff(opsReport.page,await actor("OPERATIONS","-adm07-reports"));for(const format of ["json","csv","xlsx"])assert.equal((await opsReport.page.request.get(root+q+"&format="+format)).status(),403);}finally{await opsReport.ctx.close();}
 await shot(p,"adm07-gst-report-reconciliation");
 },p);
 await step("ADM07 cross-report sales, product, collection and export content reconciliation",async()=>{
 const day=new Date(Date.now()+19800000).toISOString().slice(0,10),range="from="+day+"&to="+day,api=p.request,report=base+"/api/admin/reports?",sales=base+"/api/admin/sales-intelligence?"+range;
 const start=new Date(day+"T00:00:00+05:30"),end=new Date(+start+86400000),dates={gte:start,lt:end},money=x=>Math.round(x*100),sum=(rows,k)=>rows.reduce((n,r)=>n+money(r[k]),0);
 const [s,raw,prod,finance,orders,refunds,payments]=await Promise.all([api.get(sales).then(r=>r.json()),api.get(report+"type=sales&granularity=day&"+range).then(r=>r.json()),api.get(report+"type=products&"+range).then(r=>r.json()),api.get(base+"/api/admin/finance-insights?"+range).then(r=>r.json()),db.order.findMany({where:{createdAt:dates,status:{notIn:["cancelled","payment_pending","payment_failed"]}},include:{items:true}}),db.refund.findMany({where:{status:"completed",processedAt:dates}}),db.payment.findMany({where:{status:{in:["success","refunded","partially_refunded"]},collectedAt:dates}})]);
 const gross=sum(orders,"total"),refund=sum(refunds,"amount"),collected=sum(payments,"amount");
 assert.equal(money(s.kpis.value),gross);assert.equal(s.kpis.orders,orders.length);assert.equal(sum(raw.rows,"gross_sales"),gross);assert.equal(sum(raw.rows,"refunds"),refund);assert.equal(sum(raw.rows,"net_sales"),gross-refund);assert.equal(money(s.kpis.refunds),refund);assert.equal(money(s.kpis.collections),collected);assert.equal(finance.totals.collection,collected);assert.equal(finance.totals.refund,refund);
 assert.equal(sum(s.trend,"value"),gross);assert.equal(sum(s.channels,"value"),gross);assert.equal(sum(s.payments,"value"),gross);
 const merchandise=orders.flatMap(o=>o.items).reduce((n,i)=>n+money(i.unitPrice)*Math.max(0,i.qty-i.qtyCancelled),0);
 assert.equal(sum(s.products,"value"),merchandise);assert.equal(sum(prod.rows,"revenue"),merchandise);
 const csv=await api.get(report+"type=sales&granularity=day&"+range+"&format=csv");assert.equal(csv.status(),200);const lines=(await csv.text()).trim().split("\n");assert.equal(lines[0],"period,orders,gross_sales,refunds,net_sales");assert.deepEqual(lines.slice(1),raw.rows.map(r=>raw.columns.map(c=>String(r[c]??"")).join(",")));
 const xlsx=await api.get(report+"type=sales&granularity=day&"+range+"&format=xlsx");assert.equal(xlsx.status(),200);const buffer=await xlsx.body(),files={};let offset=0;while(offset+30<=buffer.length&&buffer.readUInt32LE(offset)===0x04034b50){assert.equal(buffer.readUInt16LE(offset+8),0);const size=buffer.readUInt32LE(offset+18),nameLen=buffer.readUInt16LE(offset+26),extra=buffer.readUInt16LE(offset+28),name=buffer.subarray(offset+30,offset+30+nameLen).toString();const start=offset+30+nameLen+extra;files[name]=buffer.subarray(start,start+size).toString();offset=start+size;}
 const xml=files["xl/worksheets/sheet1.xml"];assert.ok(xml);for(const [i,row] of raw.rows.entries()){for(const [col,key] of [["B","orders"],["C","gross_sales"],["D","refunds"],["E","net_sales"]])assert.ok(xml.includes('<c r="'+col+(i+2)+'" s="2"><v>'+row[key]+'</v></c>'));}assert.ok(files["xl/worksheets/sheet2.xml"].includes(day));
 await go(p,"Sales & customer intelligence");await p.getByText("Underlying orders",{exact:true}).waitFor();await p.getByLabel("From",{exact:true}).fill(day);await p.getByLabel("To",{exact:true}).fill(day);
 await p.getByText("Underlying orders",{exact:true}).waitFor();await p.getByRole("link",{name:"Excel",exact:true}).waitFor();const invalid=new Date(Date.now()+19800000-86400000).toISOString().slice(0,10);
 await p.getByLabel("To",{exact:true}).fill(invalid);await p.getByRole("alert").getByText(/Invalid reporting dates/).waitFor();assert.equal(await p.getByRole("link",{name:"Excel",exact:true}).count(),0);assert.equal(await p.getByText("Underlying orders",{exact:true}).count(),0);
 await p.getByLabel("To",{exact:true}).fill(day);await p.getByText("Underlying orders",{exact:true}).waitFor();await p.getByRole("link",{name:"Excel",exact:true}).waitFor();await shot(p,"adm07-sales-cross-report");
 },p);
 await step("ADM07 inventory analytics against stock reports and independent batch journal",async()=>{
 const api=p.request,root=base+"/api/admin/inventory-intelligence",data=await api.get(root).then(r=>r.json()),stock=await api.get(base+"/api/admin/reports?type=inventory").then(r=>r.json()),batches=await db.productBatch.findMany(),journal=await db.stockMovement.groupBy({by:["batchId"],_sum:{delta:true},_count:{_all:true}});
 const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0),balances=new Map(journal.map(r=>[r.batchId,r]));
 assert.equal(data.summary.remaining,sum(batches,"qty"));assert.equal(data.summary.sellable,sum(stock.rows,"stock"));assert.equal(data.summary.sellable,sum(data.packs,"stock"));assert.equal(data.summary.notSellable,data.summary.remaining-data.summary.sellable);
 const expected=batches.map(b=>{const j=balances.get(b.id);return {id:b.id,balance:j?j._sum.delta??0:null,qty:b.qty};});
 assert.equal(data.reconciliation.total,batches.length);assert.equal(data.reconciliation.matched,expected.filter(b=>b.balance!==null&&b.balance===b.qty).length);assert.equal(data.reconciliation.review,batches.length-data.reconciliation.matched);
 for(const row of data.reconciliation.rows){const e=expected.find(x=>x.id===row.batchId);assert.equal(row.quantity,e.qty);assert.equal(row.journalBalance,e.balance);assert.equal(row.difference,e.balance===null?null:e.qty-e.balance);}
 await go(p,"Inventory intelligence");await p.getByRole("button",{name:"Stock reconciliation",exact:true}).click();await p.getByRole("heading",{name:"System stock reconciliation",exact:true}).waitFor();await p.getByPlaceholder("Filter visible records").fill("QA-ONLINE-ALLOCATION");const row=p.getByRole("row").filter({hasText:"QA-ONLINE-ALLOCATION"});await row.waitFor();assert.equal(await row.count(),1);
 const batch=batches.find(b=>b.batchCode==="QA-ONLINE-ALLOCATION");assert.ok(batch);const recorded=data.reconciliation.rows.find(r=>r.batchId===batch.id);assert.ok(recorded);assert.equal(await row.locator("td").nth(1).innerText(),String(recorded.quantity));assert.equal(await row.locator("td").nth(2).innerText(),String(recorded.journalBalance??"Unknown"));
 const download=p.waitForEvent("download");await p.getByRole("link",{name:"Export full reconciliation",exact:true}).click();assert.ok((await download).suggestedFilename().endsWith(".xlsx"));await shot(p,"adm07-stock-reconciliation");
 },p);
 await step("ADM07 CRM portfolio reconciliation, retention filtering and private export recovery",async()=>{
 const fresh=await context(),p=fresh.page;const trace=[];
 const isCrm=u=>new URL(u).pathname==="/api/admin/crm";
 p.on("request",r=>{if(isCrm(r.url()))trace.push({event:"request",url:r.url()});});p.on("response",r=>{if(isCrm(r.url()))trace.push({event:"response",url:r.url(),status:r.status()});});p.on("requestfailed",r=>{if(isCrm(r.url()))trace.push({event:"failed",url:r.url(),error:r.failure()?.errorText});});
 try{await loginStaff(p,await actor("SUPER_ADMIN","-adm07-crm-isolated"));
 const api=p.request,root=base+"/api/admin/crm",customer=await db.user.findUniqueOrThrow({where:{email:"rd10-retention@example.invalid"}}),q="?q="+encodeURIComponent(customer.email);
 const [report,users,orders]=await Promise.all([api.get(root).then(r=>r.json()),db.user.findMany({where:{role:"CUSTOMER"},select:{id:true}}),db.order.findMany({where:{user:{role:"CUSTOMER"}},include:{payments:true,refunds:true}})]);
 const paise=n=>Math.round(n*100),live=orders.filter(o=>!["cancelled","payment_pending","payment_failed"].includes(o.status)&&o.createdAt<=new Date()),counts=new Map();for(const o of live)counts.set(o.userId,(counts.get(o.userId)??0)+1);
 const collected=orders.flatMap(o=>o.payments).filter(p=>["success","partially_refunded","refunded"].includes(p.status)).reduce((n,x)=>n+paise(x.amount),0),refunded=orders.flatMap(o=>o.refunds).filter(r=>r.status==="completed").reduce((n,r)=>n+paise(r.amount),0);
 assert.equal(report.summary.accounts,users.length);assert.equal(report.summary.buyers,counts.size);assert.equal(report.summary.repeatBuyers,[...counts.values()].filter(n=>n>=2).length);assert.equal(report.summary.netCollectedPaise,collected-refunded);assert.equal(report.segments.reduce((n,r)=>n+r.customers,0),users.length);
 const filtered=await api.get(root+q+"&segment=Lapsed&mode=retention").then(r=>r.json());assert.equal(filtered.total,1);assert.equal(filtered.customers[0].netCollectedPaise,9000);
 const exportResponse=await api.get(root+q+"&format=xlsx");assert.equal(exportResponse.status(),200);const exported=(await exportResponse.body()).toString("utf8");assert.ok(exported.includes("<v>9000</v>"));assert.ok(!exported.includes(customer.email)&&!exported.includes(customer.id)&&!exported.includes(customer.name));
 await go(p,"Customer intelligence & retention");await p.getByLabel("Search customer",{exact:true}).fill(customer.email);await p.getByRole("button",{name:customer.name,exact:true}).waitFor();await p.getByLabel("Segment",{exact:true}).selectOption("Lapsed");await p.getByLabel("Opportunity",{exact:true}).selectOption("retention");await p.getByRole("button",{name:customer.name,exact:true}).waitFor();assert.equal(await p.getByRole("link",{name:"Export de-identified metrics",exact:true}).count(),1);
 const abortSearch=u=>u.pathname==="/api/admin/crm"&&u.searchParams.get("q")==="QA nonexistent customer"&&!u.searchParams.has("id");
 const abort=r=>r.abort();await p.route(abortSearch,abort);
 try{const failed=p.waitForEvent("requestfailed",{predicate:r=>abortSearch(new URL(r.url()))});await p.getByLabel("Search customer",{exact:true}).fill("QA nonexistent customer");await failed;await p.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor({state:"visible"});assert.equal(await p.getByRole("link",{name:"Export de-identified metrics",exact:true}).count(),0);assert.equal(await p.getByRole("button",{name:customer.name,exact:true}).count(),0);}finally{await p.unroute(abortSearch,abort);}
 const listRecovered=p.waitForResponse(r=>{const u=new URL(r.url());return isCrm(r.url())&&u.searchParams.get("q")===customer.email&&u.searchParams.get("segment")==="Lapsed"&&u.searchParams.get("mode")==="retention"&&r.request().method()==="GET";});
 await p.getByLabel("Search customer",{exact:true}).fill(customer.email);assert.equal((await listRecovered).status(),200);
 await p.getByRole("button",{name:customer.name,exact:true}).waitFor();
 const detailMatch=u=>u.pathname==="/api/admin/crm"&&u.searchParams.get("id")===customer.id;
 const detailResponse=()=>p.waitForResponse(r=>detailMatch(new URL(r.url()))&&r.request().method()==="GET");
 let recovered=detailResponse();await p.getByRole("button",{name:customer.name,exact:true}).click();assert.equal((await recovered).status(),200);await p.getByRole("heading",{name:customer.name,exact:true}).waitFor();
 await p.getByRole("button",{name:"Back to portfolio",exact:true}).click();
 await p.route(detailMatch,abort);
 try{const failed=p.waitForEvent("requestfailed",{predicate:r=>detailMatch(new URL(r.url()))});await p.getByRole("button",{name:customer.name,exact:true}).click();await failed;await p.getByRole("button",{name:"Retry customer history",exact:true}).waitFor();assert.equal(await p.getByRole("heading",{name:customer.name,exact:true}).count(),0);}finally{await p.unroute(detailMatch,abort);}
 recovered=detailResponse();await p.getByRole("button",{name:"Retry customer history",exact:true}).click();assert.equal((await recovered).status(),200);await p.getByRole("heading",{name:customer.name,exact:true}).waitFor();
 await p.getByRole("button",{name:"Back to portfolio",exact:true}).click();recovered=detailResponse();await p.getByRole("button",{name:customer.name,exact:true}).click();assert.equal((await recovered).status(),200);await p.getByRole("heading",{name:customer.name,exact:true}).waitFor();await shot(p,"adm07-crm-reconciliation");
 }catch(e){console.error("ADM07 CRM REQUEST TRACE",JSON.stringify(trace));await shot(p,"failed-adm07-crm-isolated").catch(()=>{});throw e;}finally{await writeFile(dir+"/adm07-crm-request-trace.json",JSON.stringify(trace,null,2));await fresh.ctx.close();}
 },p);
 await step("ADM07 executive reporting current and previous period reconciliation, workbook formulas and recovery",async()=>{
 const root=base+"/api/admin/executive-report",api=p.request,day=new Date(Date.now()+19800000).toISOString().slice(0,10),start=new Date(day+"T00:00:00+05:30"),previous=new Date(+start-86400000),end=new Date(+start+86400000),priorDay=new Date(+previous+19800000).toISOString().slice(0,10),scope="?from="+day+"&to="+day;
 const response=await api.get(root+scope);assert.equal(response.status(),200);const d=await response.json();
 async function reconcile(from,to,period){
 const dates={gte:from,lt:to},[orders,delivered,payments,refunds,bank,expenses]=await Promise.all([db.order.findMany({where:{createdAt:dates,status:{notIn:["cancelled","payment_pending","payment_failed"]}}}),db.order.count({where:{deliveredAt:dates,status:{in:["delivered","returned"]}}}),db.payment.findMany({where:{collectedAt:dates,status:{in:["success","partially_refunded","refunded"]}}}),db.refund.findMany({where:{processedAt:dates,status:"completed"}}),db.cashJournalEntry.findMany({where:{bookedAt:dates,reversedAt:null}}),db.businessExpense.findMany({where:{incurredAt:dates,reversedAt:null}})]);
 const sum=(rows,key)=>rows.reduce((n,r)=>n+Math.round(r[key]*100),0),credit=bank.filter(r=>["settlement","other_credit"].includes(r.kind)).reduce((n,r)=>n+r.amountPaise,0),debit=bank.filter(r=>!["settlement","other_credit"].includes(r.kind)).reduce((n,r)=>n+r.amountPaise,0),collections=sum(payments,"amount"),refund=sum(refunds,"amount");
 const expected={orders:orders.length,orderValuePaise:sum(orders,"total"),delivered,collectionsPaise:collections,refundsPaise:refund,netCollectionsPaise:collections-refund,bankCreditsPaise:credit,bankDebitsPaise:debit,netBankMovementPaise:credit-debit,expensePaise:expenses.reduce((n,r)=>n+r.amountPaise,0)};
 for(const [key,value] of Object.entries(expected)){assert.equal(d.kpis[key][period],value,key+" "+period);if(key in d[period][0])assert.equal(d[period][0][key],value,key+" daily "+period);}
 return expected;
 }
 const cur=await reconcile(start,end,"current"),prev=await reconcile(previous,start,"previous");assert.equal(d.scope.previousFrom,priorDay);assert.equal(d.current[0].day,day);assert.equal(d.previous[0].day,priorDay);
 for(const key of Object.keys(cur)){const expected=prev[key]===0?null:(cur[key]-prev[key])/Math.abs(prev[key])*100;assert.equal(d.kpis[key].change===null,expected===null,key+" null comparison");if(expected!==null)assert.ok(Math.abs(d.kpis[key].change-expected)<1e-8,key+" percentage");}
 const sales=await api.get(base+"/api/admin/sales-intelligence"+scope).then(r=>r.json()),inv=await api.get(base+"/api/admin/inventory-intelligence").then(r=>r.json());assert.equal(d.kpis.orderValuePaise.current,Math.round(sales.kpis.value*100));assert.equal(d.kpis.netCollectionsPaise.current,Math.round(sales.kpis.netCollections*100));assert.equal(d.snapshot.sellableBatchUnits,inv.summary.sellable);
 const x=await api.get(root+scope+"&format=xlsx");assert.equal(x.status(),200);const buf=await x.body(),files={};let offset=0;while(offset+30<=buf.length&&buf.readUInt32LE(offset)===0x04034b50){assert.equal(buf.readUInt16LE(offset+8),0);const size=buf.readUInt32LE(offset+18),nameLen=buf.readUInt16LE(offset+26),extra=buf.readUInt16LE(offset+28),name=buf.subarray(offset+30,offset+30+nameLen).toString(),pos=offset+30+nameLen+extra;files[name]=buf.subarray(pos,pos+size).toString();offset=pos+size;}
 const summary=files["xl/worksheets/sheet1.xml"];assert.ok(summary);for(const [i,key] of Object.keys(d.kpis).entries()){if(!(key in cur))continue;const row=i+2;for(const [col,val] of [["B",cur[key]],["C",prev[key]]]){const cell=summary.match(new RegExp('<c r="'+col+row+'"[^>]*>(.*?)</c>'))?.[1];assert.ok(cell&&cell.includes("<f>")&&cell.includes("<v>"+val+"</v>"),key+" "+col+" formula/cache");}}assert.ok(files["xl/worksheets/sheet2.xml"].includes(day));assert.ok(files["xl/worksheets/sheet3.xml"].includes(priorDay));
 await go(p,"Executive reporting");await p.getByRole("heading",{name:"Management period comparison",exact:true}).waitFor();const from=p.getByLabel("From (IST)",{exact:true}),to=p.getByLabel("To (IST)",{exact:true}),apply=p.getByRole("button",{name:"Apply live period",exact:true}),exportLink=p.getByRole("link",{name:"Export executive workbook",exact:true});
 const match=u=>u.pathname==="/api/admin/executive-report"&&u.searchParams.get("from")===day&&u.searchParams.get("to")===day&&!u.searchParams.has("format");
 await from.fill(day);await to.fill(day);let done=p.waitForResponse(r=>match(new URL(r.url())));await apply.click();assert.equal((await done).status(),200);await exportLink.waitFor();
 await p.getByLabel("Chart measure",{exact:true}).selectOption("orders");await p.getByRole("button",{name:"Show chart data",exact:true}).click();const evidence=p.getByRole("table",{name:"Confirmed orders — daily evidence",exact:true});await evidence.waitFor();assert.equal(await evidence.locator("tbody tr").count(),1);assert.deepEqual(await evidence.locator("tbody tr td").allTextContents(),[day,String(cur.orders),priorDay,String(prev.orders)]);
 const dl=p.waitForEvent("download");await exportLink.click();assert.ok((await dl).suggestedFilename().endsWith(".xlsx"));
 await to.fill(priorDay);await apply.click();await p.getByRole("button",{name:"Retry executive report",exact:true}).waitFor();assert.equal(await exportLink.count(),0);assert.equal(await evidence.count(),0);
 await to.fill(day);done=p.waitForResponse(r=>match(new URL(r.url())));await apply.click();assert.equal((await done).status(),200);await evidence.waitFor();await exportLink.waitFor();
 for(const width of [1024,768,390]){await p.setViewportSize({width,height:844});await fit(p);}await p.setViewportSize({width:1440,height:1000});await shot(p,"adm07-executive-reconciliation");
 },p);
 await step("ADM08 studio draft interruption, concurrent publication version and anonymous storefront synchronization",async()=>{
 const fresh=await context(),p=fresh.page,visitor=await context(true),v=visitor.page;let original=null;
 try{
 await loginStaff(p,await actor("SUPER_ADMIN","-adm08-studio"));const api=p.request,url=base+"/api/admin/website-cms",legacy=base+"/api/admin/website-content";
 const read=async()=>{const r=await api.get(url);assert.equal(r.status(),200);return (await r.json()).state;};
 const apply=async(version,action,extra={})=>{const r=await api.post(url,{data:{version,action,...extra}});assert.equal(r.status(),200,await r.text());return (await r.json()).state;};
 const state=await read();original=structuredClone(state.published);const title="QA ADM08 published homepage",announcement="QA ADM08 store announcement",bannerTitle="QA ADM08 seasonal promotion";
 await go(p,"Website content & banners");const hero=p.getByLabel("Hero heading",{exact:true}),save=p.getByRole("button",{name:"Save draft",exact:true}),publish=p.getByRole("button",{name:"Publish website",exact:true});
 await hero.fill(title);await p.getByLabel("Top announcement",{exact:true}).fill(announcement);assert.ok(await publish.isDisabled());
 const isSave=u=>u.pathname==="/api/admin/website-cms",abort=r=>r.request().method()==="POST"?r.abort():r.continue();
 await p.route(isSave,abort);try{const failed=p.waitForEvent("requestfailed",{predicate:r=>isSave(new URL(r.url()))&&r.method()==="POST"});await save.click();await failed;await p.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor();assert.equal((await read()).version,state.version);assert.equal(await hero.inputValue(),title);assert.ok(await publish.isDisabled());}finally{await p.unroute(isSave,abort);}
 const saved=p.waitForResponse(r=>isSave(new URL(r.url()))&&r.request().method()==="POST");await save.click();assert.equal((await saved).status(),200);await p.getByText(/Revision \d+ · Draft saved/).waitFor();let current=await read();assert.equal(current.draft.core.heroTitle,title);assert.notEqual(current.published.core.heroTitle,title);
 await v.goto(base);assert.equal(await v.getByRole("heading",{name:title,exact:true}).count(),0);
 const legacyChange={...current.published.core,announcement:"QA ADM08 concurrent legacy release"};assert.equal((await api.patch(legacy,{data:legacyChange})).status(),200);const updated=await read();assert.equal(updated.version,current.version+1);assert.equal(updated.draft.core.heroTitle,title);assert.equal(updated.published.core.announcement,legacyChange.announcement);
 p.once("dialog",d=>d.accept());const stale=p.waitForResponse(r=>isSave(new URL(r.url()))&&r.request().method()==="POST");await publish.click();assert.equal((await stale).status(),409);await p.getByRole("alert").filter({hasText:/Content changed/}).waitFor();assert.notEqual((await read()).published.core.heroTitle,title);
 await p.getByRole("button",{name:"Reload",exact:true}).click();await p.getByText(new RegExp("Revision "+updated.version+" · Draft saved")).waitFor();assert.equal(await hero.inputValue(),title);
 await p.getByRole("button",{name:"Banners",exact:true}).click();await p.getByRole("button",{name:"Add banner",exact:true}).click();const details=p.locator("details").last();assert.match(await details.locator("summary").innerText(),/New banner/);await details.locator("summary").click();await details.getByLabel("Banner title",{exact:true}).fill(bannerTitle);await details.getByLabel("Banner message",{exact:true}).fill("Seasonal store promotion");const saveBanner=p.waitForResponse(r=>isSave(new URL(r.url()))&&r.request().method()==="POST");await save.click();assert.equal((await saveBanner).status(),200);await p.getByText(/Revision \d+ · Draft saved/).waitFor();current=await read();assert.equal(current.draft.banners.find(b=>b.title===bannerTitle).enabled,true);assert.ok(!current.published.banners.some(b=>b.title===bannerTitle));
 await v.reload();assert.equal(await v.getByText(bannerTitle,{exact:true}).count(),0);p.once("dialog",d=>d.accept());const published=p.waitForResponse(r=>isSave(new URL(r.url()))&&r.request().method()==="POST");await publish.click();assert.equal((await published).status(),200);current=await read();assert.equal(current.published.core.heroTitle,title);assert.ok(current.published.banners.some(b=>b.title===bannerTitle));
 const coreRow=await db.setting.findUniqueOrThrow({where:{key:"website-content"}});assert.equal(JSON.parse(coreRow.value).heroTitle,title);const cmsRow=await db.setting.findUniqueOrThrow({where:{key:"website-cms"}});assert.equal(JSON.parse(cmsRow.value).version,current.version);
 await v.reload();await v.getByRole("heading",{name:title,exact:true}).waitFor();await v.getByText(bannerTitle,{exact:true}).first().waitFor();await fit(v);await shot(v,"adm08-published-storefront-mobile");
 assert.equal((await v.request.get(url)).status(),401);assert.equal((await v.request.post(url,{data:{version:current.version,action:"publish"}})).status(),401);
 const opsContext=await context();try{await loginStaff(opsContext.page,await actor("OPERATIONS","-adm08-cms"));assert.equal((await opsContext.page.request.get(url)).status(),403);assert.equal((await opsContext.page.request.post(url,{data:{version:current.version,action:"publish"}})).status(),403);}finally{await opsContext.ctx.close();}
 await p.getByRole("button",{name:"Homepage",exact:true}).click();await fit(p);await shot(p,"adm08-studio-verified");
 }finally{try{if(original){const api=p.request,url=base+"/api/admin/website-cms",s=(await api.get(url).then(r=>r.json())).state;const saved=await api.post(url,{data:{version:s.version,action:"save",document:original}});assert.equal(saved.status(),200);const next=(await saved.json()).state;assert.equal((await api.post(url,{data:{version:next.version,action:"publish"}})).status(),200);}}finally{await visitor.ctx.close();await fresh.ctx.close();}}
 },p);
 await step("ADM08 homepage layout, navigation, uploaded media privacy and protected media lifecycle",async()=>{
 const fresh=await context(),p=fresh.page,visitor=await context(true),v=visitor.page;let original=null;
 try{
 await loginStaff(p,await actor("SUPER_ADMIN","-adm08-layout"));const api=p.request,url=base+"/api/admin/website-cms",media=base+"/api/admin/website-media";
 const read=async()=>{const r=await api.get(url);assert.equal(r.status(),200);return (await r.json()).state;};
 const initial=await read();original=structuredClone(initial.published);
 await go(p,"Website content & banners");await p.getByRole("button",{name:"Sections & navigation",exact:true}).click();
 const shop=p.locator('details[data-section="shop"]'),editorial=p.locator('details[data-section="editorial"]'),compare=p.locator('details[data-section="compare"]');
 await shop.locator("summary").click();assert.ok(await shop.getByRole("checkbox",{name:"Show Product catalogue",exact:true}).isDisabled());
 await editorial.locator("summary").click();await editorial.getByRole("checkbox",{name:"Show Custom editorial section",exact:true}).check();await editorial.getByLabel("Section heading",{exact:true}).fill("QA ADM08 editorial layout");await editorial.getByLabel("Section text",{exact:true}).fill("QA editable store story");await editorial.getByRole("button",{name:"Move up",exact:true}).click();
 await compare.locator("summary").click();await compare.getByRole("checkbox",{name:"Show Product comparison",exact:true}).uncheck();
 await p.getByLabel("Navigation label shop",{exact:true}).fill("QA Shop layout");await p.getByLabel("Add navigation item",{exact:true}).selectOption("editorial");await p.getByLabel("Navigation label editorial",{exact:true}).fill("QA Editorial nav");
 await p.getByRole("button",{name:"Media & gallery",exact:true}).click();
 const sharp=(await import("sharp")).default,photo=await sharp({create:{width:128,height:80,channels:3,background:"#739a84"}}).png().toBuffer();
 const upload=async()=>{const response=p.waitForResponse(r=>r.url()===media&&r.request().method()==="POST");await p.getByLabel("Upload website image",{exact:true}).setInputFiles({name:"adm08.png",mimeType:"image/png",buffer:photo});const r=await response;assert.equal(r.status(),201);const id=(await r.json()).id;await p.locator('figure[data-media="'+id+'"]').waitFor();return id;};
 const id=await upload(),orphan=await upload(),image=base+"/api/website-media/"+id;
 const figure=p.locator('figure[data-media="'+id+'"]'),unused=p.locator('figure[data-media="'+orphan+'"]');
 assert.equal((await v.request.get(image)).status(),404);assert.equal((await api.get(image)).status(),200);
 p.once("dialog",d=>d.accept());const removed=p.waitForResponse(r=>r.url()===media+"?id="+orphan&&r.request().method()==="DELETE");await unused.getByRole("button",{name:"Delete unused image",exact:true}).click();assert.equal((await removed).status(),200);await unused.waitFor({state:"hidden"});assert.equal(await db.privateAttachment.count({where:{id:orphan}}),0);
 await figure.getByRole("button",{name:"Use as hero",exact:true}).click();await figure.getByRole("button",{name:"Add to gallery",exact:true}).click();await p.getByLabel("Gallery image alternative text",{exact:true}).fill("QA gallery photo");await p.getByLabel("Caption",{exact:true}).fill("QA ADM08 gallery caption");
 await p.getByRole("button",{name:"Homepage",exact:true}).click();await p.getByLabel("Hero image alternative text",{exact:true}).fill("QA hero photo");
 const save=p.getByRole("button",{name:"Save draft",exact:true}),publish=p.getByRole("button",{name:"Publish website",exact:true});await save.click();await p.getByText(/Revision \d+ · Draft saved/).waitFor();let current=await read();assert.equal(current.draft.heroImage.mediaId,id);assert.equal(current.draft.gallery.at(-1).caption,"QA ADM08 gallery caption");assert.ok(current.draft.sections.findIndex(s=>s.id==="editorial")<original.sections.findIndex(s=>s.id==="editorial"));assert.equal(current.draft.sections.find(s=>s.id==="compare").enabled,false);assert.equal((await api.delete(media+"?id="+id)).status(),409);
 assert.equal((await v.request.get(image)).status(),404);
 p.once("dialog",d=>d.accept());const response=p.waitForResponse(r=>r.url()===url&&r.request().method()==="POST");await publish.click();assert.equal((await response).status(),200);current=await read();assert.equal(current.published.heroImage.mediaId,id);assert.equal((await v.request.get(image)).headers()["content-type"],"image/webp");assert.equal((await api.delete(media+"?id="+id)).status(),409);
 await v.goto(base);await v.getByRole("heading",{name:"QA ADM08 editorial layout",exact:true}).waitFor();await v.getByText("QA ADM08 gallery caption",{exact:true}).waitFor();assert.equal(await v.locator("#compare").count(),0);assert.equal(await v.locator("#shop").count(),1);assert.ok(await v.locator('footer a[href="#editorial"]').count()>0);assert.equal(await v.locator('footer a[href="#editorial"]').first().innerText(),"QA Editorial nav");await fit(v);await shot(v,"adm08-layout-media-mobile");
 const audit=await db.auditLog.findFirst({where:{action:"website.media_delete",entityId:orphan}});assert.ok(audit);assert.equal((await v.request.delete(media+"?id="+id)).status(),401);
 }finally{try{if(original){const api=p.request,url=base+"/api/admin/website-cms",s=(await api.get(url).then(r=>r.json())).state;const saved=await api.post(url,{data:{version:s.version,action:"save",document:original}});assert.equal(saved.status(),200);const next=(await saved.json()).state;assert.equal((await api.post(url,{data:{version:next.version,action:"publish"}})).status(),200);const id=s.published.heroImage.mediaId;if(id&&id!==original.heroImage.mediaId){assert.equal((await v.request.get(base+"/api/website-media/"+id)).status(),404);assert.equal((await api.delete(base+"/api/admin/website-media?id="+id)).status(),409);}}}finally{await visitor.ctx.close();await fresh.ctx.close();}}
 },p);
 await step("ADM08 promotional banners coupon lifecycle, visibility windows and historical reference protection",async()=>{
 const fresh=await context(),p=fresh.page,visitor=await context(true),v=visitor.page;let original=null;
 try{
 await loginStaff(p,await actor("SUPER_ADMIN","-adm08-promos"));const api=p.request,url=base+"/api/admin/website-cms",coupons=base+"/api/admin/coupons";
 const read=async()=>{const r=await api.get(url);assert.equal(r.status(),200);return (await r.json()).state;};
 const command=async(version,action,extra={})=>{const r=await api.post(url,{data:{version,action,...extra}});assert.equal(r.status(),200,await r.text());return (await r.json()).state;};
 const initial=await read();original=structuredClone(initial.published);
 const created=await api.post(coupons,{data:{code:"QAADM08PROMO",kind:"pct",value:10,maxUses:1}});assert.equal(created.status(),201);const c=(await created.json()).coupon,cpUrl=coupons+"?id="+c.id;
 const title="QA ADM08 coupon promotion",legacyTitle="QA ADM08 campaign",futureTitle="QA ADM08 future offer",expiredTitle="QA ADM08 expired offer",disabledTitle="QA ADM08 disabled offer",day=new Date(Date.now()+19800000).toISOString().slice(0,10);
 const banner=(title,extra={})=>({id:randomUUID(),enabled:true,title,body:"Seasonal offer",image:{mediaId:"",alt:""},buttonLabel:"Browse",href:"#shop",startsAt:null,endsAt:null,couponCode:c.code,tone:"forest",...extra});
 const draft={...original,core:{...original.core,campaignEnabled:true,campaignTitle:legacyTitle,campaignDescription:"Seasonal savings",couponCode:c.code,start:day,end:day},banners:[banner(title),banner(futureTitle,{startsAt:new Date(Date.now()+86400000).toISOString()}),banner(expiredTitle,{endsAt:new Date(Date.now()-86400000).toISOString()}),banner(disabledTitle,{enabled:false})]};
 const invalid={...draft,banners:[banner("QA missing",{couponCode:"QAUNKNOWN08"})]};assert.equal((await api.post(url,{data:{version:initial.version,action:"save",document:invalid}})).status(),400);
 let state=await command(initial.version,"save",{document:draft});
 await go(p,"Website content & banners");await p.getByRole("button",{name:"Banners",exact:true}).click();const first=p.locator("details").filter({has:p.locator("summary").filter({hasText:title})});await first.locator("summary").click();const select=first.getByLabel("Linked coupon (optional)",{exact:true});assert.equal(await select.inputValue(),c.code);assert.match(await select.locator("option:checked").innerText(),/Publicly eligible/);
 await v.goto(base);assert.equal(await v.getByRole("region",{name:"Featured banners"}).getByText(title,{exact:true}).count(),0);
 p.once("dialog",d=>d.accept());const pub=p.waitForResponse(r=>r.url()===url&&r.request().method()==="POST");await p.getByRole("button",{name:"Publish website",exact:true}).click();assert.equal((await pub).status(),200);state=await read();const revision=state.history[0].id;
 async function visibility(show){await v.reload();const featured=v.getByRole("region",{name:"Featured banners"}),campaign=v.getByRole("region",{name:"Current promotion"});if(show){await featured.getByText(title,{exact:true}).waitFor();await campaign.getByRole("heading",{name:legacyTitle,exact:true}).waitFor();}else{assert.equal(await featured.getByText(title,{exact:true}).count(),0);assert.equal(await campaign.getByRole("heading",{name:legacyTitle,exact:true}).count(),0);}for(const text of [futureTitle,expiredTitle,disabledTitle])assert.equal(await featured.getByText(text,{exact:true}).count(),0);}
 await visibility(true);await fit(v);await shot(v,"adm08-valid-campaign-mobile");
 for(const [patch,status] of [[{active:false},"Inactive"],[{active:true,audience:"repeat"},"Restricted audience"],[{audience:"all",validFrom:new Date(Date.now()+86400000+19800000).toISOString().slice(0,10)},"Not started"],[{validFrom:"",validTo:new Date(Date.now()-86400000+19800000).toISOString().slice(0,10)},"Expired"]]){
 assert.equal((await api.patch(cpUrl,{data:patch})).status(),200);await visibility(false);const statusData=await api.get(url).then(r=>r.json());assert.equal(statusData.coupons.find(x=>x.code===c.code).status,status);
 }
 assert.equal((await api.patch(cpUrl,{data:{validTo:""}})).status(),200);await visibility(true);
 await db.coupon.update({where:{id:c.id},data:{usedCount:1}});await visibility(false);assert.equal((await api.get(url).then(r=>r.json())).coupons.find(x=>x.code===c.code).status,"Exhausted");await db.coupon.update({where:{id:c.id},data:{usedCount:0}});await visibility(true);
 state=await command(state.version,"save",{document:original});state=await command(state.version,"publish");
 const deletion=await api.delete(cpUrl);assert.equal(deletion.status(),200);assert.equal((await deletion.json()).deactivated,true);assert.equal((await db.coupon.findUniqueOrThrow({where:{id:c.id}})).active,false);
 state=await command(state.version,"restore",{revisionId:revision});assert.equal(state.draft.core.couponCode,c.code);state=await command(state.version,"publish");await visibility(false);
 const reload=p.waitForResponse(r=>r.url()===url&&r.request().method()==="GET");await p.getByRole("button",{name:"Reload",exact:true}).click();const refreshed=await reload;assert.equal(refreshed.status(),200);const evidence=await refreshed.json();assert.equal(evidence.state.version,state.version);assert.equal(evidence.coupons.find(x=>x.code===c.code).status,"Inactive");
 await p.getByText(new RegExp("Revision "+state.version+" · Draft saved")).waitFor();await p.getByRole("button",{name:"Banners",exact:true}).click();const current=p.locator("details").filter({has:p.locator("summary").filter({hasText:title})});await current.waitFor();if(await current.getAttribute("open")===null)await current.locator("summary").click();
 const restoredCoupon=current.getByLabel("Linked coupon (optional)",{exact:true});await restoredCoupon.waitFor({state:"visible"});assert.equal(await restoredCoupon.inputValue(),c.code);assert.match(await restoredCoupon.locator("option:checked").textContent(),/Inactive/);await current.getByText("Coupon status: Inactive",{exact:true}).waitFor({state:"visible"});await fit(p);await shot(p,"adm08-coupon-inactive-studio");
 }finally{try{if(original){const api=p.request,url=base+"/api/admin/website-cms",s=(await api.get(url).then(r=>r.json())).state;const saved=await api.post(url,{data:{version:s.version,action:"save",document:original}});assert.equal(saved.status(),200);const next=(await saved.json()).state;assert.equal((await api.post(url,{data:{version:next.version,action:"publish"}})).status(),200);}}finally{await visitor.ctx.close();await fresh.ctx.close();}}
 },p);
 await step("ADM08 scheduled publication cancellation conflict recovery and rollback",async()=>{
 const fresh=await context(),p=fresh.page,visitor=await context(true),v=visitor.page;let original=null;
 try{
 await loginStaff(p,await actor("SUPER_ADMIN","-adm08-scheduling"));const api=p.request,url=base+"/api/admin/website-cms",legacy=base+"/api/admin/website-content";
 const read=async()=>{const r=await api.get(url);assert.equal(r.status(),200);return (await r.json()).state;};
 const post=(version,action,extra={})=>api.post(url,{data:{version,action,...extra}});
 const apply=async(version,action,extra={})=>{const r=await post(version,action,extra);assert.equal(r.status(),200,await r.text());return (await r.json()).state;};
 const initial=await read();original=structuredClone(initial.published);assert.equal(initial.scheduled,null);
 const first="QA ADM08 scheduled headline",later="QA ADM08 private next draft",conflict="QA ADM08 newer publication";
 const edit=title=>({...original,core:{...original.core,heroTitle:title}});
 let current=await apply(initial.version,"save",{document:edit(first)});
 assert.equal((await post(current.version,"schedule",{at:new Date(Date.now()-60000).toISOString()})).status(),400);
 await go(p,"Website content & banners");const field=p.getByLabel("Publication date and time IST",{exact:true}),schedule=p.getByRole("button",{name:"Schedule publication",exact:true}),cancel=p.getByRole("button",{name:"Cancel schedule",exact:true});
 const local=new Date(Date.now()+19800000+3600000).toISOString().slice(0,16);await field.fill(local);
 async function clickCommand(button){p.once("dialog",d=>d.accept());const r=p.waitForResponse(r=>r.url()===url&&r.request().method()==="POST");await button.click();const response=await r;assert.equal(response.status(),200,await response.text());const next=(await response.json()).state;await p.getByText(new RegExp("Revision "+next.version+" · Draft saved")).waitFor();return next;}
 current=await clickCommand(schedule);assert.equal(current.scheduled.at,new Date(local+":00+05:30").toISOString());assert.equal(current.scheduled.document.core.heroTitle,first);
 await p.getByText("Scheduled headline: "+first,{exact:true}).waitFor();assert.ok(await schedule.isDisabled());assert.equal((await post(current.version,"schedule",{at:new Date(Date.now()+7200000).toISOString()})).status(),409);
 await v.goto(base);assert.equal(await v.getByRole("heading",{name:first,exact:true}).count(),0);
 const cancelled=await clickCommand(cancel);assert.equal(cancelled.scheduled,null);await cancel.waitFor({state:"hidden"});
 assert.equal((await post(cancelled.version,"cancel")).status(),409);
 const release=new Date(Date.now()+2000).toISOString();const attempts=await Promise.all([post(cancelled.version,"schedule",{at:release}),post(cancelled.version,"schedule",{at:release})]);assert.deepEqual(attempts.map(r=>r.status()).sort(),[200,409]);
 current=await read();const scheduledVersion=current.version;current=await apply(current.version,"save",{document:edit(later)});assert.equal(current.scheduled.document.core.heroTitle,first);
 const cron=()=>api.get(base+"/api/cron/maintenance",{headers:{authorization:"Bearer "+cronKey}});
 await new Promise(r=>setTimeout(r,Math.max(0,+new Date(release)-Date.now())+300));const runs=await Promise.all([cron(),cron()]);for(const r of runs)assert.equal(r.status(),200,await r.text());current=await read();assert.equal(current.scheduled,null);assert.equal(current.published.core.heroTitle,first);assert.equal(current.draft.core.heroTitle,later);assert.equal(current.version,scheduledVersion+2);const revision=current.history[0].id;
 assert.equal(current.history.filter(x=>x.document.core.heroTitle===first).length,1);await v.reload();await v.getByRole("heading",{name:first,exact:true}).waitFor();assert.equal(await v.getByRole("heading",{name:later,exact:true}).count(),0);
 const due=new Date(Date.now()+2000).toISOString();current=await apply(current.version,"schedule",{at:due});
 const changed=await api.patch(legacy,{data:{...current.published.core,heroTitle:conflict}});assert.equal(changed.status(),200);current=await read();assert.ok(current.scheduled);
 await new Promise(r=>setTimeout(r,Math.max(0,+new Date(due)-Date.now())+300));const rr=await cron();assert.equal(rr.status(),200,await rr.text());current=await read();assert.equal(current.scheduled,null);assert.match(current.lastIssue,/conflicts/);assert.equal(current.published.core.heroTitle,conflict);assert.equal(current.draft.core.heroTitle,later);
 await v.reload();await v.getByRole("heading",{name:conflict,exact:true}).waitFor();assert.equal(await v.getByRole("heading",{name:later,exact:true}).count(),0);
 await p.getByRole("button",{name:"Reload",exact:true}).click();await p.getByText(new RegExp("Revision "+current.version+" · Draft saved")).waitFor();await p.getByRole("alert").filter({hasText:/Scheduled release conflicts/}).waitFor();
 await p.getByRole("button",{name:"Publishing history",exact:true}).click();const row=p.locator('[data-revision="'+revision+'"]');await row.waitFor();current=await clickCommand(row.getByRole("button",{name:"Restore to draft",exact:true}));assert.equal(current.draft.core.heroTitle,first);assert.equal(current.published.core.heroTitle,conflict);
 current=await clickCommand(p.getByRole("button",{name:"Publish website",exact:true}));assert.equal(current.published.core.heroTitle,first);await v.reload();await v.getByRole("heading",{name:first,exact:true}).waitFor();
 const audits=await db.auditLog.findMany({where:{action:{in:["website.schedule_conflict","website.scheduled_publish"]}}});assert.ok(audits.some(a=>a.action==="website.schedule_conflict"));assert.ok(audits.some(a=>a.action==="website.scheduled_publish"));await fit(p);await shot(p,"adm08-publishing-history");await fit(v);await shot(v,"adm08-restored-storefront");
 }finally{try{if(original){const api=p.request,url=base+"/api/admin/website-cms",s=(await api.get(url).then(r=>r.json())).state;const saved=await api.post(url,{data:{version:s.version,action:"save",document:original}});assert.equal(saved.status(),200);const next=(await saved.json()).state;assert.equal((await api.post(url,{data:{version:next.version,action:"publish"}})).status(),200);}}finally{await visitor.ctx.close();await fresh.ctx.close();}}
 },p);
 await step("ADM09 employee creation interruption duplicate protection and revision-safe access changes",async()=>{
 const fresh=await context(),p=fresh.page;try{
 await loginStaff(p,await actor("SUPER_ADMIN","-adm09-directory"));const api=p.request,url=base+"/api/admin/users",name="QA ADM09 Employee",email="qa-adm09-directory@example.invalid";
 await go(p,"Employees & access");await p.getByRole("button",{name:"Create employee",exact:true}).click();const d=p.getByRole("dialog",{name:"Create employee"});await d.getByLabel("Name",{exact:true}).fill(name);await d.getByLabel("Email (login)",{exact:true}).fill(email);await d.getByLabel("Password (min 12)",{exact:true}).fill(password);
 const submit=d.getByRole("button",{name:"Create account",exact:true}),match=u=>u.pathname==="/api/admin/users",abort=r=>r.request().method()==="POST"?r.abort():r.continue();
 await p.route(match,abort);try{const failed=p.waitForEvent("requestfailed",{predicate:r=>match(new URL(r.url()))&&r.method()==="POST"});await submit.click();await failed;await d.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor();assert.equal(await db.user.count({where:{email}}),0);assert.equal(await d.getByLabel("Email (login)",{exact:true}).inputValue(),email);}finally{await p.unroute(match,abort);}
 const saved=p.waitForResponse(r=>r.url()===url&&r.request().method()==="POST");await submit.click();assert.equal((await saved).status(),201);await d.waitFor({state:"hidden"});const row=p.getByRole("row").filter({hasText:email});await row.waitFor();
 const employee=await db.user.findUniqueOrThrow({where:{email}});assert.equal(employee.role,"OPERATIONS");assert.equal(employee.totpEnabled,false);assert.equal(await db.auditLog.count({where:{entityId:employee.id,action:"staff.create"}}),1);
 const competing=await Promise.all([api.post(url,{data:{name,email:email.toUpperCase(),password,role:"OPERATIONS"}}),api.post(url,{data:{name,email,password,role:"OPERATIONS"}})]);assert.deepEqual(competing.map(r=>r.status()),[409,409]);assert.equal(await db.user.count({where:{email}}),1);
 const directory=await api.get(url).then(r=>r.json()),listed=directory.staff.find(s=>s.id===employee.id);assert.equal(listed.staffRevision,employee.staffRevision);assert.ok(!("passwordHash" in listed)&&!("totpSecret" in listed));
 const revision=listed.staffRevision,body={id:employee.id,revision,reason:"QA concurrent access update"};const changes=await Promise.all([api.patch(url,{data:{...body,name:"QA ADM09 Updated Employee"}}),api.patch(url,{data:{...body,isActive:false}})]);assert.deepEqual(changes.map(r=>r.status()).sort(),[200,409]);let current=await db.user.findUniqueOrThrow({where:{id:employee.id}});assert.equal(current.staffRevision,revision+1);
 assert.equal((await api.patch(url,{data:{id:employee.id,revision,role:"FINANCE",reason:"QA stale role assignment"}})).status(),409);assert.equal((await db.user.findUniqueOrThrow({where:{id:employee.id}})).role,"OPERATIONS");
 assert.equal((await api.patch(url,{data:{id:employee.id,revision:current.staffRevision,isActive:true,reason:"QA active employee restore"}})).status(),200);
 const secondEmail="qa-adm09-concurrent@example.invalid";const duplicate=await Promise.all([api.post(url,{data:{name:"QA concurrent staff",email:secondEmail,password,role:"SUPPORT"}}),api.post(url,{data:{name:"QA concurrent staff",email:secondEmail.toUpperCase(),password,role:"SUPPORT"}})]);assert.deepEqual(duplicate.map(r=>r.status()).sort(),[201,409]);const second=await db.user.findUniqueOrThrow({where:{email:secondEmail}});assert.equal(await db.auditLog.count({where:{entityId:second.id,action:"staff.create"}}),1);
 await p.reload();await go(p,"Employees & access");await p.getByRole("row").filter({hasText:email}).waitFor();await fit(p);await shot(p,"adm09-employee-directory");
 }finally{await fresh.ctx.close();}
 },p);
 await step("ADM09 employee governance UI interruption effective restrictions and session lifecycle",async()=>{
 const fresh=await context(),p=fresh.page,staffContext=await context();try{
 const employee=await actor("OPERATIONS","-adm09-governance-ui");await loginStaff(p,await actor("SUPER_ADMIN","-adm09-governance-owner"));await loginStaff(staffContext.page,employee);
 const api=p.request,url=base+"/api/admin/staff-governance";assert.equal((await staffContext.page.request.get(base+"/api/admin/products")).status(),200);
 const initial=await db.user.findUniqueOrThrow({where:{id:employee.id}});
 await go(p,"Employee governance & accountability");await p.getByRole("textbox",{name:"Search staff",exact:true}).fill(employee.email);await p.getByRole("button",{name:"Edit governance",exact:true}).click();
 await p.getByLabel("Department",{exact:true}).selectOption("Warehouse");await p.getByLabel("Job title",{exact:true}).fill("QA Warehouse Coordinator");await p.getByLabel("Restriction products",{exact:true}).selectOption("view");await p.getByLabel("Restriction inventory",{exact:true}).selectOption("none");assert.ok(await p.getByLabel("Restriction dashboard",{exact:true}).isDisabled());assert.ok(await p.getByLabel("Restriction users",{exact:true}).isDisabled());await p.getByLabel("Reason for change",{exact:true}).fill("QA verified warehouse access");
 const submit=p.getByRole("button",{name:"Save employee governance",exact:true}),match=u=>u.pathname==="/api/admin/staff-governance",abort=r=>r.request().method()==="PATCH"?r.abort():r.continue();
 await p.route(match,abort);try{p.once("dialog",d=>d.accept());const fail=p.waitForEvent("requestfailed",{predicate:r=>match(new URL(r.url()))&&r.method()==="PATCH"});await submit.click();await fail;await p.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor();assert.equal((await db.user.findUniqueOrThrow({where:{id:employee.id}})).staffRevision,initial.staffRevision);assert.equal(await p.getByLabel("Restriction inventory",{exact:true}).inputValue(),"none");}finally{await p.unroute(match,abort);}
 p.once("dialog",d=>d.accept());const saved=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await submit.click();const response=await saved;assert.equal(response.status(),200);assert.equal((await response.json()).sessionRevoked,true);await submit.waitFor({state:"hidden"});
 const updated=await db.user.findUniqueOrThrow({where:{id:employee.id}});assert.equal(updated.department,"Warehouse");assert.equal(updated.jobTitle,"QA Warehouse Coordinator");assert.equal(updated.sessionEpoch,initial.sessionEpoch+1);assert.deepEqual(JSON.parse(updated.staffAccess),{inventory:"none",products:"view"});
 assert.equal((await staffContext.page.request.get(base+"/api/auth/me")).status(),401);
 // Session revocation deliberately does not reset the last consumed TOTP step.
 // Wait for a genuinely new authenticator interval; never modify the replay-protection fixture.
 const lastConsumed=Number(updated.totpLastStep);assert.ok(Number.isInteger(lastConsumed)&&lastConsumed>=0);
 await delay(Math.max(0,(lastConsumed+1)*30000-Date.now()+250));
 assert.ok(Math.floor(Date.now()/30000)>lastConsumed);
 const limited=await context();try{const loginResponses=[];limited.page.on("response",r=>{if(r.url()===base+"/api/auth/login"&&r.request().method()==="POST")loginResponses.push(r.status());});
 try{await loginStaff(limited.page,updated);}catch(e){console.error("ADM09 restricted re-login HTTP statuses",JSON.stringify(loginResponses));throw e;}
 assert.deepEqual(loginResponses,[200,200]);const meResponse=await limited.page.request.get(base+"/api/auth/me");assert.equal(meResponse.status(),200);const me=await meResponse.json();assert.ok(me.modules.includes("products")&&!me.manageableModules.includes("products")&&!me.modules.includes("inventory"));assert.equal((await limited.page.request.get(base+"/api/admin/products")).status(),200);assert.equal((await limited.page.request.patch(base+"/api/admin/products/"+product.id,{data:{name:"QA forbidden"}})).status(),403);assert.equal((await limited.page.request.get(base+"/api/admin/inventory-intelligence")).status(),403);assert.equal((await limited.page.request.get(url)).status(),403);}finally{await limited.ctx.close();}
 const report=await api.get(url+"?days=7").then(r=>r.json()),row=report.staff.find(x=>x.id===employee.id);assert.equal(row.permissions.find(x=>x.module==="products").effective,"view");assert.equal(row.permissions.find(x=>x.module==="inventory").effective,"none");assert.equal(row.department,"Warehouse");
 const invalid=await api.patch(url,{data:{id:employee.id,revision:updated.staffRevision,department:"Warehouse",jobTitle:updated.jobTitle,restrictions:{payments:"view"},reason:"QA redundant view restriction"}});assert.equal(invalid.status(),400);
 await p.getByLabel("Activity period",{exact:true}).selectOption("7");const exportLink=p.getByRole("link",{name:"Export accountability Excel",exact:true});await exportLink.waitFor();assert.match(await exportLink.getAttribute("href"),/days=7/);await p.getByRole("button",{name:"Edit governance",exact:true}).click();assert.equal(await p.getByLabel("Restriction products",{exact:true}).inputValue(),"view");assert.equal(await p.getByLabel("Restriction inventory",{exact:true}).inputValue(),"none");await fit(p);await shot(p,"adm09-individual-governance");
 const audit=await db.auditLog.findMany({where:{entityId:employee.id,action:"staff.governance_update"}});assert.equal(audit.length,1);assert.ok(!JSON.stringify(audit).includes(updated.passwordHash));assert.ok(!JSON.stringify(audit).includes(updated.totpSecret));
 }finally{await staffContext.ctx.close();await fresh.ctx.close();}
 },p);
 await step("ADM09 employee security lifecycle recovery MFA enrollment boundary and audited commands",async()=>{
 const fresh=await context(),p=fresh.page,employeeContext=await context();try{
 const admin=await actor("SUPER_ADMIN","-adm09-security-owner"),employee=await actor("OPERATIONS","-adm09-security-user");await loginStaff(p,admin);await loginStaff(employeeContext.page,employee);
 const api=p.request,url=base+"/api/admin/users",login=base+"/api/auth/login",replacement="QA-ADM09-Recovery-2026!",reason="QA verified employee identity";
 const get=()=>db.user.findUniqueOrThrow({where:{id:employee.id}});let before=await get();
 const cmd=async(extra)=>{const r=await api.patch(url,{data:{id:employee.id,revision:before.staffRevision,reason,...extra}});assert.equal(r.status(),200,await r.text());const next=await get();assert.equal(next.staffRevision,before.staffRevision+1);assert.equal(next.sessionEpoch,before.sessionEpoch+1);before=next;return next;};
 assert.equal((await api.patch(url,{data:{id:employee.id,revision:before.staffRevision,reason,resetMfa:true,revokeSessions:true}})).status(),400);
 assert.equal((await api.patch(url,{data:{id:employee.id,revision:before.staffRevision,reason,resetPassword:replacement,isActive:false}})).status(),400);
 assert.equal((await api.patch(url,{data:{id:admin.id,reason,resetMfa:true}})).status(),400);
 assert.equal((await employeeContext.page.request.patch(url,{data:{id:admin.id,reason,revokeSessions:true}})).status(),403);
 await go(p,"Employees & access");const row=p.getByRole("row").filter({hasText:employee.email});await row.waitFor();
 const answer=d=>d.accept(d.type()==="prompt"?reason:undefined);
 async function uiAction(button){const old=before;p.on("dialog",answer);try{const pending=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await button.click();const r=await pending;assert.equal(r.status(),200,await r.text());}finally{p.off("dialog",answer);}before=await get();assert.equal(before.staffRevision,old.staffRevision+1);assert.equal(before.sessionEpoch,old.sessionEpoch+1);}
 await uiAction(row.getByRole("button",{name:"Disable",exact:true}));assert.equal(before.isActive,false);assert.equal((await employeeContext.page.request.get(base+"/api/auth/me")).status(),401);
 const anonymous=await context();try{const auth=anonymous.page.request;assert.equal((await auth.post(login,{data:{email:employee.email,password}})).status(),403);
 await row.getByRole("button",{name:"Enable",exact:true}).waitFor();await uiAction(row.getByRole("button",{name:"Enable",exact:true}));assert.equal(before.isActive,true);assert.equal((await employeeContext.page.request.get(base+"/api/auth/me")).status(),401);
 await row.getByRole("button",{name:"Disable",exact:true}).waitFor();await row.getByRole("button",{name:"Reset password",exact:true}).click();const d=p.getByRole("dialog",{name:"Reset employee password"});await d.getByLabel("New password (12+ characters)",{exact:true}).fill(replacement);await d.getByLabel("Confirm password",{exact:true}).fill(replacement);await d.getByLabel("Verified recovery reason",{exact:true}).fill(reason);
 const reset=d.getByRole("button",{name:"Reset password & revoke sessions",exact:true}),match=u=>u.pathname==="/api/admin/users",abort=r=>r.request().method()==="PATCH"?r.abort():r.continue();
 await p.route(match,abort);try{const failed=p.waitForEvent("requestfailed",{predicate:r=>match(new URL(r.url()))&&r.method()==="PATCH"});await reset.click();await failed;await d.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor();assert.equal((await get()).staffRevision,before.staffRevision);}finally{await p.unroute(match,abort);}
 const old=before,save=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");await reset.click();assert.equal((await save).status(),200);await d.waitFor({state:"hidden"});before=await get();assert.equal(before.sessionEpoch,old.sessionEpoch+1);assert.equal(before.staffRevision,old.staffRevision+1);assert.notEqual(before.passwordHash,old.passwordHash);assert.equal(before.totpSecret,old.totpSecret);assert.equal(before.totpLastStep,old.totpLastStep);
 assert.equal((await auth.post(login,{data:{email:employee.email,password}})).status(),401);const challenge=await auth.post(login,{data:{email:employee.email,password:replacement}});assert.equal(challenge.status(),200);assert.equal((await challenge.json()).requires2fa,true);
 // Use the real login endpoint and a fresh MFA interval, without resetting replay state.
 await delay(Math.max(0,(Number(before.totpLastStep)+1)*30000-Date.now()+250));
 const authenticated=await auth.post(login,{data:{email:employee.email,password:replacement,totpCode:otp()}});assert.equal(authenticated.status(),200);assert.equal((await auth.get(base+"/api/admin/products")).status(),200);before=await get();
 await cmd({revokeSessions:true});assert.equal((await auth.get(base+"/api/auth/me")).status(),401);
 // Verify actual lockout through consecutive failed logins, then audited unlock.
 for(let i=0;i<5;i++)assert.equal((await auth.post(login,{data:{email:employee.email,password:"QA intentionally incorrect"}})).status(),401);
 before=await get();assert.ok(before.lockedUntil&&+before.lockedUntil>Date.now());assert.equal((await auth.post(login,{data:{email:employee.email,password:replacement}})).status(),423);
 await cmd({unlock:true});assert.equal(before.lockedUntil,null);assert.equal(before.loginAttempts,0);
 await cmd({resetMfa:true});assert.equal(before.totpEnabled,false);assert.equal(before.totpSecret,null);assert.equal(before.totpLastStep,-1);
 const enrollment=await auth.post(login,{data:{email:employee.email,password:replacement}});assert.equal(enrollment.status(),200);const me=await auth.get(base+"/api/auth/me");assert.equal(me.status(),200);const m=await me.json();assert.equal(m.requiresMfaEnrollment,true);assert.deepEqual(m.modules,[]);assert.deepEqual(m.manageableModules,[]);assert.equal((await auth.get(base+"/api/admin/products")).status(),401);
 const events=await db.auditLog.findMany({where:{entityId:employee.id,actorId:admin.id}});assert.deepEqual(events.map(e=>e.action).sort(),["staff.update","staff.update","staff.password_reset","staff.sessions_revoked","staff.unlock","staff.mfa_reset"].sort());const evidence=JSON.stringify(events);assert.ok(!evidence.includes(replacement)&&!evidence.includes(old.passwordHash)&&!evidence.includes(old.totpSecret));
 await p.reload();await go(p,"Employees & access");await row.getByText("MFA enrollment required",{exact:true}).waitFor();await fit(p);await shot(p,"adm09-security-lifecycle");
 }finally{await anonymous.ctx.close();}
 }finally{await employeeContext.ctx.close();await fresh.ctx.close();}
 },p);
 await step("ADM09 accountability report independent activity reconciliation filtered workbook and recovery",async()=>{
 const fresh=await context(),p=fresh.page,restricted=await context();try{
 const admin=await actor("SUPER_ADMIN","-adm09-report-owner"),staff=await actor("OPERATIONS","-adm09-report-employee");await db.user.update({where:{id:staff.id},data:{name:"QA Accountability Employee",department:"Warehouse",jobTitle:"QA evidence coordinator"}});await loginStaff(p,admin);await loginStaff(restricted.page,await actor("FINANCE","-adm09-report-denied"));
 const api=p.request,url=base+"/api/admin/staff-governance",now=Date.now(),day=86400000;
 await db.auditLog.createMany({data:[{actorId:staff.id,actorName:"QA Accountability Employee",actorRole:"OPERATIONS",action:"qa.activity",entity:"qa",entityId:"adm09-activity",createdAt:new Date(now-day)},{actorId:staff.id,actorName:"QA Accountability Employee",actorRole:"OPERATIONS",action:"qa.activity",entity:"qa",entityId:"adm09-activity",createdAt:new Date(now-10*day)}]});
 await db.customerFollowUp.createMany({data:[{customerId:buyer.id,assigneeId:staff.id,kind:"service",status:"open",dueAt:new Date(now-day),note:"QA overdue",createdBy:admin.id},{customerId:buyer.id,assigneeId:staff.id,kind:"service",status:"open",dueAt:new Date(now+day),note:"QA future",createdBy:admin.id},{customerId:buyer.id,assigneeId:staff.id,kind:"service",status:"completed",dueAt:new Date(now-day),completedAt:new Date(now-2*day),note:"QA on time",createdBy:admin.id},{customerId:buyer.id,assigneeId:staff.id,kind:"service",status:"completed",dueAt:new Date(now-3*day),completedAt:new Date(now-2*day),note:"QA late",createdBy:admin.id},{customerId:buyer.id,assigneeId:staff.id,kind:"service",status:"completed",dueAt:new Date(now-10*day),completedAt:new Date(now-9*day),note:"QA older",createdBy:admin.id}]});
 await db.supportTicket.createMany({data:[{ticketNo:"QA-ADM09-OPEN",name:"QA",email:"qa@example.invalid",category:"other",subject:"QA open",assignedTo:staff.id,status:"open"},{ticketNo:"QA-ADM09-CLOSED",name:"QA",email:"qa@example.invalid",category:"other",subject:"QA closed",assignedTo:staff.id,status:"closed"}]});
 const response=await api.get(url+"?days=7");assert.equal(response.status(),200);const report=await response.json(),row=report.staff.find(s=>s.id===staff.id),end=new Date(report.asOf),start=new Date(+end-7*day);
 const [actions,open,overdue,complete,tickets,people]=await Promise.all([db.auditLog.count({where:{actorId:staff.id,createdAt:{gte:start,lte:end}}}),db.customerFollowUp.count({where:{assigneeId:staff.id,status:"open"}}),db.customerFollowUp.count({where:{assigneeId:staff.id,status:"open",dueAt:{lt:end}}}),db.customerFollowUp.findMany({where:{assigneeId:staff.id,status:"completed",completedAt:{gte:start,lte:end}}}),db.supportTicket.findMany({where:{assignedTo:staff.id}}),db.user.findMany({where:{role:{in:["SUPER_ADMIN","OPERATIONS","FINANCE","SUPPORT"]}},select:{isActive:true,totpEnabled:true,department:true}})]);
 const onTime=complete.filter(t=>t.completedAt<=t.dueAt).length;assert.equal(row.activity.actions,actions);assert.equal(row.activity.open,open);assert.equal(row.activity.overdue,overdue);assert.equal(row.activity.completed,complete.length);assert.equal(row.activity.onTime,onTime);assert.equal(row.activity.onTimePercent,onTime/complete.length*100);assert.equal(row.activity.assignedOpenTickets,tickets.filter(t=>["open","in_progress"].includes(t.status)).length);assert.equal(row.activity.assignedResolvedTickets,tickets.filter(t=>["resolved","closed"].includes(t.status)).length);
 assert.equal(report.summary.total,people.length);assert.equal(report.summary.active,people.filter(s=>s.isActive).length);assert.equal(report.summary.mfaOutstanding,people.filter(s=>s.isActive&&!s.totpEnabled).length);assert.equal(report.composition.reduce((n,d)=>n+d.active+d.inactive,0),people.length);for(const d of report.composition){assert.equal(d.active,people.filter(s=>(s.department||"Unassigned")===d.department&&s.isActive).length);assert.equal(d.inactive,people.filter(s=>(s.department||"Unassigned")===d.department&&!s.isActive).length);}
 const long=await api.get(url+"?days=30").then(r=>r.json());assert.equal(long.staff.find(s=>s.id===staff.id).activity.actions,actions+1);assert.equal(long.staff.find(s=>s.id===staff.id).activity.completed,complete.length+1);
 assert.equal((await restricted.page.request.get(url+"?format=xlsx")).status(),403);assert.equal((await api.get(url+"?days=8")).status(),400);assert.equal((await api.get(url+"?format=xlsx&department=invalid")).status(),400);
 const x=await api.get(url+"?days=7&format=xlsx&department=Warehouse&q="+encodeURIComponent("QA Accountability Employee"));assert.equal(x.status(),200);const cacheDirectives=x.headers()["cache-control"].toLowerCase().split(",").map(v=>v.trim());assert.ok(cacheDirectives.includes("no-store"),"Employee workbook must not be cached");assert.ok(cacheDirectives.includes("private"),"Employee workbook must not be publicly cached");assert.ok(!cacheDirectives.includes("public"),"Confidential employee workbook cannot be public");const buf=await x.body(),files={};let offset=0;while(offset+30<=buf.length&&buf.readUInt32LE(offset)===0x04034b50){assert.equal(buf.readUInt16LE(offset+8),0);const size=buf.readUInt32LE(offset+18),nameLen=buf.readUInt16LE(offset+26),extra=buf.readUInt16LE(offset+28),name=buf.subarray(offset+30,offset+30+nameLen).toString(),pos=offset+30+nameLen+extra;files[name]=buf.subarray(pos,pos+size).toString();offset=pos+size;}
 const data=files["xl/worksheets/sheet1.xml"],scope=files["xl/worksheets/sheet2.xml"];assert.ok(data.includes("QA Accountability Employee"));assert.equal((data.match(/<row r="/g)||[]).length,2);for(const [col,val] of Object.entries({G:actions,H:open,I:overdue,J:complete.length,K:onTime/complete.length*100,L:1,M:1}))assert.match(data,new RegExp('<c r="'+col+'2"[^>]*><v>'+val+'</v></c>'));assert.ok(scope.includes("Warehouse")&&scope.includes("Exported employees"));assert.ok(!data.includes(staff.passwordHash)&&!data.includes(staff.totpSecret));
 await go(p,"Employee governance & accountability");await p.getByLabel("Activity period",{exact:true}).selectOption("7");const full=p.getByRole("link",{name:"Export accountability Excel",exact:true});await full.waitFor();await p.getByRole("textbox",{name:"Search staff",exact:true}).fill("QA Accountability Employee");await p.getByLabel("Department filter",{exact:true}).selectOption("Warehouse");
 const table=p.getByRole("table",{name:"Employee accountability register",exact:true}),visible=table.getByRole("row").filter({hasText:staff.email});await visible.waitFor();assert.equal(await table.locator("tbody tr").count(),1);const cells=await visible.locator("td").allTextContents();assert.equal(cells[4],String(actions));assert.equal(cells[6],String(open));assert.equal(cells[7],String(overdue));assert.equal(cells[8],String(complete.length));assert.equal(cells[9],(onTime/complete.length*100).toFixed(1)+"%");
 const filtered=p.getByRole("link",{name:"Export filtered employees",exact:true});assert.match(await filtered.getAttribute("href"),/department=Warehouse/);const dl=p.waitForEvent("download");await filtered.click();assert.equal((await dl).suggestedFilename(),"employee-accountability.xlsx");await p.getByRole("table",{name:"Department totals",exact:true}).waitFor();
 const match=u=>u.pathname==="/api/admin/staff-governance"&&u.searchParams.get("days")==="90"&&!u.searchParams.has("format");const abort=r=>r.abort();await p.route(match,abort);try{const failure=p.waitForEvent("requestfailed",{predicate:r=>match(new URL(r.url()))});await p.getByLabel("Activity period",{exact:true}).selectOption("90");await failure;await p.getByRole("alert").filter({hasText:/Failed to fetch/}).waitFor();assert.equal(await full.count(),0);assert.equal(await table.count(),0);}finally{await p.unroute(match,abort);}
 await p.getByRole("button",{name:"Refresh",exact:true}).click();await full.waitFor();assert.match(await full.getAttribute("href"),/days=90/);await visible.waitFor();for(const width of [1024,768,390]){await p.setViewportSize({width,height:844});await fit(p);}await p.setViewportSize({width:1440,height:1000});await shot(p,"adm09-accountability-reconciled");
 }finally{await restricted.ctx.close();await fresh.ctx.close();}
 },p);

 await step("ADM10 actual settings UI interruption validation and checkout propagation",async()=>{
 const api=p.request,root=base+"/api/admin/settings",prior=(await api.get(root).then(r=>r.json())).settings;
 try{
 await go(p,"Store settings");
 const fee=p.getByLabel("Shipping fee below threshold (₹)",{exact:true}),save=p.getByRole("button",{name:"Save settings",exact:true});
 await fee.waitFor();await fee.fill("1001");await save.click();await p.getByRole("alert").filter({hasText:"Check the settings values"}).waitFor();
 assert.equal((await api.get(root).then(r=>r.json())).settings.shippingFee,prior.shippingFee);
 await fee.fill("83");
 const match=u=>u.pathname==="/api/admin/settings";const abort=r=>r.request().method()==="PATCH"?r.abort():r.continue();
 await p.route(match,abort);
 try{const failed=p.waitForEvent("requestfailed",{predicate:r=>r.method()==="PATCH"&&match(new URL(r.url()))});await save.click();await failed;await p.getByRole("alert").filter({hasText:/Network error|Failed to fetch/}).waitFor();assert.equal(await fee.inputValue(),"83");assert.equal((await api.get(root).then(r=>r.json())).settings.shippingFee,prior.shippingFee);}finally{await p.unroute(match,abort);}
 const cod=p.getByRole("switch",{name:"Enable cash on delivery",exact:true});if(await cod.getAttribute("aria-checked")==="true")await cod.click();
 const response=p.waitForResponse(r=>r.url()===root&&r.request().method()==="PATCH");await save.click();assert.equal((await response).status(),200);
 await p.getByText("Settings saved — invoices and checkout use them immediately",{exact:true}).waitFor();
 const stored=JSON.parse((await db.setting.findUniqueOrThrow({where:{key:"store"}})).value);assert.equal(stored.shippingFee,83);assert.equal(stored.codEnabled,false);
 const config=await api.get(base+"/api/store/checkout-config").then(r=>r.json());assert.equal(config.shippingFee,83);assert.equal(config.codEnabled,false);
 await p.reload();await go(p,"Store settings");await fee.waitFor();assert.equal(await fee.inputValue(),"83");assert.equal(await cod.getAttribute("aria-checked"),"false");
 await shot(p,"adm10-settings-persisted");
 }finally{assert.equal((await api.patch(root,{data:{shippingFee:prior.shippingFee,codEnabled:prior.codEnabled}})).status(),200);}
 },p);
 await step("ADM10 concurrent settings patches preserve policy fields and atomic audit chain",async()=>{
 const api=p.request,url=base+"/api/admin/settings",prior=(await api.get(url).then(r=>r.json())).settings;
 const where={action:"settings.update",entityId:"store"};
 const existing=new Set((await db.auditLog.findMany({where,select:{id:true}})).map(x=>x.id));
 const a=prior.shippingFee===71?72:71,b=prior.freeShippingThreshold===1234?1235:1234;
 try{
 const responses=await Promise.all([api.patch(url,{data:{shippingFee:a,policies:{returns:"QA concurrent returns"}}}),api.patch(url,{data:{freeShippingThreshold:b,policies:{shipping:"QA concurrent shipping"}}})]);
 assert.deepEqual(responses.map(x=>x.status()),[200,200]);
 const stored=JSON.parse((await db.setting.findUniqueOrThrow({where:{key:"store"}})).value);
 assert.equal(stored.shippingFee,a);assert.equal(stored.freeShippingThreshold,b);
 assert.deepEqual(stored.policies,{...prior.policies,returns:"QA concurrent returns",shipping:"QA concurrent shipping"});
 const logs=(await db.auditLog.findMany({where})).filter(x=>!existing.has(x.id));
 assert.equal(logs.length,2);
 const first=logs.find(x=>{const v=JSON.parse(x.before);return v.shippingFee===prior.shippingFee&&v.freeShippingThreshold===prior.freeShippingThreshold;});
 assert.ok(first);const second=logs.find(x=>x.id!==first.id);
 assert.deepEqual(JSON.parse(first.after),JSON.parse(second.before));
 assert.equal(JSON.parse(second.after).shippingFee,a);assert.equal(JSON.parse(second.after).freeShippingThreshold,b);
 const invalid=await api.patch(url,{data:{shippingFee:-1}});assert.equal(invalid.status(),400);
 assert.equal((await db.auditLog.findMany({where})).filter(x=>!existing.has(x.id)).length,2);
 }finally{assert.equal((await api.patch(url,{data:{shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold,policies:prior.policies}})).status(),200);}
 },p);
 await step("ADM10 stale settings conflict preserves unrelated edits and audit integrity",async()=>{
 const api=p.request,url=base+"/api/admin/settings",prior=(await api.get(url).then(r=>r.json())).settings;
 const where={action:"settings.update",entityId:"store"};
 const existing=new Set((await db.auditLog.findMany({where,select:{id:true}})).map(x=>x.id));
 const a=prior.shippingFee===81?82:81,b=prior.freeShippingThreshold===1250?1251:1250;
 try{
 assert.equal((await api.patch(url,{data:{shippingFee:a,expected:prior}})).status(),200);
 assert.equal((await api.patch(url,{data:{shippingFee:a+1,expected:prior}})).status(),409);
 assert.equal((await api.patch(url,{data:{freeShippingThreshold:b,expected:prior}})).status(),200);
 assert.equal((await api.patch(url,{data:{policies:{returns:"QA conflict first"},expected:prior}})).status(),200);
 assert.equal((await api.patch(url,{data:{policies:{returns:"QA conflict second"},expected:prior}})).status(),409);
 const stored=JSON.parse((await db.setting.findUniqueOrThrow({where:{key:"store"}})).value);
 assert.equal(stored.shippingFee,a);assert.equal(stored.freeShippingThreshold,b);
 assert.deepEqual(stored.policies,{...prior.policies,returns:"QA conflict first"});
 assert.equal((await db.auditLog.findMany({where})).filter(x=>!existing.has(x.id)).length,3);
 await go(p,"Store settings");const fee=p.getByLabel("Shipping fee below threshold (₹)",{exact:true});await fee.waitFor();
 assert.equal(await fee.inputValue(),String(a));
 assert.equal((await api.patch(url,{data:{shippingFee:a+2}})).status(),200);
 await fee.fill(String(a+3));const response=p.waitForResponse(r=>r.url()===url&&r.request().method()==="PATCH");
 await p.getByRole("button",{name:"Save settings",exact:true}).click();assert.equal((await response).status(),409);
 await p.getByRole("alert").filter({hasText:"Settings changed since loading"}).waitFor();
 assert.equal(await fee.inputValue(),String(a+3));assert.equal((await api.get(url).then(r=>r.json())).settings.shippingFee,a+2);
 assert.equal((await db.auditLog.findMany({where})).filter(x=>!existing.has(x.id)).length,4);
 await p.reload();await go(p,"Store settings");await fee.waitFor();assert.equal(await fee.inputValue(),String(a+2));
 }finally{assert.equal((await api.patch(url,{data:{shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold,policies:prior.policies}})).status(),200);}
 },p);
 await step("ADM10 delivery threshold boundaries, payment restrictions and historical order reconciliation",async()=>{
 const api=p.request,root=base+"/api/admin/settings",prior=(await api.get(root).then(r=>r.json())).settings;
 const prod=await db.product.create({data:{name:"QA ADM10 threshold oil",slug:"qa-adm10-threshold-oil",category:"oils",image:"/logo.png",packs:JSON.stringify([{id:"below",label:"Below",price:199.99},{id:"equal",label:"Equal",price:200},{id:"above",label:"Above",price:200.01}])}});
 const lots=[];
 try{
 for(const packId of ["below","equal","above"])lots.push(await db.productBatch.create({data:{productId:prod.id,packId,packLabel:packId,sku:"QA-ADM10-"+packId,batchCode:"QA-ADM10-"+packId,qty:5,bestBefore:new Date(Date.now()+180*86400000),mfgDate:new Date(Date.now()-86400000)}}));
 const address="QA ADM10 threshold acceptance address";
 const post=(packId,price,shipping,method="cod")=>cp.request.post(base+"/api/orders",{headers:{"idempotency-key":randomUUID()},data:{customerName:"QA threshold buyer",phone:"9999999999",address,city:"Hyderabad",pincode:"500001",paymentMethod:method,items:[{productId:prod.id,packId,qty:1,expectedUnitPrice:price}],expectedShipping:shipping}});
 const stock=()=>db.productBatch.findMany({where:{productId:prod.id},select:{id:true,qty:true},orderBy:{id:"asc"}});
 const snapshot=id=>db.order.findUniqueOrThrow({where:{id},include:{items:true,payments:true}});
 assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:"ALL_INDIA",codEnabled:true,shippingFee:79,freeShippingThreshold:200}})).status(),200);
 const ids=[];
 for(const [pack,price,shipping] of [["below",199.99,79],["equal",200,0],["above",200.01,0]]){
 const res=await post(pack,price,shipping);assert.equal(res.status(),201,await res.text());
 const created=await res.json(),order=await snapshot(created.orderId);ids.push(order.id);
 assert.equal(order.subtotal,price);assert.equal(order.shipping,shipping);assert.equal(order.total,Math.round((price+shipping)*100)/100);
 assert.equal(order.payments.length,1);assert.equal(order.payments[0].amount,order.total);assert.equal(order.items.length,1);assert.equal(order.items[0].qty,1);
 }
 const history=await Promise.all(ids.map(snapshot)),reserved=await stock();
 assert.ok(reserved.every(x=>x.qty===4));
 assert.equal((await api.patch(root,{data:{shippingFee:91,freeShippingThreshold:201,codEnabled:false}})).status(),200);
 const config=await api.get(base+"/api/store/checkout-config").then(r=>r.json());assert.equal(config.codEnabled,false);assert.equal(config.shippingFee,91);assert.equal(config.freeShippingThreshold,201);
 const denied=await post("equal",200,91);assert.equal(denied.status(),400);assert.match((await denied.json()).error,/Cash on delivery is unavailable/);
 assert.deepEqual(await stock(),reserved);assert.equal(await db.order.count({where:{address}}),3);
 assert.equal((await api.patch(root,{data:{codEnabled:true}})).status(),200);
 const stale=await post("equal",200,0);assert.equal(stale.status(),409);assert.match((await stale.json()).error,/Delivery charges changed/);
 assert.deepEqual(await stock(),reserved);assert.equal(await db.order.count({where:{address}}),3);
 const fresh=await post("equal",200,91);assert.equal(fresh.status(),201,await fresh.text());const next=await snapshot((await fresh.json()).orderId);assert.equal(next.shipping,91);assert.equal(next.total,291);assert.equal(next.payments[0].amount,291);
 assert.deepEqual(await Promise.all(ids.map(snapshot)),history);
 assert.equal(await db.order.count({where:{address}}),4);
 assert.deepEqual(await stock(),reserved.map(x=>({...x,qty:x.qty-(x.id===lots[1].id?1:0)})));
 }finally{await db.product.update({where:{id:prod.id},data:{isActive:false}});assert.equal((await api.patch(root,{data:{deliveryPinPrefixes:prior.deliveryPinPrefixes,codEnabled:prior.codEnabled,shippingFee:prior.shippingFee,freeShippingThreshold:prior.freeShippingThreshold}})).status(),200);}
 },p);
 await step("ADM11 expanded Admin workspace accessibility and responsive regression",async()=>{
 const fresh=await context(false);
 try{
 const page=fresh.page;await loginStaff(page,owner);
 for(const label of ["Orders","Product catalogue","Inventory & batches","Returns & replacements","Refunds","Finance Command Centre","Executive reporting","Website content & banners","Employees & access","Store settings"]){
 await page.setViewportSize({width:1440,height:1000});await go(page,label);await fit(page);
 await checkAxe(page,"ADM11 "+label+" desktop");
 await page.setViewportSize({width:390,height:844});await fit(page);
 await checkAxe(page,"ADM11 "+label+" mobile");
 }
 }finally{await fresh.ctx.close();}
 },p);
 await step("17-private page SEO",async()=>{for(const path of ["/admin","/account"]){const r=await p.request.get(base+path);assert.ok((await r.text()).includes("noindex"));assert.match(r.headers()["x-robots-tag"]??"",/noindex/i);assert.match(r.headers()["cache-control"]??"",/no-store/i);}const productPage=await p.request.get(base+"/products/"+product.slug);assert.equal(productPage.status(),200);assert.ok((await productPage.text()).includes("/products/"+product.slug));},p);
 await step("18-sign out revokes session",async()=>{await p.getByRole("button",{name:"Sign out"}).click();await p.getByRole("heading",{name:"Admin sign-in"}).waitFor();assert.equal((await p.request.get(base+"/api/auth/me")).status(),401);},p);
 await step("19a-accessibility serious and critical checks",async()=>{assert.equal(accessibility.length,22);assert.equal(new Set(accessibility.map(a=>a.name)).size,22);assert.ok(accessibility.every(a=>!a.error&&!a.violations.some(v=>["serious","critical"].includes(v.impact))),JSON.stringify(accessibility));},p);
 await step("F12 navigation and resource measurement evidence",async()=>{assert.equal(labPerformance.length,labRoutes.size);for(const sample of labPerformance){for(const [k,v] of Object.entries(sample))if(k!=="name")assert.ok(Number.isFinite(v)&&v>=0,"Invalid measurement "+k);assert.ok(sample.resourceCount>0&&sample.scriptCount>0);}},p);
 await step("F17 all registered administration and customer workspaces have browser navigation evidence",async()=>{assert.deepEqual([...workspaceEvidence.admin].sort(),acceptanceRegister.adminWorkspaces.filter(w=>w.launchScope!=="excluded").map(w=>w.name).sort());assert.deepEqual([...workspaceEvidence.customer].sort(),acceptanceRegister.customerWorkspaces.map(w=>w.name).sort());assert.equal(new Set(permissionEvidence.map(e=>e.role)).size,6);assert.ok(permissionEvidence.every(e=>e.actual===e.expected));},p);
 await step("19-no browser exceptions or API 5xx",async()=>assert.deepEqual(errors,[]),p);
 await admin.ctx.close();await customer.ctx.close();
}finally{
 await writeFile(dir+"/results.json",JSON.stringify({results,errors,accessibility,permissionEvidence,workspaceEvidence:{admin:[...workspaceEvidence.admin],customer:[...workspaceEvidence.customer]},labPerformance,performanceScope:"Isolated browser navigation and resource evidence; cache may be warm; not field Core Web Vitals or hosted capacity.",passed:results.filter(r=>r.status==="PASS").length,failed:results.filter(r=>r.status==="FAIL").length},null,2));
 console.log("BROWSER ACCEPTANCE",JSON.stringify({passed:results.filter(r=>r.status==="PASS").length,failed:results.filter(r=>r.status==="FAIL").length,accessibility}));
 await browser?.close();child.kill("SIGTERM");await db.$disconnect();
}
if(results.some(r=>r.status==="FAIL"))process.exitCode=1;
