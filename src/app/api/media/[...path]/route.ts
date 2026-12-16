import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const MIME_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

const ALLOWED_ROOTS = [
  path.join(process.cwd(), "public", "assets", "images"),
  path.join(process.cwd(), "public", "uploads"),
];

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: rawSegments } = await context.params;
    const segments = (rawSegments || []).map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    });

    if (
      segments.length === 0 ||
      segments.some((s) => !s || s === "." || s === ".." || s.includes("\\"))
    ) {
      return NextResponse.json({ error: "Invalid path" }, { status: 400 });
    }

    const publicDir = path.resolve(process.cwd(), "public");
    const resolved = path.resolve(publicDir, ...segments);

    const isAllowed = ALLOWED_ROOTS.some((root) => {
      const absRoot = path.resolve(root);
      return resolved.startsWith(absRoot + path.sep);
    });

    if (!isAllowed || !fs.existsSync(resolved)) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const stat = fs.statSync(resolved);
    if (!stat.isFile()) {
      return NextResponse.json({ error: "Not a file" }, { status: 404 });
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext];
    if (!contentType) {
      return NextResponse.json({ error: "Unsupported file type" }, { status: 403 });
    }

    const buf = fs.readFileSync(resolved);
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(buf.length),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to read image" }, { status: 500 });
  }
}
