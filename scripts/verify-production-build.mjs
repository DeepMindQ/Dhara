// Verify the production build before declaring it deployable or starting it.
// No database access, secret reads or application changes.
import {readFileSync,statSync,existsSync,readdirSync} from "node:fs";
import {resolve,sep} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const dir=resolve(".next");
const id=readFileSync(resolve(dir,"BUILD_ID"),"utf8").trim();
if(!id)throw Error("Missing production build ID");
const manifestNames=["build-manifest.json","app-build-manifest.json"].filter(name=>existsSync(resolve(dir,name)));
if(!manifestNames.includes("build-manifest.json"))throw Error("Missing production build manifest");
const assets=new Set();
function visit(value){if(typeof value==="string"){const asset=value.split("?")[0];if(/^static\/.*\.(js|css)$/.test(asset))assets.add(asset);}else if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==="object")Object.values(value).forEach(visit);}
for(const name of manifestNames)visit(JSON.parse(readFileSync(resolve(dir,name),"utf8")));
// App Router CSS can be referenced by route-specific manifests rather than
// the top-level JSON manifests. Verify referenced assets, and independently
// check all generated static JavaScript and CSS files on disk.
if(![...assets].some(a=>a.endsWith(".js")))throw Error("Manifest missing JavaScript references");
function scan(relative){
 for(const entry of readdirSync(resolve(dir,relative),{withFileTypes:true})){
  const name=relative+"/"+entry.name;
  if(entry.isDirectory())scan(name);
  else if(entry.isFile()&&/\.(js|css)$/.test(name))assets.add(name);
 }
}
scan("static");
if(![...assets].some(a=>a.endsWith(".css")))throw Error("No compiled CSS files on disk");
for(const asset of assets){const path=resolve(dir,asset);if(!path.startsWith(resolve(dir,"static")+sep)||!statSync(path).isFile()||statSync(path).size===0)throw Error("Missing or empty compiled asset: "+asset);}
console.log("[DHARA-BUILD] verified",JSON.stringify({buildId:id,next:require("next/package.json").version,react:require("react/package.json").version,assets:assets.size}));
