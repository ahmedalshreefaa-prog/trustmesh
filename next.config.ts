import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "frame-ancestors 'self' https://*.minepi.com https://*.pinet.com https://*.pi-apps.io",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://sdk.minepi.com https://*.minepi.com https://*.pinet.com",
              "connect-src 'self' https://api.minepi.com https://api.mainnet.minepi.com https://*.upstash.io wss://*.minepi.com https://*.pinet.com",
              "img-src 'self' data: https://*.minepi.com https://*.pinet.com",
              "frame-src 'self' https://*.minepi.com https://*.pinet.com https://*.pi-apps.io", // 👈 السر هنا: سمحنا لـ pinet.com يفتح الـ iframe
              "style-src 'self' 'unsafe-inline'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
