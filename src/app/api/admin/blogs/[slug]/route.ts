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

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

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

  return NextResponse.json({
    blog: {
      slug: row.slug,
      url: row.url,
      title: row.h1 || row.seo_title,
      seo_title: row.seo_title || "",
      seo_description: row.seo_description || "",
      seo_keywords: row.seo_keywords || "",
      canonical_url: row.canonical_url || row.url,
      author: meta.author || "Dr. Rajesh Khosla",
      published_date: meta.published_date || "",
      reading_time: meta.reading_time || "",
      category_badge: meta.category_badge || "Urology Insights",
      featured_image:
        meta.featured_image_local ||
        meta.featured_image ||
        "/assets/images/og-share-preview.png",
      article_html: row.article_html || row.main_html || "",
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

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
  const author = String(body.author || existingMeta.author || "Dr. Rajesh Khosla").trim();
  const publishedDate = String(
    body.published_date || existingMeta.published_date || ""
  ).trim();
  const categoryBadge = String(
    body.category_badge || existingMeta.category_badge || "Urology Insights"
  ).trim();
  const featuredImage = String(
    body.featured_image ||
      existingMeta.featured_image_local ||
      "/assets/images/og-share-preview.png"
  ).trim();

  const articleHtml = String(body.article_html ?? existing.article_html ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .trim();

  const plainText = articleHtml.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : existing.word_count;
  const readingTime = String(
    body.reading_time ||
      existingMeta.reading_time ||
      `${Math.max(1, Math.ceil(wordCount / 200))} min read`
  ).trim();

  const seoTitle = String(body.seo_title || existing.seo_title || title).trim();
  const seoDescription = String(
    body.seo_description ?? existing.seo_description ?? ""
  ).trim();
  const seoKeywords = String(body.seo_keywords ?? existing.seo_keywords ?? "").trim();
  const canonicalUrl = String(
    body.canonical_url || existing.canonical_url || existing.url
  ).trim();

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
  });

  const existingSchemas = parseJsonSafe<Array<Record<string, unknown>>>(
    existing.json_ld_schemas,
    []
  );
  const nonBlogSchemas = existingSchemas.filter(
    (s) => s?.["@type"] !== "BlogPosting" && s?.["@type"] !== "Article"
  );
  const jsonLd = [
    ...nonBlogSchemas,
    ...buildBlogPostingSchema({
      url: canonicalUrl,
      title,
      description: seoDescription,
      author,
      publishedDate,
      featuredImage,
    }),
  ];

  const existingOg = parseJsonSafe<Record<string, string>>(existing.og_json, {});
  const ogJson = {
    ...existingOg,
    "og:title": seoTitle,
    "og:description": seoDescription,
    "og:url": canonicalUrl,
    "og:image": articleMeta.featured_image,
  };

  await pool.execute(
    `UPDATE pages
     SET h1 = ?, seo_title = ?, seo_description = ?, seo_keywords = ?, canonical_url = ?,
         og_json = ?, json_ld_schemas = ?, word_count = ?, plain_text = ?,
         main_html = ?, article_meta_json = ?, article_html = ?,
         sitemap_lastmod = ?
     WHERE slug = ?`,
    [
      title,
      seoTitle,
      seoDescription,
      seoKeywords,
      canonicalUrl,
      JSON.stringify(ogJson),
      JSON.stringify(jsonLd),
      wordCount,
      plainText,
      mainHtml,
      JSON.stringify(articleMeta),
      articleHtml,
      new Date().toISOString().slice(0, 10),
      slug,
    ]
  );

  return NextResponse.json({ ok: true, slug });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { slug } = await context.params;
  const pool = getPool();
  await pool.execute(`DELETE FROM pages WHERE slug = ? AND category = 'blog'`, [
    slug,
  ]);
  return NextResponse.json({ ok: true });
}
