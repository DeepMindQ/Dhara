import type { NextConfig } from "next";

// Production target: native Next.js server deployment on Vercel —
// https://dharanatural.com — served from the root path with NO basePath.
// The GitHub-Pages static export remains an optional development artifact:
// run `bun run build:pages` (sets PAGES_EXPORT=1) to produce `out/`.
const isPagesExport = process.env.PAGES_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isPagesExport ? { output: "export" as const, basePath: "/Dhara" } : {}),
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: isPagesExport ? "/Dhara" : "",
    // Server mode (Vercel / dev / node deploys): real backend — API routes,
    // Prisma, cookie sessions, admin panel. Static export: the storefront
    // keeps working client-side with local accounts, as before.
    NEXT_PUBLIC_BACKEND: isPagesExport ? "" : "1",
  },
  // TypeScript errors FAIL the build (production requirement).
  typescript: {
    ignoreBuildErrors: false,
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
