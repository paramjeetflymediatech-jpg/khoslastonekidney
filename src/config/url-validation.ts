/**
 * URL Validation & Special-Character Guard Configuration
 *
 * Rejects URLs containing:
 *  - Repeated slashes (e.g. "///", "/rirs//")
 *  - Special or unexpected characters in page paths (e.g. "@", "$", "<", ">", "'", spaces, etc.)
 *
 * Set `invalidUrlMode` to:
 *  - "redirect": redirects invalid URLs to `/404/`
 *  - "rewrite": renders `/404/` in-place with HTTP 404 status
 */
export const urlValidationConfig = {
  invalidUrlMode: "redirect" as "redirect" | "rewrite",
  notFoundPath: "/404/",

  // Block repeated slashes anywhere in the URL path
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

/**
 * Extracts raw path from request.url before Next.js normalizes repeated slashes.
 */
export function extractRawPathname(requestUrl: string, fallbackPathname: string): string {
  const match = requestUrl.match(/^https?:\/\/[^/?#]+([^?#]*)/i);
  return match?.[1] || fallbackPathname || "/";
}

/**
 * Returns true if the URL path contains repeated slashes or disallowed special characters.
 */
export function isMalformedOrSpecialUrl(rawPathname: string): boolean {
  if (!rawPathname) return false;

  // 1. Block multiple consecutive slashes anywhere (e.g., https://khoslastonekidney.com/// or /rirs//)
  if (urlValidationConfig.rejectMultipleSlashes && rawPathname.includes("//")) {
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

  // Reject encoded characters (%20, %3C, etc.) or any special characters outside [a-zA-Z0-9_-/]
  if (!urlValidationConfig.allowedPagePathPattern.test(rawPathname)) {
    return true;
  }

  return false;
}
