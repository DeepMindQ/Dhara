import type { NextConfig } from "next";
import {existsSync,readdirSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";

// Production target: native Next.js server deployment on GoDaddy —
// https://dharanatural.com — served from the root path with NO basePath.
// The GitHub-Pages static export remains an optional development artifact:
// run `bun run build:pages` (sets PAGES_EXPORT=1) to produce `out/`.
const isPagesExport = process.env.PAGES_EXPORT === "1";
// Both merchant-supplied files are required. Do not deploy broken image links
// or substitute an unapproved logo when an artwork upload is incomplete.
const themeLogos=["light","dark"].every(variant=>existsSync(join(process.cwd(),"public","brand",`dhara-naturals-logo-${variant}-transparent.png`)));

const headerLogos=["light","dark"].every(variant=>existsSync(join(process.cwd(),"public","brand",`dhara-header-${variant}.webp`)));

// Fingerprint the build inputs, not environment variables, secrets or database data.
// GoDaddy imports can omit .git; the compiled fingerprint still identifies code.
const root=process.cwd(),hash=createHash("sha256");
function fingerprint(path:string){
 const full=join(root,path);
 if(!existsSync(full))return;
 for(const entry of readdirSync(full,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
  const name=path+"/"+entry.name;
  if(entry.isDirectory())fingerprint(name);
  else if(entry.isFile()){hash.update(name+"\0");hash.update(readFileSync(join(root,name)));hash.update("\0");}
 }
}
for(const path of ["src","prisma","public/brand","public/products"])fingerprint(path);
for(const path of ["next.config.ts","package.json","bun.lock","bun.lockb","package-lock.json","scripts/build-header-logo.mjs"]){if(existsSync(join(root,path))){hash.update(path+"\0");hash.update(readFileSync(join(root,path)));hash.update("\0");}}
const releaseId=hash.digest("hex").slice(0,24);

const nextConfig: NextConfig = {
  ...(isPagesExport ? { output: "export" as const, basePath: "/Dhara" } : {}),
  ...(!isPagesExport ? { deploymentId: releaseId } : {}),
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_DHARA_RELEASE_ID:releaseId,
    NEXT_PUBLIC_BASE_PATH: isPagesExport ? "/Dhara" : "",
    NEXT_PUBLIC_DHARA_THEME_LOGOS:themeLogos?"1":"0",
    NEXT_PUBLIC_DHARA_HEADER_LOGOS:headerLogos?"1":"0",
    // Server mode (Vercel / dev / node deploys): real backend — API routes,
    // Prisma, cookie sessions, admin panel. Static export: the storefront
    // is browsing only; accounts and payment actions remain disabled.
    NEXT_PUBLIC_BACKEND: isPagesExport ? "" : "1",
  },
  // TypeScript errors FAIL the build (production requirement).
  typescript: {
    ignoreBuildErrors: false,
    ...(isPagesExport ? { tsconfigPath: "tsconfig.pages.json" } : {}),
  },
  ...(!isPagesExport ? { async headers() { return [{ source: "/:path*", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ] }, ...["/admin/:path*","/account/:path*","/api/admin/:path*","/api/account/:path*","/api/auth/:path*"].map(source=>({source,headers:[{key:"Cache-Control",value:"private, no-store, max-age=0"},{key:"X-Robots-Tag",value:"noindex, nofollow"}]}))]; } } : {}),
  reactStrictMode: false,
};

export default nextConfig;
