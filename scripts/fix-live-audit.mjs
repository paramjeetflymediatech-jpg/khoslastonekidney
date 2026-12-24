/**
 * Repairs remaining Developer-side technical audit items directly on the VPS:
 * 1. Cleans MySQL `pages.json_ld_schemas` across all rows (removes `@type: Product`,
 *    rewrites legacy 404 WP image paths like `about-us-1.jpg` -> `banner1.webp`,
 *    aligns closing hours `20:00` -> `14:00`, drops/repairs unparseable `_raw` blocks).
 * 2. Scans `public/assets/` and `public/uploads/` for oversized raster images (>250 KB),
 *    converts them to compressed `.webp` using sharp/cwebp/sips if available, and
 *    updates DB image URL references cleanly.
 *
 * Usage: npm run db:fix-audit
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import mysql from "mysql2/promise";

function loadEnv() {
  for (const fname of [".env", ".env.local"]) {
    const p = path.join(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const LEGACY_REPLACEMENTS = {
  "/wp-content/uploads/2022/06/about-us-1.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/about-us-2-2.jpg": "/assets/images/banner/banner1.webp",
  "/wp-content/uploads/2022/06/our-team..rajesh-khosla.jpg":
    "/assets/images/our%20team/our-team..rajesh-khosla.webp",
  "/wp-content/uploads/2022/06/virtual-tour3.jpg": "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour8.jpg": "/assets/images/vitrual-tour/virtual-tour1.webp",
  "/wp-content/uploads/2022/06/virtual-tour11.avif": "/assets/images/vitrual-tour/virtual-tour1.webp",
};

function sanitizeNode(node) {
  if (typeof node === "string") {
    let out = node;
    for (const [k, v] of Object.entries(LEGACY_REPLACEMENTS)) {
      if (out.includes(k)) out = out.split(k).join(v);
    }
    if (out === "20:00") return "14:00";
    if (out === "Mo-Sa 09:00-20:00" || out === "Mo-Su 09:00-20:00") return "Mo-Sa 09:00-14:00";
    return out;
  }
  if (Array.isArray(node)) return node.map(sanitizeNode);
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "@graph" && Array.isArray(v)) {
        out[k] = v
          .filter((n) => {
            if (!n || typeof n !== "object") return true;
            const t = n["@type"];
            return t !== "Product" && !(Array.isArray(t) && t.includes("Product"));
          })
          .map(sanitizeNode);
      } else {
        out[k] = sanitizeNode(v);
      }
    }
    return out;
  }
  return node;
}

function cleanSchemas(raw) {
  let list = [];
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    list = raw;
  }
  if (!Array.isArray(list)) return [];

  const cleaned = [];
  for (const item of list) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    let obj = item;
    if ("_raw" in obj && typeof obj._raw === "string") {
      try {
        const parsed = JSON.parse(obj._raw.replace(/[\u0000-\u001F]+/g, " "));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
        obj = parsed;
      } catch {
        continue;
      }
    }
    const t = obj["@type"];
    if (t === "Product" || (Array.isArray(t) && t.includes("Product"))) continue;
    const sanitized = sanitizeNode(obj);
    if (Array.isArray(sanitized["@graph"]) && sanitized["@graph"].length === 0) continue;
    cleaned.push(sanitized);
  }
  return cleaned;
}

async function convertOversizedImages() {
  const roots = [
    path.join(process.cwd(), "public", "assets"),
    path.join(process.cwd(), "public", "uploads"),
  ];
  const publicDir = path.join(process.cwd(), "public");
  const bigFiles = [];

  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name)) {
        const sz = fs.statSync(full).size;
        if (sz > 250 * 1024) bigFiles.push({ full, sz });
      }
    }
  }
  roots.forEach(walk);

  let sharpFn = null;
  try {
    const mod = await import("sharp");
    sharpFn = mod.default;
  } catch {
    sharpFn = null;
  }

  const rewrites = [];
  for (const { full, sz } of bigFiles) {
    const webpPath = full.replace(/\.(png|jpe?g)$/i, ".webp");
    const oldRel = "/" + path.relative(publicDir, full).replace(/\\/g, "/");
    const newRel = "/" + path.relative(publicDir, webpPath).replace(/\\/g, "/");

    try {
      if (sharpFn) {
        const buf = await sharpFn(full)
          .rotate()
          .resize({ width: 1600, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
        if (buf.length < sz) {
          fs.writeFileSync(webpPath, buf);
          rewrites.push({ oldRel, newRel, oldKb: Math.round(sz / 1024), newKb: Math.round(buf.length / 1024) });
        }
      } else {
        execFileSync("cwebp", ["-q", "82", "-resize", "1600", "0", full, "-o", webpPath], { stdio: "ignore" });
        const newSz = fs.statSync(webpPath).size;
        if (newSz < sz) {
          rewrites.push({ oldRel, newRel, oldKb: Math.round(sz / 1024), newKb: Math.round(newSz / 1024) });
        }
      }
    } catch {
      console.warn(`[SKIP] Could not compress ${oldRel} (${Math.round(sz / 1024)} KB). Install sharp or cwebp.`);
    }
  }
  return rewrites;
}

async function main() {
  loadEnv();
  const conn = await mysql.createConnection({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || "3306"),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "khoslastonekidney",
  });

  try {
    const exportDir = path.join(process.cwd(), "site-export", "pages");
    let complianceSynced = 0;
    if (fs.existsSync(exportDir)) {
      const jsonFiles = [];
      const walkExport = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walkExport(full);
          else if (entry.isFile() && entry.name.endsWith(".json")) jsonFiles.push(full);
        }
      };
      walkExport(exportDir);

      for (const fp of jsonFiles) {
        const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
        if (!raw.slug) continue;
        const seo = raw.seo || {};
        const content = raw.content || {};
        const sm = raw.sitemap || {};
        const isRedirect = raw.url && raw.final_url && raw.url !== raw.final_url ? 1 : 0;
        const [existing] = await conn.query(`SELECT id FROM pages WHERE slug = ? LIMIT 1`, [raw.slug]);
        if (existing.length > 0) {
          await conn.execute(
            `UPDATE pages SET seo_title = ?, seo_description = ?, seo_keywords = ?, og_json = ?, twitter_json = ?, json_ld_schemas = ?, h1 = ?, word_count = ?, plain_text = ?, main_html = ?, article_html = ? WHERE slug = ?`,
            [
              seo.title || "",
              seo.description || "",
              seo.keywords || "",
              JSON.stringify(seo.og || {}),
              JSON.stringify(seo.twitter || {}),
              JSON.stringify(seo.json_ld || []),
              content.h1 || "",
              content.word_count || 0,
              content.text || "",
              content.main_html || "",
              content.article_html || null,
              raw.slug,
            ]
          );
          complianceSynced += 1;
        } else if (!isRedirect) {
          await conn.execute(
            `INSERT INTO pages (slug, url, final_url, category, is_redirect, seo_title, seo_description, seo_keywords, canonical_url, robots, og_json, twitter_json, other_meta_json, json_ld_schemas, head_scripts, h1, headings_json, breadcrumbs_json, word_count, plain_text, main_html, inline_styles_json, extra_css_json, article_meta_json, article_html, images_json, links_json, sitemap_lastmod, sitemap_changefreq, sitemap_priority) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?)`,
            [
              raw.slug,
              raw.url || `https://khoslastonekidney.com/${raw.slug}/`,
              raw.final_url || raw.url || `https://khoslastonekidney.com/${raw.slug}/`,
              raw.category || "other",
              seo.title || "",
              seo.description || "",
              seo.keywords || "",
              seo.canonical || raw.final_url || raw.url || "",
              seo.robots || "index, follow",
              JSON.stringify(seo.og || {}),
              JSON.stringify(seo.twitter || {}),
              JSON.stringify(seo.other_meta || {}),
              JSON.stringify(seo.json_ld || []),
              content.h1 || "",
              JSON.stringify(content.headings || []),
              JSON.stringify(content.breadcrumbs || []),
              content.word_count || 0,
              content.text || "",
              content.main_html || "",
              JSON.stringify(content.inline_styles || []),
              content.article_meta ? JSON.stringify(content.article_meta) : null,
              content.article_html || null,
              JSON.stringify((raw.media && raw.media.images) || []),
              JSON.stringify(raw.links || {}),
              sm.lastmod || new Date().toISOString().slice(0, 10),
              sm.changefreq || "weekly",
              Number.parseFloat(sm.priority || "0.8") || 0.8,
            ]
          );
          complianceSynced += 1;
        }
      }
    }

    const rewrites = await convertOversizedImages();
    for (const r of rewrites) {
      console.log(`[IMG] ${r.oldRel} (${r.oldKb} KB) -> ${r.newRel} (${r.newKb} KB)`);
    }

    const [rows] = await conn.query(
      `SELECT id, slug, json_ld_schemas, main_html, article_html, article_meta_json, og_json, twitter_json, images_json FROM pages`
    );

    let schemaUpdated = 0;
    let imgUpdated = 0;

    for (const row of rows) {
      const beforeSchema =
        typeof row.json_ld_schemas === "string"
          ? row.json_ld_schemas
          : JSON.stringify(row.json_ld_schemas || []);
      const cleaned = cleanSchemas(row.json_ld_schemas);
      const afterSchema = JSON.stringify(cleaned);
      let nextMain = row.main_html || "";
      let nextArticle = row.article_html || "";
      let nextMeta = typeof row.article_meta_json === "string" ? row.article_meta_json : JSON.stringify(row.article_meta_json || null);
      let nextOg = typeof row.og_json === "string" ? row.og_json : JSON.stringify(row.og_json || {});
      let nextTw = typeof row.twitter_json === "string" ? row.twitter_json : JSON.stringify(row.twitter_json || {});
      let nextImgs = typeof row.images_json === "string" ? row.images_json : JSON.stringify(row.images_json || []);

      let touchedImg = false;
      for (const { oldRel, newRel } of rewrites) {
        if (nextMain.includes(oldRel)) { nextMain = nextMain.split(oldRel).join(newRel); touchedImg = true; }
        if (nextArticle.includes(oldRel)) { nextArticle = nextArticle.split(oldRel).join(newRel); touchedImg = true; }
        if (nextMeta && nextMeta.includes(oldRel)) { nextMeta = nextMeta.split(oldRel).join(newRel); touchedImg = true; }
        if (nextOg.includes(oldRel)) { nextOg = nextOg.split(oldRel).join(newRel); touchedImg = true; }
        if (nextTw.includes(oldRel)) { nextTw = nextTw.split(oldRel).join(newRel); touchedImg = true; }
        if (nextImgs.includes(oldRel)) { nextImgs = nextImgs.split(oldRel).join(newRel); touchedImg = true; }
      }

      const changedSchema = beforeSchema !== afterSchema;
      if (changedSchema || touchedImg) {
        await conn.execute(
          `UPDATE pages SET json_ld_schemas = ?, main_html = ?, article_html = ?, article_meta_json = ?, og_json = ?, twitter_json = ?, images_json = ? WHERE id = ?`,
          [
            afterSchema,
            nextMain || null,
            nextArticle || null,
            nextMeta === "null" ? null : nextMeta,
            nextOg,
            nextTw,
            nextImgs,
            row.id,
          ]
        );
        if (changedSchema) schemaUpdated += 1;
        if (touchedImg) imgUpdated += 1;
      }
    }

    console.log(`Synced ${complianceSynced} cleaned export records, cleaned json_ld_schemas on ${schemaUpdated} rows, updated image paths on ${imgUpdated} rows.`);
    console.log("Restart Node/PM2 server to clear cached queries cleanly.");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
