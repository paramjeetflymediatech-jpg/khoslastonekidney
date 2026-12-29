import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";
import { cachedQuery } from "@/lib/cache-store";
import { getPool } from "@/lib/db";
import type {
  ArticleMeta,
  BlogSummaryItem,
  FaqItem,
  PageData,
  SitemapEntry,
} from "@/types/site";

const LEGACY_404_FALLBACKS: Record<string, string> = {
  "/assets/images/blog/Kidney-Stone.png": "/assets/images/og-share-preview.webp",
  "/assets/images/general/banner-urology.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/about-us-1.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/about-us-2-2.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/our-team..rajesh-khosla.jpg":
    "/assets/images/our team/our-team..rajesh-khosla.webp",
  "/wp-content/uploads/2022/06/virtual-tour3.jpg":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour8.jpg":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour11.avif":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
};

function stripSiteOrigin(url: string): string {
  return url
    .replace(/^https?:\/\/(?:www\.)?khoslastonekidney\.com/i, "")
    .replace(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?/i, "")
    .replace(/^\/api\/media\//i, "/");
}

function normalizeLocalAssetUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  let clean = stripSiteOrigin(raw.trim());
  clean = clean.replace(/^\.\.\/(assets|uploads)\//i, "/$1/");
  return LEGACY_404_FALLBACKS[clean] || clean;
}

function isLocalPublicAssetPresent(relPath: string): boolean {
  if (!relPath || /^https?:\/\//i.test(relPath)) return false;
  const trimmed = relPath
    .replace(/^\/api\/media\//i, "/")
    .split("?")[0]
    .split("#")[0]
    .replace(/^\/+/, "");
  if (!trimmed) return false;
  const publicDir = path.join(process.cwd(), "public");
  if (fs.existsSync(path.join(publicDir, trimmed))) return true;
  try {
    return fs.existsSync(path.join(publicDir, decodeURIComponent(trimmed)));
  } catch {
    return false;
  }
}

const EXTRA_CSS_CACHE = new Map<string, string>();
const ASSETS_RELATIVE_URL_RE = /url\(\s*(['"]?)\.\.\/([^)"']+)\1\s*\)/gi;

function rewriteRelativeCssUrls(css: string, publicRelPath: string): string {
  const dir = path.posix.dirname(`/${publicRelPath}`);
  if (dir === "/assets/css") {
    return css.replace(
      ASSETS_RELATIVE_URL_RE,
      (_match, quote: string, target: string) =>
        `url(${quote}/assets/${target.replace(/^\/+/, "")}${quote})`
    );
  }
  return css;
}

/**
 * Resolves local `/assets/css/` stylesheets into inlined CSS strings (cached in
 * production) so SSR and client-side navigation avoid extra render-blocking HTTP
 * requests for page-specific stylesheets.
 */
export function resolveExtraCssForHead(extraCss: string[]): {
  inlineCss: string[];
  externalLinks: string[];
} {
  const inlineCss: string[] = [];
  const externalLinks: string[] = [];
  const publicDir = path.resolve(process.cwd(), "public");
  const seen = new Set<string>();

  for (const rawHref of extraCss || []) {
    const href = (rawHref || "").trim();
    if (!href || seen.has(href)) continue;
    seen.add(href);

    if (/^https?:\/\//i.test(href) || !href.startsWith("/")) {
      externalLinks.push(href);
      continue;
    }

    const cleanRel = href.split("?")[0].split("#")[0].replace(/^\/+/, "");
    if (!cleanRel.endsWith(".css")) {
      externalLinks.push(href);
      continue;
    }

    if (process.env.NODE_ENV === "production") {
      const cached = EXTRA_CSS_CACHE.get(cleanRel);
      if (cached !== undefined) {
        if (cached) inlineCss.push(cached);
        continue;
      }
    }

    try {
      const resolved = path.resolve(publicDir, decodeURIComponent(cleanRel));
      if (!resolved.startsWith(`${publicDir}${path.sep}`) || !fs.existsSync(resolved)) {
        externalLinks.push(href);
        continue;
      }
      const rawCss = fs.readFileSync(resolved, "utf8");
      const normalized = rewriteRelativeCssUrls(rawCss, cleanRel).trim();
      if (process.env.NODE_ENV === "production") {
        EXTRA_CSS_CACHE.set(cleanRel, normalized);
      }
      if (normalized) inlineCss.push(normalized);
    } catch {
      externalLinks.push(href);
    }
  }

  return { inlineCss, externalLinks };
}

function isBogusAuthorBlogThumb(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes("our-team..rajesh-khosla") ||
    lower.includes("/wp-content/") ||
    lower.endsWith("/doctor.jpeg")
  );
}

export function resolveBlogFeaturedImage(params: {
  meta?: ArticleMeta | Record<string, string | null | undefined>;
  ogJson?: Record<string, string>;
  images?: Array<{ local_path?: string; resolved_url?: string }>;
}): string {
  const { meta, ogJson, images } = params;

  const metaCandidates = [meta?.featured_image_local, meta?.featured_image];
  for (const raw of metaCandidates) {
    const norm = normalizeLocalAssetUrl(raw);
    if (!norm || isBogusAuthorBlogThumb(norm)) continue;
    if (/^https?:\/\//i.test(norm) || isLocalPublicAssetPresent(norm)) {
      return norm;
    }
  }

  const ogRaw = ogJson?.["og:image"];
  if (ogRaw) {
    const normOg = normalizeLocalAssetUrl(ogRaw);
    if (
      normOg &&
      !isBogusAuthorBlogThumb(normOg) &&
      (/^https?:\/\//i.test(normOg) || isLocalPublicAssetPresent(normOg))
    ) {
      return normOg;
    }
  }

  for (const img of images || []) {
    const normImg = normalizeLocalAssetUrl(img.local_path);
    if (
      !normImg ||
      isBogusAuthorBlogThumb(normImg) ||
      normImg.includes("/logo") ||
      normImg.includes("/external-media/")
    ) {
      continue;
    }
    if (isLocalPublicAssetPresent(normImg)) {
      return normImg;
    }
  }

  return "/assets/images/og-share-preview.webp";
}

interface PageRow extends RowDataPacket {
  slug: string;
  url: string;
  final_url: string;
  category: PageData["category"];
  is_redirect: number;
  seo_title: string;
  seo_description: string | null;
  seo_keywords: string | null;
  canonical_url: string;
  robots: string;
  og_json: unknown;
  twitter_json: unknown;
  other_meta_json: unknown;
  json_ld_schemas: unknown;
  head_scripts: string | null;
  h1: string;
  headings_json: unknown;
  breadcrumbs_json: unknown;
  word_count: number;
  plain_text: string | null;
  main_html: string | null;
  inline_styles_json: unknown;
  extra_css_json: unknown;
  article_meta_json: unknown;
  article_html: string | null;
  images_json: unknown;
  links_json: unknown;
  sitemap_lastmod: string | null;
  sitemap_changefreq: string | null;
  sitemap_priority: string | number | null;
}

interface FaqRow extends RowDataPacket {
  id: number;
  page_slug: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: number;
}

export interface DbPageRecord extends PageData {
  extra_css: string[];
  head_scripts: string | null;
}

function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function pathnameToSlug(pathname: string): string {
  const clean = pathname
    .split("?")[0]
    .split("#")[0]
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  if (!clean) return "index";
  return clean.replace(/\//g, "__");
}

function sanitizeJsonLdNode(node: unknown): unknown {
  if (typeof node === "string") {
    let updated = node;
    for (const [legacyPath, fallbackPath] of Object.entries(LEGACY_404_FALLBACKS)) {
      if (updated.includes(legacyPath)) {
        const encodedFallback = fallbackPath.replace(/ /g, "%20");
        updated = updated.split(legacyPath).join(encodedFallback);
      }
    }
    if (updated === "20:00") return "14:00";
    if (updated === "Mo-Sa 09:00-20:00" || updated === "Mo-Su 09:00-20:00") {
      return "Mo-Sa 09:00-14:00";
    }
    return updated;
  }

  if (Array.isArray(node)) {
    return node.map((item) => sanitizeJsonLdNode(item));
  }

  if (node && typeof node === "object") {
    const record = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      if (k === "@graph" && Array.isArray(v)) {
        out[k] = v
          .filter((item) => {
            if (!item || typeof item !== "object") return true;
            const t = (item as Record<string, unknown>)["@type"];
            return t !== "Product" && !(Array.isArray(t) && t.includes("Product"));
          })
          .map((item) => sanitizeJsonLdNode(item));
      } else {
        out[k] = sanitizeJsonLdNode(v);
      }
    }
    return out;
  }

  return node;
}

function isProductSchemaBlock(block: Record<string, unknown>): boolean {
  const t = block["@type"];
  if (t === "Product" || (Array.isArray(t) && t.includes("Product"))) {
    return true;
  }
  return false;
}

export function sanitizeJsonLdSchemas(
  rawSchemas: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  const cleaned: Array<Record<string, unknown>> = [];
  for (const item of rawSchemas || []) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    let obj: Record<string, unknown> = item;

    if ("_raw" in obj && typeof obj._raw === "string") {
      try {
        const parsed = JSON.parse(obj._raw.replace(/[\u0000-\u001F]+/g, " ")) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        obj = parsed as Record<string, unknown>;
      } catch {
        // Drop unparseable _raw JSON-LD blocks so <head> never emits broken syntax
        continue;
      }
    }

    if (isProductSchemaBlock(obj)) {
      continue;
    }

    const sanitized = sanitizeJsonLdNode(obj);
    if (sanitized && typeof sanitized === "object" && !Array.isArray(sanitized)) {
      const rec = sanitized as Record<string, unknown>;
      if (Array.isArray(rec["@graph"]) && rec["@graph"].length === 0) continue;
      cleaned.push(rec);
    }
  }
  return cleaned;
}

function rowToPage(row: PageRow): DbPageRecord {
  const extraCss = parseJsonField<string[]>(row.extra_css_json, []);
  const inlineStyles = parseJsonField<string[]>(row.inline_styles_json, []);
  const rawJsonLd = parseJsonField<Array<Record<string, unknown>>>(
    row.json_ld_schemas,
    []
  );
  const jsonLd = sanitizeJsonLdSchemas(rawJsonLd);

  return {
    url: row.url,
    final_url: row.final_url,
    slug: row.slug,
    category: row.category,
    status_code: 200,
    sitemap: row.sitemap_lastmod
      ? {
          url: row.url,
          slug: row.slug,
          category: row.category,
          lastmod: row.sitemap_lastmod,
          changefreq: row.sitemap_changefreq || "weekly",
          priority: String(row.sitemap_priority ?? "0.8"),
        }
      : null,
    seo: {
      title: row.seo_title || "",
      description: row.seo_description || "",
      keywords: row.seo_keywords || "",
      canonical: row.canonical_url || row.final_url || row.url,
      robots: row.robots || "index, follow",
      og: parseJsonField<Record<string, string>>(row.og_json, {}),
      twitter: parseJsonField<Record<string, string>>(row.twitter_json, {}),
      other_meta: parseJsonField<Record<string, string>>(row.other_meta_json, {}),
      json_ld: jsonLd,
    },
    content: {
      h1: row.h1 || "",
      headings: parseJsonField(row.headings_json, []),
      breadcrumbs: parseJsonField(row.breadcrumbs_json, []),
      word_count: row.word_count || 0,
      text: row.plain_text || "",
      main_html: row.main_html || "",
      inline_styles: inlineStyles,
      inline_scripts: [],
      article_meta: parseJsonField<ArticleMeta | undefined>(
        row.article_meta_json,
        undefined
      ),
      article_html: row.article_html || undefined,
    },
    media: {
      images: parseJsonField(row.images_json, []),
      background_images: [],
      embeds: [],
      documents: [],
      video_links_in_scripts: [],
      stylesheets: extraCss,
    },
    links: parseJsonField(row.links_json, { internal: [], external: [] }),
    extra_css: extraCss,
    head_scripts: row.head_scripts,
  };
}

const CONTENT_TTL_MS = 5 * 60 * 1000;

export const getPageBySlug = cache(
  async (slug: string): Promise<DbPageRecord | null> => {
    return cachedQuery(`page:${slug}`, CONTENT_TTL_MS, async () => {
      const pool = getPool();
      const [rows] = await pool.query<PageRow[]>(
        `SELECT * FROM pages WHERE slug = ? AND is_redirect = 0 LIMIT 1`,
        [slug]
      );
      if (!rows || rows.length === 0) return null;
      return rowToPage(rows[0]);
    });
  }
);

export const getPageFaqs = cache(async (slug: string): Promise<FaqItem[]> => {
  return cachedQuery(`faqs:${slug}`, CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows] = await pool.query<FaqRow[]>(
      `SELECT id, page_slug, question, answer, sort_order, is_active
       FROM faqs
       WHERE is_active = 1 AND (page_slug = ? OR page_slug = 'global')
       ORDER BY CASE WHEN page_slug = ? THEN 0 ELSE 1 END, sort_order ASC, id ASC`,
      [slug, slug]
    );
    if (rows.length > 0) return rows;

    const settings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    if (settings.faq_global_fallback === "false") {
      return [];
    }

    const [fallbackRows] = await pool.query<FaqRow[]>(
      `SELECT id, page_slug, question, answer, sort_order, is_active
       FROM faqs
       WHERE is_active = 1 AND page_slug = 'index'
       ORDER BY sort_order ASC, id ASC
       LIMIT 5`
    );
    return fallbackRows;
  });
});

