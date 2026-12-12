import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // A second dev server (for example one without accounts, on local data) needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  cacheComponents: true,
  // background.ts reads the employers' records from disk at runtime: ship them with every route.
  outputFileTracingIncludes: {
    "/**": ["./data/registros_empresas/*.json"],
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
