import { NextResponse } from "next/server";

interface RateBucket {
  count: number;
  resetAt: number;
}

declare global {
  var __khoslaSecurityRateLimits: Map<string, RateBucket> | undefined;
}

const MAX_RATE_BUCKETS = 5000;

function getRateMap(): Map<string, RateBucket> {
  if (!globalThis.__khoslaSecurityRateLimits) {
    globalThis.__khoslaSecurityRateLimits = new Map();
  }
  return globalThis.__khoslaSecurityRateLimits;
}

/**
 * Sliding-window rate limiter keyed by route + client IP / identifier.
 */
export function checkRateLimit(
  key: string,
  maxHits: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const map = getRateMap();
  const now = Date.now();

  if (map.size > MAX_RATE_BUCKETS) {
    for (const [k, v] of map.entries()) {
      if (v.resetAt <= now) map.delete(k);
    }
    if (map.size > MAX_RATE_BUCKETS) {
      map.clear();
    }
  }

  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxHits - 1),
      retryAfterSec: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxHits) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxHits - existing.count),
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

/**
 * Verifies same-origin for mutating requests (CSRF / cross-site post protection).
 * Allows server-to-server localhost requests when neither Origin nor Referer is sent,
 * or enforces host match whenever Origin/Referer is present.
 */
export function verifySameOriginRequest(request: Request): NextResponse | null {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = (request.headers.get("origin") || "").trim();
  const referer = (request.headers.get("referer") || "").trim();
  const fetchSite = (request.headers.get("sec-fetch-site") || "").trim().toLowerCase();

  if (fetchSite === "cross-site") {
    return NextResponse.json(
      { error: "Cross-site requests are blocked." },
      { status: 403 }
    );
  }

  const hostHeader = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  const allowedHosts = new Set<string>();
  if (hostHeader) allowedHosts.add(hostHeader);
  allowedHosts.add("khoslastonekidney.com");
  allowedHosts.add("www.khoslastonekidney.com");

  const checkUrlHost = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      const h = parsed.host.toLowerCase();
      if (allowedHosts.has(h)) return true;
      // Local dev convenience
      if (
        (h.startsWith("localhost:") || h.startsWith("127.0.0.1:")) &&
        (hostHeader.startsWith("localhost:") || hostHeader.startsWith("127.0.0.1:"))
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  if (origin && !checkUrlHost(origin)) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403 }
    );
  }

  if (!origin && referer && !checkUrlHost(referer)) {
    return NextResponse.json(
      { error: "Invalid request referer." },
      { status: 403 }
    );
  }

  return null;
}

/**
 * Strips dangerous executable HTML constructs from admin-submitted HTML.
 * - For blogs (`allowEmbeds=false`), strips iframes and forms too.
 * - For core/location pages (`allowEmbeds=true`), allows only trusted YouTube/Google Maps iframes and site forms.
 */
export function sanitizeAdminHtml(
  html: string,
  options: { allowEmbeds?: boolean } = {}
): string {
  const allowEmbeds = options.allowEmbeds === true;
  let cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<(object|embed|applet|base|link|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(object|embed|applet|base|link|meta)\b[^>]*\/?>/gi, "")
    // Strip inline JS event handlers (onclick=, onerror=, onload=, etc.)
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    // Neutralize javascript:/vbscript:/data:text/html URIs in href/src/action
    .replace(
      /(\b(?:href|src|action|formaction)\s*=\s*["'])\s*(?:javascript:|vbscript:|data:text\/html)/gi,
      "$1#blocked-"
    );

  if (!allowEmbeds) {
    cleaned = cleaned
      .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
      .replace(/<iframe\b[^>]*\/?>/gi, "")
      .replace(/<\/?(form|input|textarea|select|button)\b[^>]*>/gi, "");
  } else {
    // Allow iframes only from Google Maps or YouTube
    cleaned = cleaned.replace(
      /<iframe\b([^>]*)>([\s\S]*?)<\/iframe>/gi,
      (full, attrs: string) => {
        const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
        const src = srcMatch?.[1] || "";
        const isSafeEmbed =
          /^https:\/\/(www\.)?(google\.com\/maps|maps\.google\.com|youtube\.com\/embed|youtube-nocookie\.com\/embed)/i.test(
            src
          );
        return isSafeEmbed ? full : "";
      }
    );
  }

  return cleaned.trim();
}

const CMS_SPAM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: "commercial pharma spam terms",
    regex: /\b((?:buy|order|cheap|discount|generic|online)\s+(?:cialis|viagra|kamagra|levitra)|(?:cialis|viagra|levitra)\s+(?:online|without\s+prescription|senza\s+ricetta|sin\s+receta)|kamagra|senza\s+ricetta|sin\s+receta|precio\s+kamagra|buy\s+cheap\s+pills|online\s+pharmacy|super\s+p\s+force)\b/i,
  },
  {
    label: "gambling / adult / SEO link-scheme spam",
    regex: /\b(online\s+casino|slot\s+gacor|judol|togel|sports\s+betting|poker\s+online|payday\s+loan|escort\s+service|porn\s+video|buy\s+backlinks)\b/i,
  },
  {
    label: "suspicious lookalike or known spam domains",
    regex: /\b(khoslastonekidney\.co|sellsilicone\.es|drogfarma|myinchloss\.com)\b/i,
  },
  {
    label: "hidden off-screen or display:none link injection",
    regex: /<[^>]+style=["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden|left\s*:\s*-\d{3,5}px|font-size\s*:\s*0(?:px)?)[^"']*["'][^>]*>[\s\S]{0,400}<a\b/i,
  },
];

/**
 * Rejects obvious SEO spam, pharma injections, or hidden anchor payloads before DB insert/update.
 */
