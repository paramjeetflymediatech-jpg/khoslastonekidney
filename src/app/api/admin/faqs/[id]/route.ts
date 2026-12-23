import { NextResponse } from "next/server";
import type { ResultSetHeader } from "mysql2";
import { requireAdminApi } from "@/lib/admin-auth";
import { invalidateContentCache } from "@/lib/cache-store";
import { getPool } from "@/lib/db";
import { scanContentForSpam, verifySameOriginRequest } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid FAQ id" }, { status: 400 });
    }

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

    const spamReason = scanContentForSpam({
      slug: typeof body.page_slug === "string" ? body.page_slug : undefined,
      title: typeof body.question === "string" ? body.question : undefined,
      html: typeof body.answer === "string" ? body.answer : undefined,
    });
    if (spamReason) {
      return NextResponse.json({ error: spamReason }, { status: 400 });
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
    const [res] = await pool.execute<ResultSetHeader>(
      `UPDATE faqs SET ${updates.join(", ")} WHERE id = ?`,
      [...params, numericId]
    );

    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
    }

    invalidateContentCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update FAQ";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid FAQ id" }, { status: 400 });
    }

    const pool = getPool();
    const [res] = await pool.execute<ResultSetHeader>(
      `DELETE FROM faqs WHERE id = ?`,
      [numericId]
    );
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "FAQ not found" }, { status: 404 });
    }
    invalidateContentCache();
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete FAQ";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
