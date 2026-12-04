import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,stat,mkdir} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE);
const root=resolve("out"),types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png",".svg":"image/svg+xml",".json":"application/json",".woff2":"font/woff2",".txt":"text/plain"};
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,"http://localhost").pathname;if(!path.startsWith("/Dhara/")){res.writeHead(404).end();return;}let file=resolve(root,decodeURIComponent(path.slice(7)));if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return;}if((await stat(file)).isDirectory())file=resolve(file,"index.html");res.writeHead(200,{"Content-Type":types[extname(file)]??"application/octet-stream"}).end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+server.address().port+"/Dhara";let browser;
try{
 await mkdir("qa/preview",{recursive:true});browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],apiCalls=[];page.on("pageerror",e=>errors.push(e.message));page.on("request",r=>{if(new URL(r.url()).pathname.includes("/api/"))apiCalls.push(r.url());});
 await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
 await page.goto(base+"/demo/admin/");await page.getByText("Confirmed order value",{exact:true}).waitFor();const nav=page.locator('aside[aria-label="Business navigation"]');assert.equal(await nav.locator("section button").count(),13);
 const open=async(name,marker,shot)=>{await nav.getByRole("button",{name,exact:true}).click();await page.getByText(marker,{exact:true}).first().waitFor();await page.evaluate(()=>window.scrollTo(0,0));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),"Desktop overflow "+name);await page.screenshot({path:"qa/preview/"+shot+".png",fullPage:true,animations:"disabled"});};
 await page.screenshot({path:"qa/preview/overview.png",fullPage:true,animations:"disabled"});
 await open("Sales & customer intelligence","Underlying orders","sales");await page.getByLabel("Channel",{exact:true}).selectOption("website");await page.getByText("Underlying orders",{exact:true}).waitFor();
 await open("Finance Command Centre","Exception workbench","finance");
 await open("Order & Logistics Command Centre","Operational exception workbench","logistics");
 await open("Inventory intelligence","Expiry risk matrix · remaining units","inventory");
 await open("Product catalogue","New product","catalogue");
 await open("Bundle management","Saved bundles","bundles");
 await open("Coupons & offers","HARVEST10","coupons");
 await open("Website content & banners","Content preview","website-content");
 await page.getByRole("button",{name:"Save website content",exact:true}).click();
 await open("Employees & access","Sample operations","employees");
 await page.getByRole("button",{name:"Reset sample data",exact:true}).click();await page.getByText("Confirmed order value",{exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});await page.getByRole("button",{name:"Open navigation"}).click();await nav.getByRole("button",{name:"Sales & customer intelligence",exact:true}).click();await page.getByText("Underlying orders",{exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2),"Mobile overflow");await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:"qa/preview/mobile-sales.png",fullPage:true,animations:"disabled"});
 assert.deepEqual(errors,[]);assert.deepEqual(apiCalls,[]);console.log("Static preview: enterprise navigation, analytics, commercial editors, reset, mobile and isolation passed");
}finally{await browser?.close();await new Promise(r=>server.close(r));}