function isFaqType(typeVal: unknown): boolean {
  if (typeVal === "FAQPage") return true;
  if (Array.isArray(typeVal)) return typeVal.includes("FAQPage");
  return false;
}

export function mergeDynamicFaqSchema(
  schemas: Array<Record<string, unknown>>,
  faqs: FaqItem[]
): Array<Record<string, unknown>> {
  if (!faqs || faqs.length === 0) return schemas;

  const filtered = schemas
    .map((s) => {
      if (!s || typeof s !== "object") return null;
      if (isFaqType(s["@type"])) return null;
      if ("_raw" in s && typeof s._raw === "string" && s._raw.includes("FAQPage")) {
        try {
          const parsed = JSON.parse(s._raw) as Record<string, unknown>;
          if (isFaqType(parsed["@type"])) return null;
        } catch {
          // keep raw if not parseable
        }
      }
      if (Array.isArray(s["@graph"])) {
        const nextGraph = (s["@graph"] as Array<Record<string, unknown>>).filter(
          (node) => !node || typeof node !== "object" || !isFaqType(node["@type"])
        );
        if (nextGraph.length === 0) return null;
        return { ...s, "@graph": nextGraph };
      }
      return s;
    })
    .filter((s): s is Record<string, unknown> => s !== null);

  const faqSchema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };
  return [...filtered, faqSchema];
}

