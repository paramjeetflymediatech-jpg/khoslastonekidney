/**
 * Audits `.env`, MySQL `pages`, `faqs`, and `redirects` for spam payloads,
 * malformed JSON-LD, unsafe redirects, and missing security configuration.
 *
 * Usage: node scripts/audit-security.mjs
 */
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function loadEnv() {
  for (const fname of [".env", ".env.local"]) {
    const p = path.join(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, "utf-8").split(/\r?\n/)) {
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

const SPAM_PATTERNS = [
  { name: "pharma-spam", re: /\b((?:buy|order|cheap|discount|generic|online)\s+(?:cialis|viagra|kamagra|levitra)|(?:cialis|viagra|levitra)\s+(?:online|without\s+prescription|senza\s+ricetta|sin\s+receta)|kamagra|senza\s+ricetta|sin\s+receta|precio\s+kamagra|buy\s+cheap\s+pills|online\s+pharmacy)\b/i },
  { name: "casino-adult-seo-spam", re: /\b(online\s+casino|slot\s+gacor|judol|togel|sports\s+betting|poker\s+online|payday\s+loan|escort\s+service|porn\s+video|buy\s+backlinks)\b/i },
  { name: "lookalike-or-spam-domain", re: /\b(khoslastonekidney\.co|sellsilicone\.es|drogfarma|myinchloss\.com|shivangijoshi18|cfizz\.com|punjablasik\.com|sofatinfertility\.com|aasthakidneyhospital\.com|gynaeanduroclinic\.com|kalyanhospital\.com|drvatsyayan\.com|rghospitalludhiana\.com)\b/i },
  { name: "hidden-link-div", re: /<[^>]+style=["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden|left\s*:\s*-\d{3,5}px)[^"']*["'][^>]*>[\s\S]{0,400}<a\b/i },
  { name: "inline-js-handler", re: /\son(?:click|load|error|mouseover)\s*=/i },
];

async function main() {
  loadEnv();
  console.log("=== Khosla Stone Kidney — Security & Anti-Spam Audit ===");

  const sessionSecret = (process.env.ADMIN_SESSION_SECRET || "").trim();
  const adminPass = (process.env.ADMIN_PASSWORD || "").trim();
  const allowedIps = (process.env.ADMIN_ALLOWED_IPS || "").trim();
  const totpSecret = (process.env.ADMIN_TOTP_SECRET || "").trim();
  const loginPin = (process.env.ADMIN_LOGIN_PIN || "").trim();

  if (!sessionSecret || sessionSecret === "change_this" || sessionSecret.length < 24) {
    console.warn("[WARN] ADMIN_SESSION_SECRET is missing, default ('change_this'), or < 24 chars.");
  } else {
    console.log("[OK] ADMIN_SESSION_SECRET is strong.");
  }
  if (!adminPass || adminPass === "123456" || adminPass.length < 10) {
    console.warn("[WARN] ADMIN_PASSWORD is weak/default; ensure admin_users uses a strong password.");
  }
  if (!allowedIps) {
    console.warn("[WARN] ADMIN_ALLOWED_IPS is unset (admin login accepts requests from all IPs).");
  } else {
    console.log("[OK] ADMIN_ALLOWED_IPS configured:", allowedIps);
  }
  if (!totpSecret && !loginPin) {
    console.warn("[WARN] 2FA is unset (set ADMIN_TOTP_SECRET or ADMIN_LOGIN_PIN for 2-step admin login).");
  } else {
    console.log("[OK] Admin 2FA configured.");
  }

  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: Number(process.env.MYSQL_PORT || "3306"),
      user: process.env.MYSQL_USER || "root",
      password: process.env.MYSQL_PASSWORD || "",
      database: process.env.MYSQL_DATABASE || "khoslastonekidney",
    });
  } catch (err) {
    console.error("[ERROR] Cannot connect to MySQL:", err instanceof Error ? err.message : err);
    process.exit(1);
  }

  try {
    const [settingsRows] = await conn.query(
      `SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('turnstile_enabled', 'turnstile_secret_key')`
    );
    const settingsMap = Object.fromEntries(settingsRows.map((r) => [r.setting_key, r.setting_value]));
    if (settingsMap.turnstile_enabled !== "false" && !settingsMap.turnstile_secret_key && !process.env.TURNSTILE_SECRET_KEY) {
      console.warn("[WARN] Turnstile is enabled in UI, but turnstile_secret_key / TURNSTILE_SECRET_KEY is empty.");
    } else {
      console.log("[OK] Turnstile server verification key is present or disabled.");
    }

    const [pages] = await conn.query(
      `SELECT slug, category, seo_title, seo_description, main_html, json_ld_schemas FROM pages WHERE is_redirect = 0`
    );
    let spamHits = 0;
    let badJsonLd = 0;
    for (const p of pages) {
      const text = `${p.seo_title || ""}\n${p.seo_description || ""}\n${p.main_html || ""}`;
      for (const pat of SPAM_PATTERNS) {
        if (pat.re.test(text)) {
          spamHits += 1;
          console.warn(`[SPAM/SUSPICIOUS] [${pat.name}] /${p.slug}/ (${p.category})`);
        }
      }
      try {
        const parsed = typeof p.json_ld_schemas === "string" ? JSON.parse(p.json_ld_schemas) : p.json_ld_schemas;
        if (Array.isArray(parsed) && parsed.some((b) => b && typeof b === "object" && "_raw" in b)) {
          badJsonLd += 1;
          console.warn(`[BAD JSON-LD _raw] /${p.slug}/`);
        }
      } catch {
        badJsonLd += 1;
        console.warn(`[UNPARSEABLE JSON-LD] /${p.slug}/`);
      }
    }

    const [faqs] = await conn.query(`SELECT id, page_slug, question, answer FROM faqs`);
    for (const f of faqs) {
      for (const pat of SPAM_PATTERNS) {
        if (pat.re.test(`${f.question}\n${f.answer}`)) {
          spamHits += 1;
          console.warn(`[FAQ SPAM] #${f.id} (${f.page_slug}) [${pat.name}]`);
        }
      }
    }

    const [redirects] = await conn.query(`SELECT id, source_path, destination_path FROM redirects`);
    for (const r of redirects) {
      if (String(r.destination_path || "").startsWith("//") || !String(r.destination_path || "").startsWith("/")) {
        console.warn(`[UNSAFE REDIRECT] #${r.id} ${r.source_path} -> ${r.destination_path}`);
      }
    }

    console.log(`Scanned ${pages.length} pages, ${faqs.length} FAQs, ${redirects.length} redirects.`);
    console.log(`Summary: ${spamHits} spam/suspicious hits, ${badJsonLd} malformed JSON-LD entries.`);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
