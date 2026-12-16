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