export const getSiteSettings = cache(async (): Promise<Record<string, string>> => {
  return cachedQuery("site_settings", CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows] = await pool.query<
      Array<RowDataPacket & { setting_key: string; setting_value: string }>
    >(`SELECT setting_key, setting_value FROM site_settings`);
    const out: Record<string, string> = {};
    for (const r of rows) {
      out[r.setting_key] = r.setting_value ?? "";
    }
    return out;
  });
});

export const getBlogsCount = cache(async (): Promise<number> => {
  return cachedQuery("blogs_count", CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows] = await pool.query<Array<RowDataPacket & { total: number }>>(
      `SELECT COUNT(*) AS total FROM pages WHERE category = 'blog' AND is_redirect = 0`
    );
    return Number(rows[0]?.total || 0);
  });
});

export const getBlogsSummary = cache(async (): Promise<BlogSummaryItem[]> => {
  return cachedQuery("blogs_summary", CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows] = await pool.query<PageRow[]>(
      `SELECT slug, url, h1, seo_title, seo_description, word_count, article_meta_json, og_json, images_json, updated_at
       FROM pages
       WHERE category = 'blog' AND is_redirect = 0
       ORDER BY id DESC`
    );
    return rows.map((row) => {
      const meta = parseJsonField<ArticleMeta>(row.article_meta_json, {});
      const ogJson = parseJsonField<Record<string, string>>(row.og_json, {});
      const imgs = parseJsonField<Array<{ local_path?: string; resolved_url?: string }>>(
        row.images_json,
        []
      );
      const fallbackLocal = resolveBlogFeaturedImage({ meta, ogJson, images: imgs });

      return {
        slug: row.slug,
        url: row.url,
        title: row.h1 || row.seo_title,
        seo_title: row.seo_title,
        description: row.seo_description || "",
        published_date: meta.published_date || null,
        modified_date: meta.modified_date || null,
        author: meta.author || "Dr. Rajesh Khosla",
        reading_time: meta.reading_time || null,
        featured_image: meta.featured_image || null,
        featured_image_local: fallbackLocal,
        category_badge: meta.category_badge || "Urology Care",
        word_count: row.word_count || 0,
        json_path: "",
      };
    });
  });
});

