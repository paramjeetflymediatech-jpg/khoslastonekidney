const STATIC_CSS_VERSION = "20261225";

/** Appends a cache-busting query string to local `/assets/css/` stylesheets. */
export function versionCssHref(href: string): string {
  const trimmed = href.trim();
  if (!trimmed.startsWith("/assets/css/") || trimmed.includes("?")) {
    return trimmed;
  }
  return `${trimmed}?v=${STATIC_CSS_VERSION}`;
}
