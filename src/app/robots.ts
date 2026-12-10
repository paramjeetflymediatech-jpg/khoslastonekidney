import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/", "/config/", "/includes/"],
      },
    ],
    sitemap: "https://khoslastonekidney.com/sitemap.xml",
  };
}