export const getRelatedBlogs = cache(
  async (slug: string, count = 6): Promise<BlogSummaryItem[]> => {
    const all = await getBlogsSummary();
    if (all.length <= 1) return [];
    const idx = all.findIndex((b) => b.slug === slug);
    const baseIdx = idx === -1 ? 0 : idx;
    const total = all.length;
    const offsets = [1, 2, 3, 7, 29, 73];
    const picked: BlogSummaryItem[] = [];
    const seen = new Set<string>([slug]);

    for (const off of offsets) {
      if (picked.length >= count) break;
      const item = all[(baseIdx + off) % total];
      if (item && !seen.has(item.slug)) {
        seen.add(item.slug);
        picked.push(item);
      }
    }
    for (let i = 0; i < total && picked.length < count; i++) {
      const item = all[i];
      if (item && !seen.has(item.slug)) {
        seen.add(item.slug);
        picked.push(item);
      }
    }
    return picked;
  }
);

export const getTopicMatchedBlogs = cache(
  async (slug: string, topicHint = "", count = 6): Promise<BlogSummaryItem[]> => {
    const all = await getBlogsSummary();
    if (all.length === 0) return [];

    const stopWords = new Set([
      "in", "and", "for", "of", "the", "to", "with", "near", "best",
      "treatment", "surgery", "hospital", "centre", "center", "doctor",
      "urologist", "ludhiana", "punjab", "india", "cost", "khosla",
    ]);
    const tokens = `${slug} ${topicHint}`
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, " ")
      .split(/[\s-]+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t));

    // Hash slug so different location/core pages spread links across distinct blogs
    let seed = 0;
    for (let i = 0; i < slug.length; i++) {
      seed = (seed * 31 + slug.charCodeAt(i)) >>> 0;
    }

    const scored = all.map((b, idx) => {
      const hay = `${b.slug} ${b.title} ${b.category_badge || ""}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      const spreadIdx = (idx + seed) % all.length;
      return { item: b, score, spreadIdx };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.spreadIdx - b.spreadIdx;
    });

    return scored.slice(0, count).map((s) => s.item);
  }
);

export function detectPageLanguage(
  page?: {
    content?: { h1?: string; text?: string };
    seo?: { title?: string };
  } | null
): "hi" | "pa" | "en" {
  if (!page) return "en";
  const sample = `${page.content?.h1 || ""} ${page.seo?.title || ""} ${(
    page.content?.text || ""
  ).slice(0, 600)}`;
  if (/[\u0A00-\u0A7F]/.test(sample)) return "pa";
  if (/[\u0900-\u097F]/.test(sample)) return "hi";
  return "en";
}

export const getSitemapEntries = cache(async (): Promise<SitemapEntry[]> => {
  return cachedQuery("sitemap_entries", CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows, settings] = await Promise.all([
      pool.query<Array<PageRow & { fallback_lastmod: string | null }>>(
        `SELECT url, slug, category, sitemap_lastmod,
                DATE_FORMAT(updated_at, '%Y-%m-%d') AS fallback_lastmod,
                sitemap_changefreq, sitemap_priority
         FROM pages
         WHERE is_redirect = 0
           AND (robots IS NULL OR LOWER(robots) NOT LIKE '%noindex%')
         ORDER BY FIELD(category, 'core', 'specialty', 'location', 'blog', 'other'), id ASC`
      ),
      getSiteSettings().catch(() => ({} as Record<string, string>)),
    ]);

    const [pageRows] = rows;
    const baseUrl = (settings.site_url || "https://khoslastonekidney.com").replace(
      /\/+$/,
      ""
    );
    const excludedSlugs = new Set(
      (settings.sitemap_exclude_slugs || "")
        .split(/[\s,]+/)
        .map((s) => s.trim().replace(/^\/+|\/+$/g, ""))
        .filter(Boolean)
    );

    return pageRows
      .filter((r) => !excludedSlugs.has(r.slug))
      .map((r) => {
        const normalizedUrl =
          r.slug === "index"
            ? `${baseUrl}/`
            : `${baseUrl}/${r.slug}/`;
        return {
          url: normalizedUrl,
          slug: r.slug,
          category: r.category,
          lastmod: r.sitemap_lastmod || r.fallback_lastmod || "",
          changefreq: r.sitemap_changefreq || "weekly",
          priority: String(r.sitemap_priority ?? (r.slug === "index" ? "1.0" : "0.8")),
        };
      });
  });
});

export interface LlmsPageSummary {
  slug: string;
  category: PageData["category"];
  title: string;
  description: string;
}

export const getLlmsPages = cache(async (): Promise<LlmsPageSummary[]> => {
  return cachedQuery("llms_pages", CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const [rows] = await pool.query<PageRow[]>(
      `SELECT slug, category, h1, seo_title, seo_description
       FROM pages
       WHERE is_redirect = 0
         AND (robots IS NULL OR LOWER(robots) NOT LIKE '%noindex%')
       ORDER BY FIELD(category, 'core', 'specialty', 'location', 'other', 'blog'), id DESC`
    );

    return rows.map((r) => ({
      slug: r.slug,
      category: r.category,
      title: (r.h1 || r.seo_title || r.slug).replace(/\s+/g, " ").trim(),
      description: (r.seo_description || "").replace(/\s+/g, " ").trim(),
    }));
  });
});

export async function getRedirectMatch(
  pathname: string
): Promise<{ destination: string; permanent: boolean } | null> {
  return cachedQuery(`redirect:${pathname}`, CONTENT_TTL_MS, async () => {
    const pool = getPool();
    const alt = pathname.endsWith("/") ? pathname.slice(0, -1) || "/" : `${pathname}/`;
    const [rows] = await pool.query<
      Array<RowDataPacket & { destination_path: string; permanent: number }>
    >(
      `SELECT destination_path, permanent FROM redirects WHERE source_path IN (?, ?) LIMIT 1`,
      [pathname, alt]
    );
    if (!rows || rows.length === 0) return null;
    return {
      destination: rows[0].destination_path,
      permanent: Boolean(rows[0].permanent),
    };
  });
}

function renderHspFaqCards(faqs: FaqItem[], startIdx = 0): string {
  return faqs
    .map(
      (f, i) => `
          <div class="hsp-faq-card${startIdx === 0 && i === 0 ? " active" : ""}">
            <button aria-expanded="${startIdx === 0 && i === 0 ? "true" : "false"}" class="hsp-faq-btn" type="button">
              <span>${escapeHtml(f.question)}</span>
              <span aria-hidden="true" class="hsp-faq-sign">+</span>
            </button>
            <div class="hsp-faq-body"><p>${escapeHtml(f.answer)}</p></div>
          </div>`
    )
    .join("");
}

const FAQ_CONTAINER_PATTERNS: Array<{
  regex: RegExp;
  render: (faqs: FaqItem[]) => string;
}> = [
  {
    regex: /(<div class="hsp-faq-2col-row"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) => {
      const mid = Math.ceil(faqs.length / 2);
      const col1 = renderHspFaqCards(faqs.slice(0, mid), 0);
      const col2 = renderHspFaqCards(faqs.slice(mid), mid);
      return `<div class="hsp-faq-col">${col1}</div><div class="hsp-faq-col">${col2}</div>`;
    },
  },
  {
    regex: /(<div class="hsp-faq-grid"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) => renderHspFaqCards(faqs, 0),
  },
  {
    regex: /(<div class="rirs-faq-(?:list|grid)"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <div class="rirs-faq-card${i === 0 ? " active" : ""}">
            <button aria-expanded="${i === 0 ? "true" : "false"}" class="rirs-faq-question-btn" type="button">${i + 1}. ${escapeHtml(f.question)} <i aria-hidden="true" class="fa-solid fa-chevron-down"></i></button>
            <div class="rirs-faq-answer-content">${escapeHtml(f.answer)}</div>
          </div>`
        )
        .join(""),
  },
  {
    regex: /(<div class="pcnl-faq-(?:list|grid)"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <div class="pcnl-faq-card${i === 0 ? " active" : ""}">
            <button aria-expanded="${i === 0 ? "true" : "false"}" class="pcnl-faq-question-btn" type="button">${i + 1}. ${escapeHtml(f.question)} <i aria-hidden="true" class="fa-solid fa-chevron-down"></i></button>
            <div class="pcnl-faq-answer-content">${escapeHtml(f.answer)}</div>
          </div>`
        )
        .join(""),
  },
  {
    regex: /(<div class="gb-faq-(?:list|grid)"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <div class="gb-faq-card${i === 0 ? " active" : ""}">
            <button aria-expanded="${i === 0 ? "true" : "false"}" class="gb-faq-question-btn" type="button">${i + 1}. ${escapeHtml(f.question)} <i aria-hidden="true" class="fa-solid fa-chevron-down"></i></button>
            <div class="gb-faq-answer-content">${escapeHtml(f.answer)}</div>
          </div>`
        )
        .join(""),
  },
  {
    regex: /(<div class="loc-faq-list"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*(?:<\/div>\s*)?<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <details class="loc-faq-item"${i === 0 ? " open" : ""}>
            <summary class="loc-faq-question">${i + 1}. ${escapeHtml(f.question)}</summary>
            <div class="loc-faq-answer">${escapeHtml(f.answer)}</div>
          </details>`
        )
        .join(""),
  },
  {
    regex: /(<div class="lap-uro-faq-list"[^>]*>)(?:(?!<\/section>)[\s\S])*?(<\/div>\s*<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <details class="lap-uro-faq-accordion"${i === 0 ? " open" : ""}>
            <summary class="lap-uro-faq-summary">${i + 1}. ${escapeHtml(f.question)}</summary>
            <div class="lap-uro-faq-body">${escapeHtml(f.answer)}</div>
          </details>`
        )
        .join(""),
  },
];

