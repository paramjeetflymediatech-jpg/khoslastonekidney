import { getLlmsPages, getSiteSettings, type LlmsPageSummary } from "@/lib/content";

function formatPageLine(baseUrl: string, page: LlmsPageSummary): string {
  const url = page.slug === "index" ? `${baseUrl}/` : `${baseUrl}/${page.slug}/`;
  const desc = page.description
    ? `: ${page.description.slice(0, 180)}${page.description.length > 180 ? "..." : ""}`
    : "";
  return `- [${page.title}](${url})${desc}`;
}

export function buildDynamicSectionsMarkdown(
  baseUrl: string,
  pages: LlmsPageSummary[]
): string {
  const core = pages.filter((p) => p.category === "core");
  const specialties = pages.filter((p) => p.category === "specialty");
  const locations = pages.filter((p) => p.category === "location");
  const blogs = pages.filter((p) => p.category === "blog").slice(0, 50);
  const other = pages.filter((p) => p.category === "other");

  const sections: string[] = [];

  sections.push(
    [
      "## Discovery & Sitemaps",
      `- [XML Sitemap](${baseUrl}/sitemap.xml): Complete list of active indexable pages`,
      `- [Robots Policy](${baseUrl}/robots.txt): Crawler directives`,
      `- [LLMs Index](${baseUrl}/llms.txt): Machine-readable site overview for AI assistants`,
    ].join("\n")
  );

  if (core.length > 0) {
    sections.push(
      `## Core Hospital Pages\n${core.map((p) => formatPageLine(baseUrl, p)).join("\n")}`
    );
  }

  if (specialties.length > 0) {
    sections.push(
      `## Urology & Surgical Specialties\n${specialties.map((p) => formatPageLine(baseUrl, p)).join("\n")}`
    );
  }

  if (locations.length > 0) {
    sections.push(
      `## Regional Locations Served\n${locations.map((p) => formatPageLine(baseUrl, p)).join("\n")}`
    );
  }

  if (blogs.length > 0) {
    sections.push(
      `## Patient Education & Blog Articles\n${blogs.map((p) => formatPageLine(baseUrl, p)).join("\n")}`
    );
  }

  if (other.length > 0) {
    sections.push(
      `## Additional Pages\n${other.map((p) => formatPageLine(baseUrl, p)).join("\n")}`
    );
  }

  return sections.join("\n\n");
}

export async function generateLlmsTxt(): Promise<string> {
  let settings: Record<string, string> = {};
  let pages: LlmsPageSummary[] = [];

  try {
    [settings, pages] = await Promise.all([getSiteSettings(), getLlmsPages()]);
  } catch {
    // fallback if DB is temporarily unavailable
  }

  const baseUrl = (settings.site_url || "https://khoslastonekidney.com").replace(
    /\/+$/,
    ""
  );
  const siteName =
    settings.site_name || "Khosla Stone Kidney & Surgical Centre";
  const dynamicSections = buildDynamicSectionsMarkdown(baseUrl, pages);
  const customLlms = (settings.llms_txt || "").trim();

  if (customLlms) {
    return (
      customLlms
        .replaceAll("{{SITE_URL}}", baseUrl)
        .replaceAll("{{SITE_NAME}}", siteName)
        .replaceAll("{{DYNAMIC_PAGES}}", dynamicSections) + "\n"
    );
  }

  const homePage = pages.find((p) => p.slug === "index");
  const summary =
    homePage?.description ||
    "Specialized urology, kidney stone laser surgery (RIRS, Mini PCNL, PCNL), prostate HoLEP, and laparoscopic surgery centre in Ludhiana, Punjab.";

  return `# ${siteName}\n\n> ${summary}\n\n${dynamicSections}\n`;
}
