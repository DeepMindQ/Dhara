import type { NextConfig } from "next";
import {existsSync} from "node:fs";
import {join} from "node:path";

// Production target: native Next.js server deployment on Vercel —
// https://dharanatural.com — served from the root path with NO basePath.
// The GitHub-Pages static export remains an optional development artifact:
// run `bun run build:pages` (sets PAGES_EXPORT=1) to produce `out/`.
const isPagesExport = process.env.PAGES_EXPORT === "1";
// Both merchant-supplied files are required. Do not deploy broken image links
// or substitute an unapproved logo when an artwork upload is incomplete.
const themeLogos=["light","dark"].every(variant=>existsSync(join(process.cwd(),"public","brand",`dhara-naturals-logo-${variant}-transparent.png`)));

const headerLogos=["light","dark"].every(variant=>existsSync(join(process.cwd(),"public","brand",`dhara-header-${variant}.webp`)));

const nextConfig: NextConfig = {
  ...(isPagesExport ? { output: "export" as const, basePath: "/Dhara" } : {}),
  images: { unoptimized: true },
  env: {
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
  ] }]; } } : {}),
  reactStrictMode: false,
};

export default nextConfig;
