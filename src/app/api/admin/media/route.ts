import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import {
  validateUploadedImageBuffer,
  verifySameOriginRequest,
} from "@/lib/security";

export const dynamic = "force-dynamic";

// Disallow .svg uploads to prevent stored XSS on same-origin assets
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"]);
const LISTABLE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);
const ALLOWED_FOLDERS = new Set(["seo", "blog", "uploads"]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw upload cap (auto-compressed when sharp is present)
const MAX_UNCOMPRESSED_BYTES = 1500 * 1024; // 1.5 MB cap if sharp is unavailable

interface SharpInstance {
  rotate: () => SharpInstance;
  resize: (opts: { width: number; withoutEnlargement: boolean }) => SharpInstance;
  webp: (opts: { quality: number }) => SharpInstance;
  toBuffer: () => Promise<Buffer>;
}

async function tryCompressToWebp(buffer: Buffer): Promise<Buffer | null> {
  try {
    const mod = (await (Function('return import("sharp")')() as Promise<{
      default?: (input: Buffer) => SharpInstance;
    }>)) as { default?: (input: Buffer) => SharpInstance };
    const sharpFn = mod?.default;
    if (typeof sharpFn !== "function") return null;
    return await sharpFn(buffer)
      .rotate()
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}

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
        if (!LISTABLE_EXTS.has(ext)) continue;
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
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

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
            "Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF, AVIF (SVG disabled for XSS safety).",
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
    const targetDir = path.resolve(
      process.cwd(),
      "public",
      "assets",
      "images",
      folder
    );
    fs.mkdirSync(targetDir, { recursive: true });

    const buffer: Buffer = Buffer.from(await file.arrayBuffer());
    const signatureError = validateUploadedImageBuffer(buffer, ext);
    if (signatureError) {
      return NextResponse.json({ error: signatureError }, { status: 400 });
    }

    let finalBuffer: Buffer = buffer;
    let finalUniqueName = uniqueName;
    if (ext !== ".gif" && buffer.length > 200 * 1024) {
      const webpBuffer = await tryCompressToWebp(buffer);
      if (webpBuffer && webpBuffer.length < buffer.length) {
        finalBuffer = webpBuffer;
        finalUniqueName = `${safeBase}-${Date.now().toString(36)}.webp`;
      }
    }

    if (finalBuffer.length > MAX_UNCOMPRESSED_BYTES) {
      return NextResponse.json(
        {
          error:
            "Image exceeds 1.5 MB after optimization. Please compress or convert to WebP (<500 KB) before uploading.",
        },
        { status: 400 }
      );
    }

    const targetPath = path.resolve(targetDir, finalUniqueName);
    if (!targetPath.startsWith(targetDir + path.sep)) {
      return NextResponse.json({ error: "Invalid target path." }, { status: 400 });
    }

    fs.writeFileSync(targetPath, finalBuffer);

    const publicPath = `/assets/images/${folder}/${finalUniqueName}`;
    return NextResponse.json(
      {
        ok: true,
        path: publicPath,
        name: finalUniqueName,
        bytes: finalBuffer.length,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to upload image";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
