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
  // The home tells agents where the API catalog, the API description and a Markdown version of the site are.
  async headers() {
    return [
      {
        source: "/",
        headers: [
          {
            key: "Link",
            value: '</.well-known/api-catalog>; rel="api-catalog", </openapi.json>; rel="service-desc", </llms.txt>; rel="alternate"; type="text/markdown"',
          },
        ],
      },
    ];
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
