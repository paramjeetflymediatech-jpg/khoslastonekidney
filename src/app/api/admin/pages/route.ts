import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi, requireAdminRole } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getSiteSettings } from "@/lib/content";
import { getPool } from "@/lib/db";
import {
  sanitizeAdminHtml,
  scanContentForSpam,
  validateJsonLdSchemas,
  verifySameOriginRequest,
} from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const category = (searchParams.get("category") || "all").trim();
    const seoIssue = (searchParams.get("seo_issue") || "all").trim();
    const limit = Math.min(Math.max(Number(searchParams.get("limit") || 40), 1), 100);
    const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

    const where: string[] = ["is_redirect = 0"];
    const params: Array<string | number> = [];

    if (category && category !== "all") {
      where.push("category = ?");
      params.push(category);
    }
    if (seoIssue === "missing_title") {
      where.push("(seo_title IS NULL OR seo_title = '')");
    } else if (seoIssue === "missing_desc") {
      where.push("(seo_description IS NULL OR seo_description = '')");
    } else if (seoIssue === "missing_h1") {
      where.push("(h1 IS NULL OR h1 = '')");
    } else if (seoIssue === "missing_schema") {
      where.push("(json_ld_schemas IS NULL OR JSON_LENGTH(json_ld_schemas) = 0)");
    }
    if (search) {
      where.push("(slug LIKE ? OR seo_title LIKE ? OR h1 LIKE ?)");
      const like = `%${search}%`;
      params.push(like, like, like);
    }

    const whereSql = where.join(" AND ");
    const pool = getPool();

    const [countRows] = await pool.query<Array<RowDataPacket & { total: number }>>(
      `SELECT COUNT(*) AS total FROM pages WHERE ${whereSql}`,
      params
    );

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, slug, url, category, seo_title, seo_description, canonical_url, h1, word_count,
              JSON_LENGTH(COALESCE(json_ld_schemas, JSON_ARRAY())) AS schema_count,
              sitemap_priority, updated_at
       FROM pages
       WHERE ${whereSql}
       ORDER BY FIELD(category, 'core', 'specialty', 'location', 'blog', 'other'), id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return NextResponse.json({
      total: Number(countRows[0]?.total || 0),
      pages: rows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load pages";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawSlug = String(body.slug || "")
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^a-z0-9-_]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    if (!rawSlug) {
      return NextResponse.json(
        { error: "A valid URL slug is required (letters, numbers, or hyphens)." },
        { status: 400 }
      );
    }

    const settings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    const baseUrl = (settings.site_url || "https://khoslastonekidney.com").replace(
      /\/+$/,
      ""
    );

    const category = String(body.category || "blog");
    const validCategories = new Set(["core", "location", "specialty", "blog", "other"]);
    const safeCategory = validCategories.has(category) ? category : "blog";

    const url =
      rawSlug === "index" ? `${baseUrl}/` : `${baseUrl}/${rawSlug}/`;

    const mainHtml = sanitizeAdminHtml(String(body.main_html || ""), {
      allowEmbeds: safeCategory !== "blog",
    });
    const plainText = mainHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;

    const seoTitle = String(body.seo_title || body.h1 || rawSlug).trim();
    const seoDesc = String(body.seo_description || "").trim();
    const seoKeywords = String(body.seo_keywords || "").trim();
    const canonical = String(body.canonical_url || url).trim();
    const robots = String(body.robots || "index, follow").trim() || "index, follow";
    const h1 = String(body.h1 || seoTitle).trim();

    const spamReason = scanContentForSpam({
      slug: rawSlug,
      title: h1,
      seoTitle,
      seoDescription: seoDesc,
      html: mainHtml,
    });
    if (spamReason) {
      return NextResponse.json({ error: spamReason }, { status: 400 });
    }

    if (typeof body.head_scripts === "string" && body.head_scripts.trim()) {
      const roleError = requireAdminRole(auth.session, "admin");
      if (roleError) return roleError;
    }

    let jsonLd: Array<Record<string, unknown>> = [];
    if (body.json_ld_schemas !== undefined) {
      const check = validateJsonLdSchemas(body.json_ld_schemas);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      jsonLd = check.normalized;
    }
    const ogJson =
      body.og_json && typeof body.og_json === "object"
        ? body.og_json
        : {
            "og:title": seoTitle,
            "og:description": seoDesc,
            "og:url": canonical,
            "og:type": safeCategory === "blog" ? "article" : "website",
            "og:image": `${baseUrl}/assets/images/og-share-preview.webp`,
          };
    const twitterJson =
      body.twitter_json && typeof body.twitter_json === "object"
        ? body.twitter_json
        : {
            "twitter:card": "summary_large_image",
            "twitter:title": seoTitle,
            "twitter:description": seoDesc,
          };

    const inlineStyles = Array.isArray(body.inline_styles)
      ? body.inline_styles
      : Array.isArray(body.inline_styles_json)
      ? body.inline_styles_json
      : [];
    const extraCss = Array.isArray(body.extra_css)
      ? body.extra_css
      : Array.isArray(body.extra_css_json)
      ? body.extra_css_json
      : [];

    const today = new Date().toISOString().slice(0, 10);
    const parsedPriority = Number(body.sitemap_priority ?? 0.8);
    const safePriority = Number.isFinite(parsedPriority) ? parsedPriority : 0.8;

    const pool = getPool();
    await pool.execute(
      `INSERT INTO pages (
        slug, url, final_url, category, is_redirect,
        seo_title, seo_description, seo_keywords, canonical_url, robots,
        og_json, twitter_json, other_meta_json, json_ld_schemas, head_scripts,
        h1, headings_json, breadcrumbs_json, word_count, plain_text, main_html,
        inline_styles_json, extra_css_json,
        sitemap_lastmod, sitemap_changefreq, sitemap_priority
      ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?, '[]', '[]', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        rawSlug,
        url,
        url,
        safeCategory,
        seoTitle,
        seoDesc,
        seoKeywords,
        canonical,
        robots,
        JSON.stringify(ogJson),
        JSON.stringify(twitterJson),
        JSON.stringify(jsonLd),
        body.head_scripts ? String(body.head_scripts) : null,
        h1,
        wordCount,
        plainText,
        mainHtml,
        JSON.stringify(inlineStyles),
        JSON.stringify(extraCss),
        String(body.sitemap_lastmod || today),
        String(body.sitemap_changefreq || "weekly"),
        safePriority,
      ]
    );

    invalidateContentCache();
    return NextResponse.json({ ok: true, slug: rawSlug, url }, { status: 201 });
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "A page or blog with that URL slug already exists. Choose a different slug." },
        { status: 409 }
      );
    }
    const message = err instanceof Error ? err.message : "Failed to create page";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
