import type { MetadataRoute } from "next";
import { getSiteSettings } from "@/lib/content";

export const dynamic = "force-dynamic";

interface ParsedRobotRule {
  userAgent: string;
  allow: string[];
  disallow: string[];
  crawlDelay?: number;
}

function parseCustomRobotsTxt(
  rawText: string,
  defaultSitemap: string
): MetadataRoute.Robots {
  const rules: ParsedRobotRule[] = [];
  const sitemaps: string[] = [];
  let host: string | undefined;
  let current: ParsedRobotRule | null = null;

  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon === -1) continue;

    const directive = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (directive === "user-agent") {
      if (current) rules.push(current);
      current = {
        userAgent: value || "*",
        allow: [],
        disallow: [],
      };
    } else if (directive === "allow") {
      if (!current) current = { userAgent: "*", allow: [], disallow: [] };
      if (value) current.allow.push(value);
    } else if (directive === "disallow") {
      if (!current) current = { userAgent: "*", allow: [], disallow: [] };
      current.disallow.push(value);
    } else if (directive === "crawl-delay") {
      if (!current) current = { userAgent: "*", allow: [], disallow: [] };
      const num = Number(value);
      if (Number.isFinite(num) && num >= 0) {
        current.crawlDelay = num;
      }
    } else if (directive === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (directive === "host") {
      if (value) host = value;
    }
  }

  if (current) rules.push(current);

  const formattedRules = rules.map((r) => ({
    userAgent: r.userAgent,
    ...(r.allow.length > 0 ? { allow: r.allow } : {}),
    ...(r.disallow.length > 0 ? { disallow: r.disallow } : {}),
    ...(r.crawlDelay !== undefined ? { crawlDelay: r.crawlDelay } : {}),
  }));

  return {
    rules:
      formattedRules.length > 0
        ? formattedRules
        : [
            {
              userAgent: "*",
              allow: "/",
              disallow: ["/admin/", "/api/", "/config/", "/includes/"],
            },
          ],
    sitemap:
      sitemaps.length === 0
        ? defaultSitemap
        : sitemaps.length === 1
        ? sitemaps[0]
        : sitemaps,
    ...(host ? { host } : {}),
  };
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  let siteUrl = "https://khoslastonekidney.com";
  let customRobots = "";

  try {
    const settings = await getSiteSettings();
    if (settings.site_url) {
      siteUrl = settings.site_url.replace(/\/+$/, "");
    }
    if (settings.robots_txt) {
      customRobots = settings.robots_txt.trim();
    }
  } catch {
    // fallback if DB is temporarily unavailable
  }

  const defaultSitemap = `${siteUrl}/sitemap.xml`;

  if (customRobots) {
    const resolved = customRobots.replaceAll("{{SITE_URL}}", siteUrl);
    return parseCustomRobotsTxt(resolved, defaultSitemap);
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin/", "/api/", "/config/", "/includes/"],
      },
    ],
    sitemap: defaultSitemap,
  };
}
