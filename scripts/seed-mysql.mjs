#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(process.cwd(), ".env.local"));
loadEnvFile(path.join(process.cwd(), ".env"));

const GLOBAL_CSS_FILES = new Set([
  "style.css",
  "responsive.css",
  "home-clean-theme.css",
  "logo-marquee.css",
]);

function extractExtraCss(stylesheets = []) {
  const extras = [];
  const seen = new Set();
  for (const rawUrl of stylesheets) {
    try {
      const pathname = new URL(rawUrl).pathname;
      const baseName = path.posix.basename(pathname);
      if (!GLOBAL_CSS_FILES.has(baseName) && !seen.has(pathname)) {
        seen.add(pathname);
        extras.push(pathname);
      }
    } catch {
      // ignore
    }
  }
  return extras;
}

function stripBodyHeadTags(html = "") {
  return html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .trim();
}

function stripTags(html = "") {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractFaqsFromPage(rawPage) {
  const html = rawPage?.content?.main_html || "";
  const faqs = [];

  // 1. Homepage / Advanced Urology (.hsp-faq-card)
  for (const m of html.matchAll(
    /<div class="hsp-faq-card[^"]*"[^>]*>[\s\S]*?<button[^>]*class="hsp-faq-btn"[^>]*>([\s\S]*?)<\/button>[\s\S]*?<div[^>]*class="hsp-faq-body"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi
  )) {
    const qHtml = m[1].replace(/<span[^>]*class="hsp-faq-sign"[^>]*>[\s\S]*?<\/span>/gi, "");
    const q = stripTags(qHtml);
    const a = stripTags(m[2]);
    if (q && a) faqs.push({ question: q, answer: a });
  }

  // 2. Specialty FAQs (.rirs-faq-card, .pcnl-faq-card, .gb-faq-card)
  if (faqs.length === 0) {
    for (const m of html.matchAll(
      /<div class="(?:rirs|pcnl|gb)-faq-card"[^>]*>[\s\S]*?<button[^>]*class="(?:rirs|pcnl|gb)-faq-question-btn"[^>]*>([\s\S]*?)<\/button>[\s\S]*?<div[^>]*class="(?:rirs|pcnl|gb)-faq-answer-content"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi
    )) {
      const q = stripTags(m[1]).replace(/^\d+\.\s*/, "");
      const a = stripTags(m[2]);
      if (q && a) faqs.push({ question: q, answer: a });
    }
  }

  // 3. Location FAQs (<details class="loc-faq-item">)
  if (faqs.length === 0) {
    for (const m of html.matchAll(
      /<details class="loc-faq-item"[^>]*>[\s\S]*?<summary[^>]*class="loc-faq-question"[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<div[^>]*class="loc-faq-answer"[^>]*>([\s\S]*?)<\/div>\s*<\/details>/gi
    )) {
      const q = stripTags(m[1]).replace(/^\d+\.\s*/, "");
      const a = stripTags(m[2]);
      if (q && a) faqs.push({ question: q, answer: a });
    }
  }

  return faqs;
}

async function main() {
  const host = process.env.MYSQL_HOST || "127.0.0.1";
  const port = Number(process.env.MYSQL_PORT || "3306");
  const user = process.env.MYSQL_USER || "root";
  const password = process.env.MYSQL_PASSWORD || "";
  const database = process.env.MYSQL_DATABASE || "khoslastonekidney";
  const useSsl =
    process.env.MYSQL_SSL === "true" || process.env.MYSQL_SSL === "1";
  const useAllowPublicKeyRetrieval =
    !useSsl && process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL !== "false";

  console.log(`Connecting to MySQL ${user}@${host}:${port} ...`);
  const conn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
    ...(useSsl
      ? {
          ssl: {
            rejectUnauthorized:
              process.env.MYSQL_SSL_REJECT_UNAUTHORIZED !== "false",
          },
        }
      : { allowPublicKeyRetrieval: useAllowPublicKeyRetrieval }),
  });

  const schemaSql = fs.readFileSync(
    path.join(process.cwd(), "db", "schema.sql"),
    "utf-8"
  );
  const adjustedSchema = schemaSql.replaceAll(
    "`khoslastonekidney`",
    `\`${database.replace(/`/g, "")}\``
  );
  await conn.query(adjustedSchema);
  await conn.changeUser({ database });
  console.log(`Database '${database}' & tables ready.`);

  const exportDir = path.join(process.cwd(), "site-export");
  const pagesIndex = JSON.parse(
    fs.readFileSync(path.join(exportDir, "pages-index.json"), "utf-8")
  );

  const upsertPageSql = `
    INSERT INTO pages (
      slug, url, final_url, category, is_redirect,
      seo_title, seo_description, seo_keywords, canonical_url, robots,
      og_json, twitter_json, other_meta_json, json_ld_schemas, head_scripts,
      h1, headings_json, breadcrumbs_json, word_count, plain_text, main_html,
      inline_styles_json, extra_css_json, article_meta_json, article_html,
      images_json, links_json,
      sitemap_lastmod, sitemap_changefreq, sitemap_priority
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?,
      ?, ?, ?
    )
    ON DUPLICATE KEY UPDATE
      url = VALUES(url),
      final_url = VALUES(final_url),
      category = VALUES(category),
      is_redirect = VALUES(is_redirect),
      seo_title = VALUES(seo_title),
      seo_description = VALUES(seo_description),
      seo_keywords = VALUES(seo_keywords),
      canonical_url = VALUES(canonical_url),
      robots = VALUES(robots),
      og_json = VALUES(og_json),
      twitter_json = VALUES(twitter_json),
      other_meta_json = VALUES(other_meta_json),
      json_ld_schemas = VALUES(json_ld_schemas),
      head_scripts = VALUES(head_scripts),
      h1 = VALUES(h1),
      headings_json = VALUES(headings_json),
      breadcrumbs_json = VALUES(breadcrumbs_json),
      word_count = VALUES(word_count),
      plain_text = VALUES(plain_text),
      main_html = VALUES(main_html),
      inline_styles_json = VALUES(inline_styles_json),
      extra_css_json = VALUES(extra_css_json),
      article_meta_json = VALUES(article_meta_json),
      article_html = VALUES(article_html),
      images_json = VALUES(images_json),
      links_json = VALUES(links_json),
      sitemap_lastmod = VALUES(sitemap_lastmod),
      sitemap_changefreq = VALUES(sitemap_changefreq),
      sitemap_priority = VALUES(sitemap_priority)
  `;

  let pageCount = 0;
  const extractedFaqs = [];

  for (const item of pagesIndex) {
    const rawPage = JSON.parse(
      fs.readFileSync(path.join(exportDir, item.json_path), "utf-8")
    );
    const seo = rawPage.seo || {};
    const content = rawPage.content || {};
    const media = rawPage.media || {};
    const sm = rawPage.sitemap || {};
    const isRedirect = item.is_redirect || rawPage.url !== rawPage.final_url ? 1 : 0;

    const cleanMainHtml = stripBodyHeadTags(content.main_html || "");
    const extraCss = extractExtraCss(media.stylesheets || []);
    const priorityNum = sm.priority ? Number.parseFloat(sm.priority) : 0.8;

    await conn.execute(upsertPageSql, [
      rawPage.slug,
      rawPage.url,
      rawPage.final_url,
      rawPage.category || "other",
      isRedirect,
      seo.title || "",
      seo.description || "",
      seo.keywords || "",
      seo.canonical || rawPage.final_url || rawPage.url,
      seo.robots || "index, follow",
      JSON.stringify(seo.og || {}),
      JSON.stringify(seo.twitter || {}),
      JSON.stringify(seo.other_meta || {}),
      JSON.stringify(seo.json_ld || []),
      null,
      content.h1 || "",
      JSON.stringify(content.headings || []),
      JSON.stringify(content.breadcrumbs || []),
      content.word_count || 0,
      content.text || "",
      cleanMainHtml,
      JSON.stringify(content.inline_styles || []),
      JSON.stringify(extraCss),
      content.article_meta ? JSON.stringify(content.article_meta) : null,
      content.article_html || null,
      JSON.stringify(media.images || []),
      JSON.stringify(rawPage.links || {}),
      sm.lastmod || null,
      sm.changefreq || "weekly",
      Number.isFinite(priorityNum) ? priorityNum : 0.8,
    ]);
    pageCount++;

    if (!isRedirect) {
      const pageFaqs = extractFaqsFromPage(rawPage);
      pageFaqs.forEach((f, idx) => {
        extractedFaqs.push({
          page_slug: rawPage.slug,
          question: f.question,
          answer: f.answer,
          sort_order: idx + 1,
        });
      });
    }
  }
  console.log(`Seeded ${pageCount} pages into '${database}.pages'.`);

  // Seed FAQs only if faqs table is currently empty
  const [faqCountRows] = await conn.query(`SELECT COUNT(*) AS cnt FROM faqs`);
  if (Number(faqCountRows[0]?.cnt || 0) === 0 && extractedFaqs.length > 0) {
    for (const f of extractedFaqs) {
      await conn.execute(
        `INSERT INTO faqs (page_slug, question, answer, sort_order, is_active) VALUES (?, ?, ?, ?, 1)`,
        [f.page_slug, f.question, f.answer, f.sort_order]
      );
    }
    console.log(`Seeded ${extractedFaqs.length} FAQs into '${database}.faqs'.`);
  } else {
    console.log(
      `FAQs table already has ${faqCountRows[0]?.cnt || 0} rows (skipped overwrite).`
    );
  }

  const redirectsPath = path.join(exportDir, "redirects.json");
  const redirectsList = fs.existsSync(redirectsPath)
    ? JSON.parse(fs.readFileSync(redirectsPath, "utf-8"))
    : [];
  redirectsList.push({
    source: "/contact-us.php",
    destination: "/contact-us/",
    permanent: true,
  });

  for (const r of redirectsList) {
    await conn.execute(
      `INSERT INTO redirects (source_path, destination_path, permanent)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         destination_path = VALUES(destination_path),
         permanent = VALUES(permanent)`,
      [r.source, r.destination, r.permanent === false ? 0 : 1]
    );
  }
  console.log(`Seeded ${redirectsList.length} redirects.`);

  const defaultSettings = [
    ["site_name", "Khosla Stone Kidney & Surgical Centre"],
    ["site_url", "https://khoslastonekidney.com"],
    ["google_site_verification", "x1qHkGPcsywQ2Thds_I0-t8Kj9jSD2IvpKD61qPeKMA"],
    ["default_og_image", "/assets/images/og-share-preview.png"],
    ["gtm_id", "GTM-TN9D8VBW"],
    ["ga_id", "G-4P7T572PHW"],
  ];
  for (const [k, v] of defaultSettings) {
    await conn.execute(
      `INSERT INTO site_settings (setting_key, setting_value)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [k, v]
    );
  }
  const scriptSettings = [
    ["global_header_scripts", ""],
    ["global_footer_scripts", ""],
    ["robots_txt", ""],
    ["llms_txt", ""],
    ["sitemap_exclude_slugs", ""],
    ["turnstile_enabled", "true"],
    ["turnstile_site_key", "0x4AAAAAAGhDFeKEsUoPWhNj"],
    ["turnstile_secret_key", ""],
    ["faq_global_fallback", "true"],
  ];
  for (const [k, v] of scriptSettings) {
    await conn.execute(
      `INSERT IGNORE INTO site_settings (setting_key, setting_value)
       VALUES (?, ?)`,
      [k, v]
    );
  }
  console.log("Seeded default site_settings.");

  const adminUser = process.env.ADMIN_USER || "admin";
  const adminPass = process.env.ADMIN_PASSWORD;
  if (adminPass && adminPass.length >= 6) {
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = crypto.scryptSync(adminPass, salt, 64).toString("hex");
    const passwordHash = `${salt}:${derived}`;
    await conn.execute(
      `INSERT INTO admin_users (username, email, password_hash, role)
       VALUES (?, ?, ?, 'admin')
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
      [adminUser, `${adminUser}@khoslastonekidney.com`, passwordHash]
    );
    console.log(`Seeded admin user '${adminUser}'.`);
  } else {
    console.log(
      "Skipped admin_users seed (set ADMIN_PASSWORD in .env.local to seed an admin user)."
    );
  }

  await conn.end();
  console.log("MySQL seed completed successfully.");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
