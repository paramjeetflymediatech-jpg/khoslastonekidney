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

export function isMalformedOrSpecialUrl(rawPathname) {
  if (!rawPathname) return false;

  // 1. Block multiple consecutive slashes anywhere (e.g., //// or /rirs//)
  if (urlValidationConfig.rejectMultipleSlashes && rawPathname.includes("//")) {
    return true;
  }

  // 2. Block backslashes
  if (rawPathname.includes("\\")) {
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
