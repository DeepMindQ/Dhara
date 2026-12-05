// Read-only release acceptance gate. Does not deploy or modify the database.
import {readFileSync} from "node:fs";
const load=path=>JSON.parse(readFileSync(new URL("../"+path,import.meta.url),"utf8"));
const master=load("docs/F01-F18-APPLICATION-ACCEPTANCE.json");
const premium=load(master.storefrontRegister);
const groups=[["workstreams",master.workstreams,18],["admin workspaces",master.adminWorkspaces,37],["customer workspaces",master.customerWorkspaces,8],["storefront criteria",premium.items,304]];
const errors=[];
for(const [label,items,expected] of groups){
 if(!Array.isArray(items)||items.length!==expected){errors.push(label+": expected "+expected+" entries");continue;}
 if(new Set(items.map(i=>i.id)).size!==expected)errors.push(label+": duplicate identifiers");
 if(items.some(i=>!i.id||!i.status))errors.push(label+": invalid item");
}
if(master.workstreams.some((i,n)=>i.id!=="F"+String(n+1).padStart(2,"0")))errors.push("Missing F01–F18 workstream");
if(errors.length){console.error(errors.join("\n"));process.exit(1);}
const freeze=process.argv.includes("--freeze");
const fingerprint=master.targetRelease;
const validRecord=(a)=>Boolean(a&&a.release===fingerprint&&typeof a.reviewer==="string"&&a.reviewer.trim()&&typeof a.date==="string"&&Number.isFinite(Date.parse(a.date))&&Array.isArray(a.evidence)&&a.evidence.length&&a.evidence.every(e=>typeof e==="string"&&e.trim()));
const accepted=i=>(i.status==="accepted"&&validRecord(i.acceptance))||(i.status==="deferred"&&validRecord(i.acceptance)&&typeof i.acceptance.reason==="string"&&i.acceptance.reason.trim()&&i.acceptance.ownerApproved===true);
let remaining=0;
for(const [name,items] of groups){const open=items.filter(i=>!accepted(i));remaining+=open.length;console.log(name+": "+(items.length-open.length)+"/"+items.length+" accepted or explicitly deferred; "+open.length+" open");}
if(freeze){
 if(!/^[a-f0-9]{24}$/.test(fingerprint??""))errors.push("No target compiled release fingerprint");
 if(!validRecord(master.releaseOwnerApproval)||master.releaseOwnerApproval?.decision!=="approve-freeze")errors.push("No recorded release-owner freeze approval");
 if(remaining)errors.push(remaining+" acceptance entries remain open");
 if(errors.length){console.error("FUNCTIONAL FREEZE BLOCKED\n"+errors.join("\n"));process.exit(1);}
 console.log("Documented acceptance gate passed. Publication remains a separate approval.");
}else console.log("Register structure valid. This is not a release approval.");
