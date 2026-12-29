import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async redirects() {
    return [
      // Browsers and some crawlers request /favicon.ico by convention; the
      // icon ships as SVG.
      { source: "/favicon.ico", destination: "/favicon.svg", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // Enforced. Audited against the storefront: self-hosted media plus
          // Cloudinary and Unsplash images, the backend and Cloudinary's API
          // for fetches, no third-party scripts or frames (payment is a hosted
          // redirect). Product media URLs are stored absolute on the canonical
          // domain, so it is listed explicitly — 'self' alone would blank the
          // gallery on local dev and preview deployments. Next.js needs
          // unsafe-inline/unsafe-eval without a nonce pipeline. To roll back,
          // rename the header to Content-Security-Policy-Report-Only.
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "img-src 'self' data: blob: https://www.stylesence.com https://res.cloudinary.com https://images.unsplash.com",
              "media-src 'self' https://www.stylesence.com https://res.cloudinary.com",
              "style-src 'self' 'unsafe-inline'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "font-src 'self' data:",
              "connect-src 'self' https://stylesence.onrender.com https://api.cloudinary.com",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
  async rewrites() {
    const backendUrl = (process.env.BACKEND_URL || "http://127.0.0.1:3001").replace(/\/+$/, "");
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
