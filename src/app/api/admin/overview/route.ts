import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const pool = getPool();
  const [catRows] = await pool.query<
    Array<RowDataPacket & { category: string; cnt: number }>
  >(
    `SELECT category, COUNT(*) AS cnt FROM pages WHERE is_redirect = 0 GROUP BY category`
  );

  const [seoAuditRows] = await pool.query<
    Array<
      RowDataPacket & {
        missing_title: number;
        missing_desc: number;
        missing_h1: number;
        missing_schema: number;
      }
    >
  >(
    `SELECT
      SUM(CASE WHEN seo_title = '' THEN 1 ELSE 0 END) AS missing_title,
      SUM(CASE WHEN seo_description IS NULL OR seo_description = '' THEN 1 ELSE 0 END) AS missing_desc,
      SUM(CASE WHEN h1 = '' THEN 1 ELSE 0 END) AS missing_h1,
      SUM(CASE WHEN json_ld_schemas IS NULL OR JSON_LENGTH(json_ld_schemas) = 0 THEN 1 ELSE 0 END) AS missing_schema
     FROM pages WHERE is_redirect = 0`
  );

  const [inqRows] = await pool.query<
    Array<RowDataPacket & { total: number; new_count: number }>
  >(
    `SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS new_count
     FROM inquiries`
  );

  const [redirRows] = await pool.query<Array<RowDataPacket & { cnt: number }>>(
    `SELECT COUNT(*) AS cnt FROM redirects`
  );

  const [faqRows] = await pool.query<Array<RowDataPacket & { cnt: number }>>(
    `SELECT COUNT(*) AS cnt FROM faqs WHERE is_active = 1`
  );

  const [recentInquiries] = await pool.query<RowDataPacket[]>(
    `SELECT id, inquiry_ref, form_type, name, phone, city, service, status, created_at
     FROM inquiries ORDER BY created_at DESC LIMIT 30`
  );

  const [sidebarPageRows] = await pool.query<
    Array<
      RowDataPacket & {
        slug: string;
        h1: string;
        seo_title: string;
        category: string;
      }
    >
  >(
    `SELECT slug, h1, seo_title, category
     FROM pages
     WHERE is_redirect = 0
     ORDER BY FIELD(category, 'core', 'specialty', 'location', 'other', 'blog'), id ASC`
  );

  const categories: Record<string, number> = {};
  let totalPages = 0;
  for (const r of catRows) {
    categories[r.category] = Number(r.cnt);
    totalPages += Number(r.cnt);
  }

  const sidebarPages = sidebarPageRows.map((p) => ({
    slug: p.slug,
    label: (p.h1 || p.seo_title || p.slug).trim(),
    category: p.category,
  }));

  return NextResponse.json({
    totalPages,
    categories,
    seoAudit: seoAuditRows[0] || {
      missing_title: 0,
      missing_desc: 0,
      missing_h1: 0,
      missing_schema: 0,
    },
    inquiries: {
      total: Number(inqRows[0]?.total || 0),
      newCount: Number(inqRows[0]?.new_count || 0),
    },
    redirectsCount: Number(redirRows[0]?.cnt || 0),
    faqsCount: Number(faqRows[0]?.cnt || 0),
    recentInquiries,
    sidebarPages,
  });
}
