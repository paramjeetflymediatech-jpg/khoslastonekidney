import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi, requireAdminRole } from "@/lib/admin-auth";
import {
  buildArticleMeta,
  buildBlogMainHtml,
  buildBlogPostingSchema,
  normalizeInnerArticleHtml,
} from "@/lib/blog-template";
import { invalidateContentCache } from "@/lib/cache-store";
import { getSiteSettings, resolveBlogFeaturedImage } from "@/lib/content";
import { getPool } from "@/lib/db";
import {
  isSafeMediaOrImageUrl,
  sanitizeAdminHtml,
  scanContentForSpam,
  validateJsonLdSchemas,
  verifySameOriginRequest,
} from "@/lib/security";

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

  try {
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
      `SELECT id, slug, url, h1, seo_title, seo_description, word_count, article_meta_json, og_json, images_json, updated_at
       FROM pages
       WHERE ${whereSql}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const blogs = rows.map((r) => {
      const meta = parseJsonSafe<Record<string, string>>(r.article_meta_json, {});
      const ogJson = parseJsonSafe<Record<string, string>>(r.og_json, {});
      const images = parseJsonSafe<Array<{ local_path?: string; resolved_url?: string }>>(
        r.images_json,
        []
      );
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
        featured_image: resolveBlogFeaturedImage({ meta, ogJson, images }),
        word_count: r.word_count,
        updated_at: r.updated_at,
      };
    });

    return NextResponse.json({
      total: Number(countRows[0]?.total || 0),
      blogs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load blogs";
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
    const title = String(body.title || "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "Blog title is required." },
        { status: 400 }
      );
    }

    const explicitSlug = String(body.slug || "").trim();
    let rawSlug = (explicitSlug || title)
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, "")
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    if (!rawSlug && !explicitSlug) {
      // Allow non-ASCII blog titles (e.g. Hindi) to auto-generate a safe URL slug
      rawSlug = `blog-${Date.now().toString(36)}`;
    }

    if (!rawSlug) {
      return NextResponse.json(
        { error: "Unable to generate a valid URL slug. Use letters, numbers, or hyphens." },
        { status: 400 }
      );
    }

    const articleHtml = normalizeInnerArticleHtml(
      sanitizeAdminHtml(String(body.article_html || ""), { allowEmbeds: false })
    );

    if (!articleHtml) {
      return NextResponse.json(
        { error: "Blog article content is required." },
        { status: 400 }
      );
    }

    const featuredImage = String(
      body.featured_image || "/assets/images/og-share-preview.webp"
    ).trim();
    if (!isSafeMediaOrImageUrl(featuredImage)) {
      return NextResponse.json(
        { error: "Featured image must be a local path or HTTPS URL." },
        { status: 400 }
      );
    }

    const seoTitle = String(
      body.seo_title || `${title} | Khosla Stone Kidney & Surgical Centre`
    ).trim();
    const plainText = articleHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const seoDescription = String(
      body.seo_description || plainText.slice(0, 160)
    ).trim();

    const spamReason = scanContentForSpam({
      slug: rawSlug,
      title,
      seoTitle,
      seoDescription,
      html: articleHtml,
    });
    if (spamReason) {
      return NextResponse.json({ error: spamReason }, { status: 400 });
    }

    if (typeof body.head_scripts === "string" && body.head_scripts.trim()) {
      const roleError = requireAdminRole(auth.session, "admin");
      if (roleError) return roleError;
    }

    if (body.json_ld_schemas !== undefined) {
      const check = validateJsonLdSchemas(body.json_ld_schemas);
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
    }

    const settings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    const baseUrl = (settings.site_url || "https://khoslastonekidney.com").replace(
      /\/+$/,
      ""
    );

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

    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    const autoReadMin = Math.max(1, Math.ceil(wordCount / 200));
    const readingTime = String(body.reading_time || `${autoReadMin} min read`).trim();

    const url = `${baseUrl}/${rawSlug}/`;
    const seoKeywords = String(body.seo_keywords || "").trim();
    const canonicalUrl = String(body.canonical_url || url).trim();
    const robots = String(body.robots || "index, follow").trim() || "index, follow";
    const headScripts =
      typeof body.head_scripts === "string" && body.head_scripts.trim()
        ? body.head_scripts
        : null;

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
      siteUrl: baseUrl,
    });

    const jsonLd = Array.isArray(body.json_ld_schemas)
      ? body.json_ld_schemas
      : buildBlogPostingSchema({
          url: canonicalUrl,
          title,
          description: seoDescription,
          author,
          publishedDate,
          featuredImage,
          siteUrl: baseUrl,
        });

    const bodyOg =
      body.og_json && typeof body.og_json === "object" && !Array.isArray(body.og_json)
        ? (body.og_json as Record<string, string>)
        : null;
    const customOgImg = bodyOg?.["og:image"]?.trim();
    const effectiveOgImage =
      customOgImg && !customOgImg.endsWith("/og-share-preview.png")
        ? customOgImg
        : articleMeta.featured_image;
    const ogJson = {
      "og:site_name": "Khosla Stone Kidney & Surgical Centre",
      "og:type": "article",
      "og:title": seoTitle,
      "og:description": seoDescription,
      "og:url": canonicalUrl,
      ...(bodyOg || {}),
      "og:image": effectiveOgImage,
    };

    const bodyTwitter =
      body.twitter_json &&
      typeof body.twitter_json === "object" &&
      !Array.isArray(body.twitter_json)
        ? (body.twitter_json as Record<string, string>)
        : null;
    const customTwImg = bodyTwitter?.["twitter:image"]?.trim();
    const twitterJson = {
      "twitter:card": "summary_large_image",
      "twitter:title": seoTitle,
      "twitter:description": seoDescription,
      ...(bodyTwitter || {}),
      "twitter:image":
        customTwImg && !customTwImg.endsWith("/og-share-preview.png")
          ? customTwImg
          : effectiveOgImage,
    };

    const pool = getPool();
    // Inherit blog detail CSS from the latest styled blog post so layout & image styling match seamlessly
    const [tplRows] = await pool.query<Array<RowDataPacket & { inline_styles_json: unknown }>>(
      `SELECT inline_styles_json FROM pages WHERE category = 'blog' AND inline_styles_json IS NOT NULL AND JSON_LENGTH(inline_styles_json) > 0 ORDER BY id DESC LIMIT 1`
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
      ) VALUES (?, ?, ?, 'blog', 0, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?, '[]', '[]', ?, ?, ?, ?, '[]', ?, ?, '[]', '{}', ?, 'weekly', 0.80)`,
      [
        rawSlug,
        url,
        url,
        seoTitle,
        seoDescription,
        seoKeywords,
        canonicalUrl,
        robots,
        JSON.stringify(ogJson),
        JSON.stringify(twitterJson),
        JSON.stringify(jsonLd),
        headScripts,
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

    invalidateContentCache();
    return NextResponse.json({ ok: true, slug: rawSlug, url }, { status: 201 });
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "A blog or page with that URL slug already exists. Choose a different slug." },
        { status: 409 }
      );
    }
    const message = err instanceof Error ? err.message : "Failed to create blog post";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
