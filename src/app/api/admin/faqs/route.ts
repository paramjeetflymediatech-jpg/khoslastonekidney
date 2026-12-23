import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getPool } from "@/lib/db";
import { scanContentForSpam, verifySameOriginRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const pageSlug = (searchParams.get("page_slug") || "all").trim();
  const search = (searchParams.get("search") || "").trim();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 20), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const where: string[] = ["1=1"];
  const params: Array<string | number> = [];

  if (pageSlug && pageSlug !== "all") {
    where.push("page_slug = ?");
    params.push(pageSlug);
  }
  if (search) {
    where.push("(question LIKE ? OR answer LIKE ? OR page_slug LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }

  const whereSql = where.join(" AND ");
  const pool = getPool();

  const [countRows] = await pool.query<Array<RowDataPacket & { total: number }>>(
    `SELECT COUNT(*) AS total FROM faqs WHERE ${whereSql}`,
    params
  );

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM faqs WHERE ${whereSql} ORDER BY page_slug ASC, sort_order ASC, id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [slugRows] = await pool.query<
    Array<RowDataPacket & { slug: string; category: string }>
  >(
    `SELECT slug, category FROM pages WHERE is_redirect = 0 ORDER BY FIELD(category, 'core', 'specialty', 'location', 'blog', 'other'), slug ASC`
  );

  return NextResponse.json({
    total: Number(countRows[0]?.total || 0),
    faqs: rows,
    availableSlugs: ["global", ...slugRows.map((s) => s.slug)],
  });
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const body = (await request.json()) as {
      page_slug?: string;
      question?: string;
      answer?: string;
      sort_order?: number;
      is_active?: boolean;
    };

    const pageSlug = (body.page_slug || "index").trim();
    const question = (body.question || "").trim();
    const answer = (body.answer || "").trim();
    const sortOrder = Number.isFinite(Number(body.sort_order))
      ? Number(body.sort_order)
      : 0;
    const isActive = body.is_active === false ? 0 : 1;

    if (!question || !answer) {
      return NextResponse.json(
        { error: "Both question and answer are required." },
        { status: 400 }
      );
    }

    const spamReason = scanContentForSpam({
      slug: pageSlug,
      title: question,
      html: answer,
    });
    if (spamReason) {
      return NextResponse.json({ error: spamReason }, { status: 400 });
    }

    const pool = getPool();
    const [res] = await pool.execute(
      `INSERT INTO faqs (page_slug, question, answer, sort_order, is_active) VALUES (?, ?, ?, ?, ?)`,
      [pageSlug, question, answer, sortOrder, isActive]
    );

    invalidateContentCache();
    return NextResponse.json(
      { ok: true, id: Number((res as { insertId?: number }).insertId || 0) },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create FAQ";
    invalidateContentCache();
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
