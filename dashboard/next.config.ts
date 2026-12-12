import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Patients can send videos up to 50 MB (src/lib/attachments.ts). Requests pass through src/proxy.ts first,
    // which would otherwise cut anything over 10 MB short.
    proxyClientMaxBodySize: "60mb",
  },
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
