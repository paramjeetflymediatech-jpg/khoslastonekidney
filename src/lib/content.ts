import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import type {
  ArticleMeta,
  BlogSummaryItem,
  FaqItem,
  PageData,
  SitemapEntry,
} from "@/types/site";

const LEGACY_404_FALLBACKS: Record<string, string> = {
  "/assets/images/blog/Kidney-Stone.png": "/assets/images/og-share-preview.png",
  "/assets/images/general/banner-urology.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/about-us-1.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/about-us-2-2.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/our-team..rajesh-khosla.jpg":
    "/assets/images/doctors/dr-rajesh-khosla.webp",
  "/wp-content/uploads/2022/06/virtual-tour3.jpg":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour8.jpg":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour11.avif":
    "/assets/images/vitrual-tour/virtual-tour1.webp",
};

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
  const clean = pathname.split("?")[0].split("#")[0].replace(/^\/+|\/+$/g, "");
  if (!clean) return "index";
  return clean.replace(/\//g, "__");
}

function rowToPage(row: PageRow): DbPageRecord {
  const extraCss = parseJsonField<string[]>(row.extra_css_json, []);
  const inlineStyles = parseJsonField<string[]>(row.inline_styles_json, []);
  const jsonLd = parseJsonField<Array<Record<string, unknown>>>(
    row.json_ld_schemas,
    []
  );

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

export const getPageBySlug = cache(
  async (slug: string): Promise<DbPageRecord | null> => {
    const pool = getPool();
    const [rows] = await pool.query<PageRow[]>(
      `SELECT * FROM pages WHERE slug = ? AND is_redirect = 0 LIMIT 1`,
      [slug]
    );
    if (!rows || rows.length === 0) return null;
    return rowToPage(rows[0]);
  }
);

export const getPageFaqs = cache(async (slug: string): Promise<FaqItem[]> => {
  const pool = getPool();
  const [rows] = await pool.query<FaqRow[]>(
    `SELECT id, page_slug, question, answer, sort_order, is_active
     FROM faqs
     WHERE is_active = 1 AND (page_slug = ? OR (page_slug = 'global' AND ? != 'blog'))
     ORDER BY CASE WHEN page_slug = ? THEN 0 ELSE 1 END, sort_order ASC, id ASC`,
    [slug, slug, slug]
  );
  return rows;
});

export function mergeDynamicFaqSchema(
  schemas: Array<Record<string, unknown>>,
  faqs: FaqItem[]
): Array<Record<string, unknown>> {
  if (!faqs || faqs.length === 0) return schemas;
  const filtered = schemas.filter((s) => s?.["@type"] !== "FAQPage");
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

export const getBlogsCount = cache(async (): Promise<number> => {
  const pool = getPool();
  const [rows] = await pool.query<Array<RowDataPacket & { total: number }>>(
    `SELECT COUNT(*) AS total FROM pages WHERE category = 'blog' AND is_redirect = 0`
  );
  return Number(rows[0]?.total || 0);
});

export const getBlogsSummary = cache(async (): Promise<BlogSummaryItem[]> => {
  const pool = getPool();
  const [rows] = await pool.query<PageRow[]>(
    `SELECT slug, url, h1, seo_title, seo_description, word_count, article_meta_json, images_json, updated_at
     FROM pages
     WHERE category = 'blog' AND is_redirect = 0
     ORDER BY id DESC`
  );
  return rows.map((row) => {
    const meta = parseJsonField<ArticleMeta>(row.article_meta_json, {});
    const imgs = parseJsonField<Array<{ local_path?: string; resolved_url?: string }>>(
      row.images_json,
      []
    );
    const fallbackLocal =
      meta.featured_image_local ||
      imgs.find((i) => i.local_path && !i.local_path.includes("logo"))?.local_path ||
      "/assets/images/og-share-preview.png";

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

export const getSitemapEntries = cache(async (): Promise<SitemapEntry[]> => {
  const pool = getPool();
  const [rows] = await pool.query<PageRow[]>(
    `SELECT url, slug, category, sitemap_lastmod, sitemap_changefreq, sitemap_priority
     FROM pages
     WHERE is_redirect = 0 AND sitemap_lastmod IS NOT NULL
     ORDER BY id ASC`
  );
  return rows.map((r) => ({
    url: r.url,
    slug: r.slug,
    category: r.category,
    lastmod: r.sitemap_lastmod || "",
    changefreq: r.sitemap_changefreq || "weekly",
    priority: String(r.sitemap_priority ?? "0.8"),
  }));
});

export async function getRedirectMatch(
  pathname: string
): Promise<{ destination: string; permanent: boolean } | null> {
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
}

const FAQ_CONTAINER_PATTERNS: Array<{
  regex: RegExp;
  render: (faqs: FaqItem[]) => string;
}> = [
  {
    regex: /(<div class="hsp-faq-grid"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
    render: (faqs) =>
      faqs
        .map(
          (f, i) => `
          <div class="hsp-faq-card${i === 0 ? " active" : ""}">
            <button aria-expanded="${i === 0 ? "true" : "false"}" class="hsp-faq-btn" type="button">
              <span>${escapeHtml(f.question)}</span>
              <span aria-hidden="true" class="hsp-faq-sign">+</span>
            </button>
            <div class="hsp-faq-body"><p>${escapeHtml(f.answer)}</p></div>
          </div>`
        )
        .join(""),
  },
  {
    regex: /(<div class="rirs-faq-grid"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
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
    regex: /(<div class="pcnl-faq-grid"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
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
    regex: /(<div class="gb-faq-grid"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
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
    regex: /(<div class="loc-faq-list"[^>]*>)[\s\S]*?(<\/div>\s*<\/div>\s*<\/section>)/i,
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
];

export function prepareMainHtml(
  page: DbPageRecord,
  faqs: FaqItem[] = []
): { html: string; hasInlineFaqContainer: boolean } {
  let html = page.content.main_html || "";

  // Ensure zero <script>, <style>, or <link> tags ever leak into <body>
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  html = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
  html = html.replace(/<link\b[^>]*>/gi, "");

  // Normalize internal absolute URLs to relative paths for Next.js SPA navigation
  html = html.replace(
    /(href|action)=["']https?:\/\/(?:www\.)?khoslastonekidney\.com(\/[^"']*)?["']/gi,
    (_match, attr: string, relPath: string | undefined) =>
      `${attr}="${relPath || "/"}"`
  );

  // Route legacy PHP inquiry endpoint to Next.js API Route Handler
  html = html.replace(
    /action=["']\/api\/submit-inquiry\.php["']/gi,
    'action="/api/submit-inquiry/"'
  );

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

  return { html, hasInlineFaqContainer };
}
