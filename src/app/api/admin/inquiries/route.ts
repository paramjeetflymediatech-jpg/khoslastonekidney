import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const status = (searchParams.get("status") || "all").trim();
  const search = (searchParams.get("search") || "").trim();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 20), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const where: string[] = ["1=1"];
  const params: Array<string | number> = [];

  if (status && status !== "all") {
    where.push("status = ?");
    params.push(status);
  }
  if (search) {
    where.push("(name LIKE ? OR phone LIKE ? OR inquiry_ref LIKE ? OR service LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  const whereSql = where.join(" AND ");
  const pool = getPool();

  const [countRows] = await pool.query<Array<RowDataPacket & { total: number }>>(
    `SELECT COUNT(*) AS total FROM inquiries WHERE ${whereSql}`,
    params
  );

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM inquiries WHERE ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return NextResponse.json({
    total: Number(countRows[0]?.total || 0),
    inquiries: rows,
  });
}
