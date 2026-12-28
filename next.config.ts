import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Local macOS builds write outside iCloud-synced folders (.next.nosync). Vercel expects ".next".
  // Automated tests build into a folder of their own.
  distDir: process.env.VERCEL ? ".next" : process.env.TEST_BUILD ? ".next.test.nosync" : ".next.nosync",
  cacheComponents: true,
  partialPrefetching: true,
  // The prescription PDF reads its fonts from disk at request time.
  serverExternalPackages: ["@react-pdf/renderer"],
  outputFileTracingIncludes: {
    "/api/prescriptions/*/pdf": ["./lib/prescription/fonts/*.woff"],
  },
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
