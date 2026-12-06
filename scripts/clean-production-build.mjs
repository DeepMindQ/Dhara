// GoDaddy invokes npm run build in the application directory. Never reuse a
// previous production compilation. Do not run builds concurrently with a
// server serving the same directory; the provider must stage the deployment.
import {rmSync} from "node:fs";
import {resolve} from "node:path";
if(process.env.PAGES_EXPORT==="1")throw Error("Use build:pages for static export");
rmSync(resolve(".next"),{recursive:true,force:true});
console.log("[DHARA-BUILD] previous .next removed before production compilation");