const INLINE_FAQ_SECTION_RE =
  /<(?:section|div)\b[^>]*class=["'][^"']*(?:hsp-full-faq-section|rirs-faq-section|pcnl-faq-section|gb-faq-section|loc-faq-section|eu-faq-container|ed-faq-container|holep-faq-grid|khs-faq-container|lap-surg-faq-container|lap-uro-faq-list|post-faqs-wrapper|faq-header-title)[^"']*["'][^>]*>|<h[2-5]\b[^>]*>(?:\s*<[^>]+>)*\s*(?:Frequently Asked Questions(?:\s*\(FAQs?\))?|FAQ[’']?s?)\s*(?:<\/[^>]+>\s*)*<\/h[2-5]>|<(?:b|strong)\b[^>]*>\s*(?:Frequently Asked Questions|FAQ[’']?s?)\s*<\/(?:b|strong)>/i;

export function prepareMainHtml(
  page: DbPageRecord,
  faqs: FaqItem[] = []
): { html: string; hasInlineFaqContainer: boolean } {
  let html = page.content.main_html || "";

  // Ensure zero <script>, <style>, or <link> tags ever leak into <body>
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<link\b[^>]*>/gi, "");

  // Normalize internal absolute URLs to relative paths for Next.js SPA navigation & local assets
  html = html.replace(
    /(href|action|src)=["']https?:\/\/(?:www\.)?khoslastonekidney\.com(\/[^"']*)?["']/gi,
    (_match, attr: string, relPath: string | undefined) =>
      `${attr}="${(relPath || "/").trim()}"`
  );

  // Normalize relative ../assets/ and ../uploads/ asset paths and strip accidental newlines inside src
  html = html.replace(
    /src=["']\s*(?:\.\.\/)?(assets|uploads)\/([^"']+)["']/gi,
    (_match, folder: string, rest: string) =>
      `src="/${folder}/${rest.trim().replace(/ /g, "%20")}"`
  );

  // Route legacy PHP inquiry endpoint to Next.js API Route Handler
  html = html.replace(
    /action=["']\/api\/submit-inquiry\.php["']/gi,
    'action="/api/submit-inquiry/"'
  );

  // Relax legacy phone maxlength/pattern so +91 / 0 / spaces / hyphens work cleanly
  html = html.replace(/<input\b([^>]*\bname=["']phone["'][^>]*)>/gi, (_full, attrs: string) => {
    const updated = attrs
      .replace(/\bmaxlength=["']\d+["']/gi, 'maxlength="20"')
      .replace(/\bminlength=["']\d+["']/gi, 'minlength="10"')
      .replace(/\s*\bpattern=["'][^"']*["']/gi, "");
    return `<input${updated}>`;
  });

  // Allow valid 2+ character names (matching API validation)
  html = html.replace(/<input\b([^>]*\bid=["']cName["'][^>]*)>/gi, (_full, attrs: string) =>
    `<input${attrs.replace(/\bminlength=["']3["']/gi, 'minlength="2"')}>`
  );

  // Keep only Morning (9 AM - 2 PM) slot on Book Appointment form (also applies to live DB HTML)
  if (html.includes("bk-slot-options")) {
    html = html.replace(
      /<div\s+class=["']bk-slot-options["'][^>]*>[\s\S]*?<\/div>\s*(?=<\/div>\s*<\/div>)/i,
      `<div class="bk-slot-options"><label class="bk-slot-label"><input checked="" name="time_slot" type="radio" value="Morning (09:00 AM - 02:00 PM)"/><div class="bk-slot-box"><i class="fa-regular fa-sun bk-slot-icon" style="color: #f59e0b;"></i><strong>Morning</strong><span>9 AM - 2 PM</span></div></label></div>`
    );
  }

  // Ensure embedded iframes (e.g. YouTube) send origin referrer (prevents Error 153
  // when upstream Nginx sets Referrer-Policy: same-origin) and avoid empty src="".
  html = html.replace(/<iframe\b([^>]*)>/gi, (_full, attrs: string) => {
    let nextAttrs = attrs.replace(/\bsrc\s*=\s*["']\s*["']/i, 'src="about:blank"');
    if (!/\breferrerpolicy\s*=/i.test(nextAttrs)) {
      nextAttrs = `${nextAttrs} referrerpolicy="strict-origin-when-cross-origin"`;
    }
    return `<iframe${nextAttrs}>`;
  });

  // Map known legacy 404 image references to safe local assets
  for (const [brokenPath, fallback] of Object.entries(LEGACY_404_FALLBACKS)) {
    if (html.includes(brokenPath)) {
      const targetExists = fs.existsSync(
        path.join(process.cwd(), "public", fallback.replace(/^\//, ""))
      );
      if (targetExists) {
        html = html.split(brokenPath).join(fallback);
      }
    }
  }

  // Lazy-load non-critical / below-the-fold images unless already configured
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs: string) => {
    if (
      /\bloading\s*=/i.test(attrs) ||
      /\bfetchpriority\s*=\s*["']high["']/i.test(attrs) ||
      /\bhsp-slide-img\b/i.test(attrs)
    ) {
      return full;
    }
    return `<img loading="lazy"${attrs}>`;
  });

  // Wrap raw tables that do not already sit inside a responsive scroll wrapper
  html = html.replace(
    /(<div[^>]*class=["'][^"']*(?:table-responsive|khosla-table-scroll)[^"']*["'][^>]*>[\s\S]*?<\/div>)|(<table\b[^>]*>[\s\S]*?<\/table>)/gi,
    (match, alreadyWrapped: string | undefined, rawTable: string | undefined) => {
      if (alreadyWrapped) return alreadyWrapped;
      if (rawTable) return `<div class="khosla-table-scroll">${rawTable}</div>`;
      return match;
    }
  );

  // Inject dynamic MySQL FAQs into native FAQ containers if present
  let hasInlineFaqContainer = false;
  if (faqs.length > 0) {
    for (const pat of FAQ_CONTAINER_PATTERNS) {
      if (pat.regex.test(html)) {
        html = html.replace(pat.regex, `$1${pat.render(faqs)}$2`);
        hasInlineFaqContainer = true;
        break;
      }
    }
  }
  if (!hasInlineFaqContainer && INLINE_FAQ_SECTION_RE.test(html)) {
    hasInlineFaqContainer = true;
  }

  return { html, hasInlineFaqContainer };
}
