import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (local dev database) ships WASM files and must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite"],
  cacheComponents: true,
  experimental: {
    // "Run an ad" sends a photo for Facebook and Instagram (shrunk in the browser first; Vercel caps bodies at 4.5 MB).
    serverActions: { bodySizeLimit: "4mb" },
  },
  partialPrefetching: true,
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
