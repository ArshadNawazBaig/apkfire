import type { NextConfig } from "next";
import { baseContentPolicy } from "./lib/content-policy";

const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  turbopack: { root: process.cwd() },
  // The local SQLite workspace and deployment credentials are never runtime assets.
  outputFileTracingExcludes: {
    "**": ["./.local/**/*", "./.env*", "./.vercel/**/*"],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:readerPath*",
          has: [
            {
              type: "header",
              key: "x-arcade-reader-site",
              value: "(?<readerSite>[a-z0-9-]+)",
            },
          ],
          destination: "/sites/:readerSite/:readerPath*",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      // Shared demo artwork ships with the application and is identical for every website.
      {
        source: "/artwork/appyn-catalog/:file([a-f0-9]{18}).:ext(png|jpg|webp)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value: baseContentPolicy,
          },
        ],
      },
    ];
  },
};
export default config;
