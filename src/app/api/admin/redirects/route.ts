import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi, requireAdminRole } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getPool } from "@/lib/db";
import {
  isSafeInternalRedirectPath,
  verifySameOriginRequest,
} from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const pool = getPool();
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT * FROM redirects ORDER BY id DESC`
  );
  return NextResponse.json({ redirects: rows });
}

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;
  const roleError = requireAdminRole(auth.session, "admin");
  if (roleError) return roleError;

  const body = (await request.json()) as {
    source_path?: string;
    destination_path?: string;
    permanent?: boolean;
  };

  const source = (body.source_path || "").trim();
  const dest = (body.destination_path || "").trim();
  if (!isSafeInternalRedirectPath(source) || !isSafeInternalRedirectPath(dest)) {
    return NextResponse.json(
      { error: "Both source and destination must be safe internal paths starting with / (not //)." },
      { status: 400 }
    );
  }

  const pool = getPool();
  await pool.execute(
    `INSERT INTO redirects (source_path, destination_path, permanent)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       destination_path = VALUES(destination_path),
       permanent = VALUES(permanent)`,
    [source, dest, body.permanent === false ? 0 : 1]
  );

  invalidateContentCache();
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;
  const roleError = requireAdminRole(auth.session, "admin");
  if (roleError) return roleError;

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id) {
    return NextResponse.json({ error: "Missing redirect id" }, { status: 400 });
  }
  const pool = getPool();
  await pool.execute(`DELETE FROM redirects WHERE id = ?`, [id]);
  invalidateContentCache();
  return NextResponse.json({ ok: true });
}
