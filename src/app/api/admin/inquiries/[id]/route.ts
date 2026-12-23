import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";
import { verifySameOriginRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set(["new", "contacted", "scheduled", "closed"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid inquiry id" }, { status: 400 });
  }
  const body = (await request.json()) as {
    status?: string;
    admin_notes?: string;
  };

  const updates: string[] = [];
  const params: Array<string | number> = [];

  if (body.status && VALID_STATUSES.has(body.status)) {
    updates.push("status = ?");
    params.push(body.status);
  }
  if (typeof body.admin_notes === "string") {
    updates.push("admin_notes = ?");
    params.push(body.admin_notes);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const pool = getPool();
  await pool.execute(
    `UPDATE inquiries SET ${updates.join(", ")} WHERE id = ?`,
    [...params, numericId]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return NextResponse.json({ error: "Invalid inquiry id" }, { status: 400 });
  }
  const pool = getPool();
  await pool.execute(`DELETE FROM inquiries WHERE id = ?`, [numericId]);
  return NextResponse.json({ ok: true });
}
