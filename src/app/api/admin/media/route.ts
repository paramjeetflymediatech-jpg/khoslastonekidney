import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 24), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const baseDir = path.join(process.cwd(), "public", "assets", "images");
  const files: Array<{ path: string; name: string; bytes: number }> = [];

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!IMAGE_EXTS.has(ext)) continue;
        const rel = "/" + path.relative(path.join(process.cwd(), "public"), full).replace(/\\/g, "/");
        if (!query || rel.toLowerCase().includes(query)) {
          const stat = fs.statSync(full);
          files.push({ path: rel, name: entry.name, bytes: stat.size });
        }
      }
    }
  }

  walk(baseDir);
  files.sort((a, b) => a.path.localeCompare(b.path));

  return NextResponse.json({
    total: files.length,
    files: files.slice(offset, offset + limit),
  });
}
