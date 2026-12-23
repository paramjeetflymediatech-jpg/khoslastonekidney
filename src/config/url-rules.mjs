/**
 * Shared URL Validation & Special-Character Rules
 * Imported by both `server.mjs` (pre-Next.js HTTP layer) and `src/middleware.ts`.
 */
export const urlValidationConfig = {
  // "redirect" -> HTTP 302 to /404/
  // "rewrite"  -> render /404/ in-place with HTTP 404 status
  invalidUrlMode: "redirect",
  notFoundPath: "/404/",

  // Reject consecutive slashes anywhere in path (e.g. ////, //, /rirs//)
  rejectMultipleSlashes: true,

  // Only allow standard slug characters [a-zA-Z0-9_-] separated by single slashes
  allowedPagePathPattern: /^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/,

  // Allowed query string characters for key=value parameters (UTM, gclid, fbclid, etc.)
  allowedQueryPattern: /^[a-zA-Z0-9_=&.%+\-,:/]*$/,

  // Explicit non-slug paths that contain dots and are valid
  allowedExactPaths: new Set([
    "/contact-us.php",
    "/llms.txt",
    "/llms.txt/",
    "/llms.text",
    "/llms.text/",
    "/sitemap.xml",
    "/robots.txt",
    "/favicon.ico",
  ]),

  // Static/framework/API prefixes bypassed by page-slug special character checks
  bypassPrefixes: [
    "/_next/",
    "/__nextjs",
    "/api/",
    "/assets/",
    "/wp-content/",
    "/uploads/",
    "/external-media/",
  ],
};

export function extractRawPathname(requestUrl, fallbackPathname = "/") {
  if (!requestUrl) return fallbackPathname || "/";
  if (requestUrl.startsWith("/")) {
    const qIdx = requestUrl.search(/[?#]/);
    return qIdx === -1 ? requestUrl : requestUrl.slice(0, qIdx);
  }
  const match = requestUrl.match(/^https?:\/\/[^/?#]+([^?#]*)/i);
  return match?.[1] || fallbackPathname || "/";
}

export function extractRawQuery(requestUrl) {
  if (!requestUrl) return "";
  const qIdx = requestUrl.indexOf("?");
  if (qIdx === -1) return "";
  const hIdx = requestUrl.indexOf("#", qIdx);
  return hIdx === -1 ? requestUrl.slice(qIdx) : requestUrl.slice(qIdx, hIdx);
}

export function isMalformedQuery(rawQuery, rawPathname) {
  if (!rawQuery) return false;

  // Skip strict query validation for internal API/Next.js/Admin calls
  if (
    rawPathname.startsWith("/_next/") ||
    rawPathname.startsWith("/api/") ||
    rawPathname.startsWith("/admin/")
  ) {
    return false;
  }

  // Reject bare "?" (e.g. "https://khoslastonekidney.com/?") or multiple "?" (e.g. "/??")
  if (rawQuery === "?" || rawQuery.slice(1).includes("?")) {
    return true;
  }

  const queryBody = rawQuery.slice(1);
  // Reject queries with no "=" (e.g. "/?abc", "/?@@", "/?!!")
  if (!queryBody.includes("=")) {
    return true;
  }

  // Reject special characters outside safe query value set (blocks <, >, ', ", @, $, !, ;, (, ), {, }, etc.)
  if (!urlValidationConfig.allowedQueryPattern.test(queryBody)) {
    return true;
  }

  return false;
}

export function isMalformedOrSpecialUrl(rawUrlOrPath) {
  if (!rawUrlOrPath) return false;
  const rawPathname = extractRawPathname(rawUrlOrPath, "/");
  const rawQuery = extractRawQuery(rawUrlOrPath);

  // 1. Block multiple consecutive slashes anywhere (e.g., //// or /rirs//)
  if (urlValidationConfig.rejectMultipleSlashes && rawPathname.includes("//")) {
    return true;
  }

  // 2. Block backslashes
  if (rawPathname.includes("\\")) {
    return true;
  }

  // 3. Block malformed query strings (e.g., /?, /??, /?@@, /?<script>)
  if (isMalformedQuery(rawQuery, rawPathname)) {
    return true;
  }

  // Allow /404 and /404/ itself
  if (rawPathname === "/404" || rawPathname === "/404/") {
    return false;
  }

  // Allow framework, API, and static asset prefixes (still blocked above if they contain "//")
  if (
    urlValidationConfig.bypassPrefixes.some((prefix) =>
      rawPathname.startsWith(prefix)
    )
  ) {
    return false;
  }

  // Allow explicit dotted files like /contact-us.php or /llms.txt
  if (urlValidationConfig.allowedExactPaths.has(rawPathname.toLowerCase())) {
    return false;
  }

  // Reject encoded characters (%20, %3C, etc.) or special characters outside [a-zA-Z0-9_-/]
  if (!urlValidationConfig.allowedPagePathPattern.test(rawPathname)) {
    return true;
  }

  return false;
}
