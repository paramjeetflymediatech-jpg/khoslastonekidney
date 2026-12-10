import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);
const ALLOWED_FOLDERS = new Set(["seo", "blog", "uploads"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export async function GET(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 24), 1), 100);
  const offset = Math.max(Number(searchParams.get("offset") || 0), 0);

  const mediaRoots = [
    path.join(process.cwd(), "public", "assets", "images"),
    path.join(process.cwd(), "public", "uploads"),
  ];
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

  for (const rootDir of mediaRoots) {
    walk(rootDir);
  }
  files.sort((a, b) => a.path.localeCompare(b.path));

  return NextResponse.json({
    total: files.length,
    files: files.slice(offset, offset + limit),
  });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const rawFolder = String(formData.get("folder") || "seo").trim().toLowerCase();
    const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : "seo";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please choose an image file to upload." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "Uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Image must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const originalName = path.basename(file.name || "image.png");
    const ext = path.extname(originalName).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) {
      return NextResponse.json(
        {
          error:
            "Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF, SVG, AVIF.",
        },
        { status: 400 }
      );
    }

    if (file.type && !file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Only image files are allowed." },
        { status: 400 }
      );
    }

    const rawBase = path.basename(originalName, ext);
    const safeBase =
      rawBase
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80) || "image";

    const uniqueName = `${safeBase}-${Date.now().toString(36)}${ext}`;
    const targetDir = path.join(
      process.cwd(),
      "public",
      "assets",
      "images",
      folder
    );
    fs.mkdirSync(targetDir, { recursive: true });

    const targetPath = path.join(targetDir, uniqueName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(targetPath, buffer);

    const publicPath = `/assets/images/${folder}/${uniqueName}`;
    return NextResponse.json(
      {
        ok: true,
        path: publicPath,
        name: uniqueName,
        bytes: buffer.length,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload image";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
