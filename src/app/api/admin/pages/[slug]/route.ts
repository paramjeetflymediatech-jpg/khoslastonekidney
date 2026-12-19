import { NextResponse } from "next/server";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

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
      `SELECT * FROM pages WHERE slug = ? LIMIT 1`,
      [slug]
    );

    if (!rows || rows.length === 0) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    return NextResponse.json({ page: rows[0] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load page";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { slug } = await context.params;
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const mainHtml =
      typeof body.main_html === "string"
        ? body.main_html
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
            .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
        : undefined;

    const updates: string[] = [];
    const values: Array<string | number | null> = [];

    const assignStr = (col: string, val: unknown) => {
      if (typeof val === "string") {
        updates.push(`${col} = ?`);
        values.push(val);
      }
    };
    const assignJson = (col: string, val: unknown) => {
      if (val !== undefined) {
        updates.push(`${col} = ?`);
        values.push(typeof val === "string" ? val : JSON.stringify(val));
      }
    };

    if (typeof body.category === "string") {
      const validCategories = new Set(["core", "location", "specialty", "blog", "other"]);
      if (validCategories.has(body.category)) {
        updates.push("category = ?");
        values.push(body.category);
      }
    }

    assignStr("seo_title", body.seo_title);
    assignStr("seo_description", body.seo_description);
    assignStr("seo_keywords", body.seo_keywords);
    assignStr("canonical_url", body.canonical_url);
    assignStr("robots", body.robots);
    assignStr("h1", body.h1);

    if (body.head_scripts !== undefined) {
      const hs = typeof body.head_scripts === "string" ? body.head_scripts.trim() : "";
      updates.push("head_scripts = ?");
      values.push(hs || null);
    }

    assignStr("sitemap_lastmod", body.sitemap_lastmod);
    assignStr("sitemap_changefreq", body.sitemap_changefreq);

    if (body.sitemap_priority !== undefined) {
      const pr = Number(body.sitemap_priority);
      if (Number.isFinite(pr)) {
        updates.push("sitemap_priority = ?");
        values.push(pr);
      }
    }

    if (mainHtml !== undefined) {
      const plainText = mainHtml
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      updates.push("main_html = ?", "plain_text = ?", "word_count = ?");
      values.push(mainHtml, plainText, plainText ? plainText.split(/\s+/).length : 0);
    }

    assignJson("og_json", body.og_json);
    assignJson("twitter_json", body.twitter_json);
    assignJson("json_ld_schemas", body.json_ld_schemas);
    assignJson("inline_styles_json", body.inline_styles_json ?? body.inline_styles);
    assignJson("extra_css_json", body.extra_css_json ?? body.extra_css);

    if (updates.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    const pool = getPool();
    const [res] = await pool.execute<ResultSetHeader>(
      `UPDATE pages SET ${updates.join(", ")} WHERE slug = ?`,
      [...values, slug]
    );

    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }

    invalidateContentCache();
    return NextResponse.json({ ok: true, slug });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update page";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { slug } = await context.params;
    if (slug === "index" || slug === "blog") {
      return NextResponse.json(
        { error: "Core homepage and blog hub routes cannot be deleted." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const [res] = await pool.execute<ResultSetHeader>(
      `DELETE FROM pages WHERE slug = ?`,
      [slug]
    );
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Page not found" }, { status: 404 });
    }
    invalidateContentCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete page";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