export function scanContentForSpam(fields: {
  slug?: string;
  title?: string;
  seoTitle?: string;
  seoDescription?: string;
  html?: string;
}): string | null {
  const combined = [
    fields.slug || "",
    fields.title || "",
    fields.seoTitle || "",
    fields.seoDescription || "",
    fields.html || "",
  ].join("\n");

  for (const { label, regex } of CMS_SPAM_PATTERNS) {
    if (regex.test(combined)) {
      return `Blocked suspicious content (${label}).`;
    }
  }
  return null;
}

const INQUIRY_SPAM_URL_RE = /(https?:\/\/|www\.|bit\.ly\/|tinyurl\.com\/|t\.me\/|wa\.me\/|mailto:)/i;
const INQUIRY_HTML_RE = /<\s*(?:a|script|iframe|img|form|object|meta|link)\b/i;
const INQUIRY_SPAM_TERMS_RE =
  /\b(seo\s+service|backlink|guest\s+post|link\s+exchange|crypto|bitcoin|forex|casino|slot\s+gacor|online\s+slot|casino\s+slot|viagra|cialis|kamagra|marketing\s+agency|domain\s+authority|web\s+traffic|adult\s+content|porn)\b/i;

export function detectInquirySpam(fields: {
  name: string;
  email: string | null;
  city: string | null;
  service: string | null;
  message: string | null;
  honeypot?: string;
  elapsedMs?: number | null;
}): string | null {
  if (fields.honeypot && fields.honeypot.trim().length > 0) {
    return "Spam submission rejected.";
  }

  if (
    typeof fields.elapsedMs === "number" &&
    Number.isFinite(fields.elapsedMs) &&
    fields.elapsedMs >= 0 &&
    fields.elapsedMs < 400
  ) {
    return "Please wait a moment before submitting the form.";
  }

  const textFields = [fields.name, fields.city || "", fields.service || "", fields.message || ""];
  for (const val of textFields) {
    if (!val) continue;
    if (INQUIRY_SPAM_URL_RE.test(val)) {
      return "Links and URLs are not allowed in patient inquiry fields.";
    }
    if (INQUIRY_HTML_RE.test(val)) {
      return "HTML tags are not allowed in inquiry fields.";
    }
    if (INQUIRY_SPAM_TERMS_RE.test(val)) {
      return "Inquiry rejected by automated spam filter.";
    }
  }

  if (fields.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(fields.email)) {
    return "Please provide a valid email address.";
  }

  return null;
}

/**
 * Validates JSON-LD arrays to ensure valid objects and block `</script>` breakouts or `_raw` injection.
 */
export function validateJsonLdSchemas(
  schemas: unknown
): { valid: true; normalized: Array<Record<string, unknown>> } | { valid: false; error: string } {
  let parsed: unknown = schemas;
  if (typeof schemas === "string") {
    try {
      parsed = JSON.parse(schemas);
    } catch {
      return { valid: false, error: "JSON-LD schemas must be valid JSON." };
    }
  }

  if (!Array.isArray(parsed)) {
    return { valid: false, error: "JSON-LD schemas must be a JSON array." };
  }

  const normalized: Array<Record<string, unknown>> = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { valid: false, error: "Each JSON-LD schema entry must be a JSON object." };
    }
    const obj = item as Record<string, unknown>;
    if ("_raw" in obj) {
      return { valid: false, error: "Unparsed _raw JSON-LD blocks are not allowed." };
    }
    const serialized = JSON.stringify(obj);
    if (/<\/script/i.test(serialized)) {
      return { valid: false, error: "Invalid script tag sequence inside JSON-LD." };
    }
    normalized.push(obj);
  }

  return { valid: true, normalized };
}

/**
 * Validates uploaded image binary headers against extension to prevent disguised PHP/HTML/JS uploads.
 */
export function validateUploadedImageBuffer(buf: Buffer, ext: string): string | null {
  if (buf.length < 8) {
    return "Image file appears corrupted or too small.";
  }

  const headText = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").toLowerCase();
  if (
    headText.includes("<?php") ||
    headText.includes("<script") ||
    headText.includes("<!doctype html") ||
    headText.includes("<html") ||
    headText.includes("<svg")
  ) {
    return "Executable scripts or HTML payloads disguised as images are blocked.";
  }

  if (ext === ".png") {
    const isPng =
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a;
    return isPng ? null : "Invalid PNG image signature.";
  }

  if (ext === ".jpg" || ext === ".jpeg") {
    const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    return isJpg ? null : "Invalid JPEG image signature.";
  }

  if (ext === ".gif") {
    const hdr = buf.subarray(0, 6).toString("ascii");
    return hdr === "GIF87a" || hdr === "GIF89a" ? null : "Invalid GIF image signature.";
  }

  if (ext === ".webp") {
    const riff = buf.subarray(0, 4).toString("ascii");
    const webp = buf.subarray(8, 12).toString("ascii");
    return riff === "RIFF" && webp === "WEBP" ? null : "Invalid WebP image signature.";
  }

  if (ext === ".avif") {
    const ftyp = buf.subarray(4, 12).toString("ascii");
    return ftyp.startsWith("ftyp") ? null : "Invalid AVIF image signature.";
  }

  return "Unsupported image file format.";
}

export function isSafeInternalRedirectPath(p: string): boolean {
  if (!p || !p.startsWith("/")) return false;
  if (p.startsWith("//") || p.includes("\\") || /[\r\n\0]/.test(p)) return false;
  return true;
}

export function isSafeMediaOrImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  return /^https:\/\/[a-z0-9.-]+/i.test(trimmed);
}
