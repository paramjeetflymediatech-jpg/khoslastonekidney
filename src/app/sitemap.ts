import type { MetadataRoute } from "next";
import { getSitemapEntries } from "@/lib/content";

export const dynamic = "force-dynamic";

type ChangeFreq =
  | "always"
  | "hourly"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "never";

const VALID_FREQS = new Set<ChangeFreq>([
  "always",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "never",
]);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = await getSitemapEntries();

  return entries.map((entry) => {
    const freq = VALID_FREQS.has(entry.changefreq as ChangeFreq)
      ? (entry.changefreq as ChangeFreq)
      : "weekly";
    const parsedPriority = Number.parseFloat(entry.priority);

    return {
      url: entry.url,
      lastModified: entry.lastmod ? new Date(entry.lastmod) : undefined,
      changeFrequency: freq,
      priority: Number.isFinite(parsedPriority) ? parsedPriority : 0.8,
    };
  });
}
