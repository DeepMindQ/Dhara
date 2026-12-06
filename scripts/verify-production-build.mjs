// Verify the production build before declaring it deployable or starting it.
// No database access, secret reads or application changes.
import {readFileSync,statSync,existsSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const dir=resolve(".next");
const id=readFileSync(resolve(dir,"BUILD_ID"),"utf8").trim();
if(!id)throw Error("Missing production build ID");
const manifestNames=["build-manifest.json","app-build-manifest.json"].filter(name=>existsSync(resolve(dir,name)));
if(!manifestNames.includes("build-manifest.json"))throw Error("Missing production build manifest");
const assets=new Set();
function visit(value){if(typeof value==="string"){if(/^static\/.*\.(js|css)$/.test(value))assets.add(value);}else if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==="object")Object.values(value).forEach(visit);}
for(const name of manifestNames)visit(JSON.parse(readFileSync(resolve(dir,name),"utf8")));
if(![...assets].some(a=>a.endsWith(".js"))||![...assets].some(a=>a.endsWith(".css")))throw Error("Manifest missing JavaScript or CSS references");
for(const asset of assets){const path=resolve(dir,asset);if(!path.startsWith(resolve(dir,"static")+sep)||!statSync(path).isFile()||statSync(path).size===0)throw Error("Missing or empty compiled asset: "+asset);}
console.log("[DHARA-BUILD] verified",JSON.stringify({buildId:id,next:require("next/package.json").version,react:require("react/package.json").version,assets:assets.size}));
