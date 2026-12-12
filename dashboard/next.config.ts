import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Which websites may call the API from a browser is decided in src/proxy.ts (ALLOWED_ORIGINS).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Browsers must always use HTTPS for this site, and must not put it inside other websites' pages.
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
