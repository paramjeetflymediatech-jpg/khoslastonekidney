import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  extractRawPathname,
  isMalformedOrSpecialUrl,
  urlValidationConfig,
} from "@/config/url-validation";
import { extractClientIpFromHeaders, isIpInAllowlist } from "@/lib/ip-utils";

const LLMS_PATHS = new Set([
  "/llms.txt",
  "/llms.txt/",
  "/llms.text",
  "/llms.text/",
]);

const HAS_EXTENSION_RE = /\.[a-z0-9]+$/i;

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawPathname = extractRawPathname(request.url, pathname);
  const rawTarget = `${rawPathname}${search || ""}`;

  // Redirect or rewrite malformed URLs (e.g. "///", "/??", or special characters) to 404
  if (isMalformedOrSpecialUrl(rawTarget)) {
    const targetUrl = new URL(urlValidationConfig.notFoundPath, request.url);
    if (urlValidationConfig.invalidUrlMode === "rewrite") {
      return NextResponse.rewrite(targetUrl, { status: 404 });
    }
    return NextResponse.redirect(targetUrl, 302);
  }

  if (LLMS_PATHS.has(pathname.toLowerCase())) {
    return NextResponse.rewrite(new URL("/api/llms/", request.url));
  }

  // Optional IP restriction + strict noindex/no-store headers for Admin routes
  const isAdminRoute = pathname.startsWith("/admin") || pathname.startsWith("/api/admin");
  if (isAdminRoute) {
    const allowedRaw = (process.env.ADMIN_ALLOWED_IPS || "").trim();
    if (allowedRaw) {
      const clientIp = extractClientIpFromHeaders(request.headers);
      if (!isIpInAllowlist(clientIp, allowedRaw, request.headers)) {
        return new NextResponse("Forbidden", { status: 403 });
      }
    }
  }

  // Preserve trailingSlash: true redirects for page routes without blocking file/API routes
  if (
    pathname !== "/" &&
    !pathname.endsWith("/") &&
    !pathname.startsWith("/api/") &&
    !pathname.startsWith("/_next/") &&
    !HAS_EXTENSION_RE.test(pathname)
  ) {
    const dest = new URL(`${pathname}/${search}`, request.url);
    return NextResponse.redirect(dest, 308);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (isAdminRoute) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "private, no-cache, no-store, max-age=0, must-revalidate");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets/|wp-content/|uploads/|external-media/|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
