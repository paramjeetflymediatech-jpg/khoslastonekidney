import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set(["new", "contacted", "scheduled", "closed"]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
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
    [...params, Number(id)]
  );
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const pool = getPool();
  await pool.execute(`DELETE FROM inquiries WHERE id = ?`, [Number(id)]);
  return NextResponse.json({ ok: true });
}
