import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  buildArticleMeta,
  buildBlogMainHtml,
  buildBlogPostingSchema,
} from "@/lib/blog-template";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

function parseJsonSafe<T>(val: unknown, fallback: T): T {
  if (!val) return fallback;
  if (typeof val === "string") {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 20), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const where = ["category = 'blog'", "is_redirect = 0"];
  const params: Array<string | number> = [];

  if (search) {
    where.push("(slug LIKE ? OR h1 LIKE ? OR seo_title LIKE ?)");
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
    `SELECT id, slug, url, h1, seo_title, seo_description, word_count, article_meta_json, updated_at
     FROM pages
     WHERE ${whereSql}
     ORDER BY id DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const blogs = rows.map((r) => {
    const meta = parseJsonSafe<Record<string, string>>(r.article_meta_json, {});
    return {
      id: r.id,
      slug: r.slug,
      url: r.url,
      title: r.h1 || r.seo_title,
      seo_title: r.seo_title,
      seo_description: r.seo_description || "",
      author: meta.author || "Dr. Rajesh Khosla",
      published_date: meta.published_date || "",
      reading_time: meta.reading_time || "",
      category_badge: meta.category_badge || "Urology Insights",
      featured_image:
        meta.featured_image_local ||
        meta.featured_image ||
        "/assets/images/og-share-preview.png",
      word_count: r.word_count,
      updated_at: r.updated_at,
    };
  });

  return NextResponse.json({
    total: Number(countRows[0]?.total || 0),
    blogs,
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "Blog title is required." },
        { status: 400 }
      );
    }

    const rawSlug = String(body.slug || title)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    if (!rawSlug) {
      return NextResponse.json(
        { error: "Unable to generate a valid slug." },
        { status: 400 }
      );
    }

    const articleHtml = String(body.article_html || "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .trim();

    if (!articleHtml) {
      return NextResponse.json(
        { error: "Blog article content is required." },
        { status: 400 }
      );
    }

    const author = String(body.author || "Dr. Rajesh Khosla").trim();
    const publishedDate = String(
      body.published_date ||
        new Date().toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        })
    ).trim();
    const categoryBadge = String(body.category_badge || "Urology Insights").trim();
    const featuredImage = String(
      body.featured_image || "/assets/images/og-share-preview.png"
    ).trim();

    const plainText = articleHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    const autoReadMin = Math.max(1, Math.ceil(wordCount / 200));
    const readingTime = String(body.reading_time || `${autoReadMin} min read`).trim();

    const url = `https://khoslastonekidney.com/${rawSlug}/`;
    const seoTitle = String(
      body.seo_title || `${title} | Khosla Stone Kidney & Surgical Centre`
    ).trim();
    const seoDescription = String(
      body.seo_description || plainText.slice(0, 160)
    ).trim();
    const seoKeywords = String(body.seo_keywords || "").trim();
    const canonicalUrl = String(body.canonical_url || url).trim();

    const mainHtml = buildBlogMainHtml({
      slug: rawSlug,
      title,
      author,
      publishedDate,
      readingTime,
      categoryBadge,
      featuredImage,
      articleHtml,
    });

    const articleMeta = buildArticleMeta({
      title,
      author,
      publishedDate,
      readingTime,
      categoryBadge,
      featuredImage,
    });

    const jsonLd = buildBlogPostingSchema({
      url: canonicalUrl,
      title,
      description: seoDescription,
      author,
      publishedDate,
      featuredImage,
    });

    const ogJson = {
      "og:site_name": "Khosla Stone Kidney & Surgical Centre",
      "og:type": "article",
      "og:title": seoTitle,
      "og:description": seoDescription,
      "og:url": canonicalUrl,
      "og:image": articleMeta.featured_image,
    };
    const twitterJson = {
      "twitter:card": "summary_large_image",
      "twitter:title": seoTitle,
      "twitter:description": seoDescription,
      "twitter:image": articleMeta.featured_image,
    };

    const pool = getPool();
    // Inherit blog detail CSS from an existing blog post so styling matches seamlessly
    const [tplRows] = await pool.query<Array<RowDataPacket & { inline_styles_json: unknown }>>(
      `SELECT inline_styles_json FROM pages WHERE category = 'blog' AND inline_styles_json IS NOT NULL AND JSON_LENGTH(inline_styles_json) > 0 LIMIT 1`
    );
    const inheritedStyles = tplRows[0]
      ? parseJsonSafe<string[]>(tplRows[0].inline_styles_json, [])
      : [];

    const today = new Date().toISOString().slice(0, 10);
    await pool.execute(
      `INSERT INTO pages (
        slug, url, final_url, category, is_redirect,
        seo_title, seo_description, seo_keywords, canonical_url, robots,
        og_json, twitter_json, other_meta_json, json_ld_schemas, head_scripts,
        h1, headings_json, breadcrumbs_json, word_count, plain_text, main_html,
        inline_styles_json, extra_css_json, article_meta_json, article_html,
        images_json, links_json,
        sitemap_lastmod, sitemap_changefreq, sitemap_priority
      ) VALUES (?, ?, ?, 'blog', 0, ?, ?, ?, ?, 'index, follow', ?, ?, '{}', ?, NULL, ?, '[]', '[]', ?, ?, ?, ?, '[]', ?, ?, '[]', '{}', ?, 'weekly', 0.80)`,
      [
        rawSlug,
        url,
        url,
        seoTitle,
        seoDescription,
        seoKeywords,
        canonicalUrl,
        JSON.stringify(ogJson),
        JSON.stringify(twitterJson),
        JSON.stringify(jsonLd),
        title,
        wordCount,
        plainText,
        mainHtml,
        JSON.stringify(inheritedStyles),
        JSON.stringify(articleMeta),
        articleHtml,
        today,
      ]
    );

    return NextResponse.json({ ok: true, slug: rawSlug, url }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create blog post";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
