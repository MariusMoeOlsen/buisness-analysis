import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The agent reads the CSV files at runtime; make sure they are deployed with it.
  outputFileTracingIncludes: {
    "/api/agent": ["./data/**/*.csv"],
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
