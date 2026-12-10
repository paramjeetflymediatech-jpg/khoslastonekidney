import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const body = (await request.json()) as {
    page_slug?: string;
    question?: string;
    answer?: string;
    sort_order?: number;
    is_active?: boolean | number;
  };

  const updates: string[] = [];
  const params: Array<string | number> = [];

  if (typeof body.page_slug === "string" && body.page_slug.trim()) {
    updates.push("page_slug = ?");
    params.push(body.page_slug.trim());
  }
  if (typeof body.question === "string" && body.question.trim()) {
    updates.push("question = ?");
    params.push(body.question.trim());
  }
  if (typeof body.answer === "string" && body.answer.trim()) {
    updates.push("answer = ?");
    params.push(body.answer.trim());
  }
  if (body.sort_order !== undefined && Number.isFinite(Number(body.sort_order))) {
    updates.push("sort_order = ?");
    params.push(Number(body.sort_order));
  }
  if (body.is_active !== undefined) {
    updates.push("is_active = ?");
    params.push(body.is_active ? 1 : 0);
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const pool = getPool();
  await pool.execute(
    `UPDATE faqs SET ${updates.join(", ")} WHERE id = ?`,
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
  await pool.execute(`DELETE FROM faqs WHERE id = ?`, [Number(id)]);
  return NextResponse.json({ ok: true });
}
