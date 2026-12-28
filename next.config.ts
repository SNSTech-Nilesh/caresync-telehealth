import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Local macOS builds write outside iCloud-synced folders (.next.nosync). Vercel expects ".next".
  distDir: process.env.VERCEL ? ".next" : ".next.nosync",
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
