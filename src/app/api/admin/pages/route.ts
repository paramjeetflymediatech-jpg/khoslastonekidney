import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const category = (searchParams.get("category") || "all").trim();
  const limit = Math.min(Number(searchParams.get("limit") || 40), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const where: string[] = ["is_redirect = 0"];
  const params: Array<string | number> = [];

  if (category && category !== "all") {
    where.push("category = ?");
    params.push(category);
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
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const rawSlug = String(body.slug || "")
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^a-z0-9-_]/g, "-");

    if (!rawSlug) {
      return NextResponse.json(
        { error: "A valid URL slug is required." },
        { status: 400 }
      );
    }

    const category = String(body.category || "blog");
    const validCategories = new Set(["core", "location", "specialty", "blog", "other"]);
    const safeCategory = validCategories.has(category) ? category : "blog";

    const url =
      rawSlug === "index"
        ? "https://khoslastonekidney.com/"
        : `https://khoslastonekidney.com/${rawSlug}/`;

    const mainHtml = String(body.main_html || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");
    const plainText = mainHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;

    const seoTitle = String(body.seo_title || body.h1 || rawSlug);
    const seoDesc = String(body.seo_description || "");
    const seoKeywords = String(body.seo_keywords || "");
    const canonical = String(body.canonical_url || url);
    const robots = String(body.robots || "index, follow");
    const h1 = String(body.h1 || seoTitle);

    const jsonLd = Array.isArray(body.json_ld_schemas) ? body.json_ld_schemas : [];
    const ogJson =
      body.og_json && typeof body.og_json === "object"
        ? body.og_json
        : {
            "og:title": seoTitle,
            "og:description": seoDesc,
            "og:url": canonical,
            "og:type": safeCategory === "blog" ? "article" : "website",
            "og:image": "https://khoslastonekidney.com/assets/images/og-share-preview.png",
          };
    const twitterJson =
      body.twitter_json && typeof body.twitter_json === "object"
        ? body.twitter_json
        : {
            "twitter:card": "summary_large_image",
            "twitter:title": seoTitle,
            "twitter:description": seoDesc,
          };

    const today = new Date().toISOString().slice(0, 10);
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
        JSON.stringify(Array.isArray(body.inline_styles) ? body.inline_styles : []),
        JSON.stringify(Array.isArray(body.extra_css) ? body.extra_css : []),
        today,
        String(body.sitemap_changefreq || "weekly"),
        Number(body.sitemap_priority ?? 0.8),
      ]
    );

    return NextResponse.json({ ok: true, slug: rawSlug, url }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create page";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
