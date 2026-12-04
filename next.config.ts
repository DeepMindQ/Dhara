import type { NextConfig } from "next";

// The storefront ships as a static export to GitHub Pages
// (https://deepmindq.github.io/Dhara/). Run `bun run build:pages` to produce
// the deployable `out/` folder. In plain dev/build mode the app runs at "/"
// with no basePath, so the sandbox preview keeps working.
const isPagesExport = process.env.PAGES_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isPagesExport ? { output: "export" as const, basePath: "/Dhara" } : {}),
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_BASE_PATH: isPagesExport ? "/Dhara" : "",
    // Server mode (dev / node deploys): real backend — API routes, Prisma,
    // cookie sessions, admin panel. Static export: the storefront keeps
    // working client-side with local accounts, as before.
    NEXT_PUBLIC_BACKEND: isPagesExport ? "" : "1",
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
};

export default nextConfig;
