import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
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

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { slug } = await context.params;
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM pages WHERE slug = ? AND category = 'blog' LIMIT 1`,
      [slug]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
    }

    const row = rows[0];
    const meta = parseJsonSafe<Record<string, string>>(row.article_meta_json, {});
    const ogJson = parseJsonSafe<Record<string, string>>(row.og_json, {});
    const images = parseJsonSafe<Array<{ local_path?: string; resolved_url?: string }>>(
      row.images_json,
      []
    );
    const twitterJson = parseJsonSafe<Record<string, string>>(row.twitter_json, {});
    const jsonLd = parseJsonSafe<Array<Record<string, unknown>>>(
      row.json_ld_schemas,
      []
    );

    return NextResponse.json({
      blog: {
        slug: row.slug,
        url: row.url,
        title: row.h1 || row.seo_title,
        seo_title: row.seo_title || "",
        seo_description: row.seo_description || "",
        seo_keywords: row.seo_keywords || "",
        canonical_url: row.canonical_url || row.url,
        robots: row.robots || "index, follow",
        head_scripts: row.head_scripts || "",
        author: meta.author || "Dr. Rajesh Khosla",
        published_date: meta.published_date || "",
        reading_time: meta.reading_time || "",
        category_badge: meta.category_badge || "Urology Insights",
        featured_image: resolveBlogFeaturedImage({ meta, ogJson, images }),
        og_json: ogJson,
        twitter_json: twitterJson,
        json_ld_schemas: jsonLd,
        sitemap_lastmod: row.sitemap_lastmod || new Date().toISOString().slice(0, 10),
        sitemap_changefreq: row.sitemap_changefreq || "weekly",
        sitemap_priority: String(row.sitemap_priority ?? "0.8"),
        article_html: normalizeInnerArticleHtml(
          row.article_html || row.main_html || ""
        ),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load blog post";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { slug } = await context.params;
    const pool = getPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM pages WHERE slug = ? AND category = 'blog' LIMIT 1`,
      [slug]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
    }
    const existing = rows[0];
    const existingMeta = parseJsonSafe<Record<string, string>>(
      existing.article_meta_json,
      {}
    );

    const body = (await request.json()) as Record<string, unknown>;
    const title = String(body.title || existing.h1 || "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "Blog title is required." },
        { status: 400 }
      );
    }

    const author = String(
      body.author || existingMeta.author || "Dr. Rajesh Khosla"
    ).trim();
    const publishedDate = String(
      body.published_date || existingMeta.published_date || ""
    ).trim();
    const categoryBadge = String(
      body.category_badge || existingMeta.category_badge || "Urology Insights"
    ).trim();
    const existingOgJson = parseJsonSafe<Record<string, string>>(existing.og_json, {});
    const existingImages = parseJsonSafe<Array<{ local_path?: string; resolved_url?: string }>>(
      existing.images_json,
      []
    );
    const featuredImage = String(
      body.featured_image ||
        resolveBlogFeaturedImage({
          meta: existingMeta,
          ogJson: existingOgJson,
          images: existingImages,
        })
    ).trim();
    if (!isSafeMediaOrImageUrl(featuredImage)) {
      return NextResponse.json(
        { error: "Featured image must be a local path or HTTPS URL." },
        { status: 400 }
      );
    }

    const articleHtml = normalizeInnerArticleHtml(
      sanitizeAdminHtml(String(body.article_html ?? existing.article_html ?? ""), {
        allowEmbeds: false,
      })
    );

    if (!articleHtml) {
      return NextResponse.json(
        { error: "Blog article content is required." },
        { status: 400 }
      );
    }

    const seoTitle = String(body.seo_title || existing.seo_title || title).trim();
    const seoDescription = String(
      body.seo_description ?? existing.seo_description ?? ""
    ).trim();

    const spamReason = scanContentForSpam({
      slug,
      title,
      seoTitle,
      seoDescription,
      html: articleHtml,
    });
    if (spamReason) {
      return NextResponse.json({ error: spamReason }, { status: 400 });
    }

    if (body.head_scripts !== undefined && String(body.head_scripts || "").trim() !== String(existing.head_scripts || "").trim()) {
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

    const plainText = articleHtml
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : existing.word_count;
    const readingTime = String(
      body.reading_time ||
        existingMeta.reading_time ||
        `${Math.max(1, Math.ceil(wordCount / 200))} min read`
    ).trim();

    const seoKeywords = String(
      body.seo_keywords ?? existing.seo_keywords ?? ""
    ).trim();
    const canonicalUrl = String(
      body.canonical_url || existing.canonical_url || existing.url || `${baseUrl}/${slug}/`
    ).trim();
    const robots =
      String(body.robots ?? existing.robots ?? "index, follow").trim() ||
      "index, follow";
    const headScripts =
      body.head_scripts !== undefined
        ? String(body.head_scripts || "").trim() || null
        : existing.head_scripts;

    const mainHtml = buildBlogMainHtml({
      slug,
      title,
      author,
      publishedDate,
      readingTime,
      categoryBadge,
      featuredImage,
      articleHtml,
      existingMainHtml: existing.main_html,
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
      : (() => {
          const existingSchemas = parseJsonSafe<Array<Record<string, unknown>>>(
            existing.json_ld_schemas,
            []
          );
          const nonBlogSchemas = existingSchemas.filter(
            (s) => s?.["@type"] !== "BlogPosting" && s?.["@type"] !== "Article"
          );
          return [
            ...nonBlogSchemas,
            ...buildBlogPostingSchema({
              url: canonicalUrl,
              title,
              description: seoDescription,
              author,
              publishedDate,
              featuredImage,
              siteUrl: baseUrl,
            }),
          ];
        })();

    const existingOg = parseJsonSafe<Record<string, string>>(existing.og_json, {});
    const bodyOg =
      body.og_json && typeof body.og_json === "object" && !Array.isArray(body.og_json)
        ? (body.og_json as Record<string, string>)
        : null;
    const ogJson = bodyOg
      ? {
          ...bodyOg,
          "og:title": bodyOg["og:title"] || seoTitle,
          "og:description": bodyOg["og:description"] ?? seoDescription,
          "og:url": bodyOg["og:url"] || canonicalUrl,
          "og:image": bodyOg["og:image"] || articleMeta.featured_image,
        }
      : {
          ...existingOg,
          "og:title": seoTitle,
          "og:description": seoDescription,
          "og:url": canonicalUrl,
          "og:image": articleMeta.featured_image,
        };

    const existingTwitter = parseJsonSafe<Record<string, string>>(
      existing.twitter_json,
      {}
    );
    const bodyTwitter =
      body.twitter_json &&
      typeof body.twitter_json === "object" &&
      !Array.isArray(body.twitter_json)
        ? (body.twitter_json as Record<string, string>)
        : null;
    const twitterJson = bodyTwitter
      ? {
          ...bodyTwitter,
          "twitter:card": bodyTwitter["twitter:card"] || "summary_large_image",
          "twitter:title": bodyTwitter["twitter:title"] || seoTitle,
          "twitter:description":
            bodyTwitter["twitter:description"] ?? seoDescription,
          "twitter:image": bodyTwitter["twitter:image"] || ogJson["og:image"],
        }
      : {
          ...existingTwitter,
          "twitter:card": existingTwitter["twitter:card"] || "summary_large_image",
          "twitter:title": seoTitle,
          "twitter:description": seoDescription,
          "twitter:image": ogJson["og:image"] || articleMeta.featured_image,
        };

    const sitemapLastmod = String(
      body.sitemap_lastmod || new Date().toISOString().slice(0, 10)
    ).trim();
    const sitemapChangefreq = String(
      body.sitemap_changefreq || existing.sitemap_changefreq || "weekly"
    ).trim();
    const parsedPriority = Number(
      body.sitemap_priority ?? existing.sitemap_priority ?? 0.8
    );
    const sitemapPriority = Number.isFinite(parsedPriority) ? parsedPriority : 0.8;

    await pool.execute(
      `UPDATE pages
       SET h1 = ?, seo_title = ?, seo_description = ?, seo_keywords = ?, canonical_url = ?,
           robots = ?, head_scripts = ?, og_json = ?, twitter_json = ?, json_ld_schemas = ?,
           word_count = ?, plain_text = ?, main_html = ?, article_meta_json = ?, article_html = ?,
           sitemap_lastmod = ?, sitemap_changefreq = ?, sitemap_priority = ?
       WHERE slug = ? AND category = 'blog'`,
      [
        title,
        seoTitle,
        seoDescription,
        seoKeywords,
        canonicalUrl,
        robots,
        headScripts,
        JSON.stringify(ogJson),
        JSON.stringify(twitterJson),
        JSON.stringify(jsonLd),
        wordCount,
        plainText,
        mainHtml,
        JSON.stringify(articleMeta),
        articleHtml,
        sitemapLastmod,
        sitemapChangefreq,
        sitemapPriority,
        slug,
      ]
    );

    invalidateContentCache();
    return NextResponse.json({ ok: true, slug });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update blog post";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { slug } = await context.params;
    const pool = getPool();
    const [res] = await pool.execute<ResultSetHeader>(
      `DELETE FROM pages WHERE slug = ? AND category = 'blog'`,
      [slug]
    );
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
    }
    invalidateContentCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete blog post";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
