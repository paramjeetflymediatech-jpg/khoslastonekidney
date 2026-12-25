import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

interface ExportRedirect {
  source: string;
  destination: string;
  permanent?: boolean;
}

function loadRedirects() {
  const redirectsPath = path.join(process.cwd(), "site-export", "redirects.json");
  const baseRedirects: Array<{
    source: string;
    destination: string;
    permanent: boolean;
  }> = [
    {
      source: "/contact-us.php",
      destination: "/contact-us/",
      permanent: true,
    },
  ];

  if (fs.existsSync(redirectsPath)) {
    const raw = JSON.parse(fs.readFileSync(redirectsPath, "utf-8")) as ExportRedirect[];
    for (const item of raw) {
      if (item.source && item.destination && item.source !== item.destination) {
        baseRedirects.push({
          source: item.source,
          destination: item.destination,
          permanent: item.permanent ?? true,
        });
      }
    }
  }

  return baseRedirects;
}

const nextConfig: NextConfig = {
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  htmlLimitedBots: /.*/,
  images: {
    unoptimized: true,
  },
  async headers() {
    const securityHeaders = [
      {
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains; preload",
      },
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "X-Frame-Options",
        value: "SAMEORIGIN",
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self' https:",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://challenges.cloudflare.com https://connect.facebook.net",
          "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com https://fonts.googleapis.com",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
          "connect-src 'self' https://challenges.cloudflare.com https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com",
          "frame-src 'self' https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "frame-ancestors 'self'",
        ].join("; "),
      },
    ];

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/assets/css/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=3600, must-revalidate",
          },
        ],
      },
      {
        source: "/uploads/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/external-media/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000",
          },
        ],
      },
    ];
  },
  async redirects() {
    return loadRedirects();
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/api/submit-inquiry.php",
          destination: "/api/submit-inquiry/",
        },
      ],
      afterFiles: [],
      fallback: [
        {
          source: "/assets/images/:path*",
          destination: "/api/media/assets/images/:path*/",
        },
        {
          source: "/uploads/:path*",
          destination: "/api/media/uploads/:path*/",
        },
      ],
    };
  },
};

export default nextConfig;
