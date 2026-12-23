import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { requireAdminApi, requireAdminRole } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getPool } from "@/lib/db";
import { verifySameOriginRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const pool = getPool();
  const [rows] = await pool.query<
    Array<RowDataPacket & { setting_key: string; setting_value: string }>
  >(`SELECT setting_key, setting_value FROM site_settings ORDER BY setting_key ASC`);

  const settings: Record<string, string> = {};
  for (const r of rows) {
    settings[r.setting_key] = r.setting_value ?? "";
  }
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;
  const roleError = requireAdminRole(auth.session, "admin");
  if (roleError) return roleError;

  const body = (await request.json()) as {
    settings?: Record<string, string>;
  };

  if (!body.settings || typeof body.settings !== "object") {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  const pool = getPool();
  for (const [k, v] of Object.entries(body.settings)) {
    const cleanKey = k.trim().slice(0, 128);
    if (!cleanKey) continue;
    await pool.execute(
      `INSERT INTO site_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [cleanKey, String(v ?? "")]
    );
  }

  invalidateContentCache();
  return NextResponse.json({ ok: true });
}
