import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  extractRawPathname,
  isMalformedOrSpecialUrl,
  urlValidationConfig,
} from "@/config/url-validation";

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

  // Optional IP restriction for Admin routes when ADMIN_ALLOWED_IPS is set
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    const allowedRaw = (process.env.ADMIN_ALLOWED_IPS || "").trim();
    if (allowedRaw) {
      const forwarded = request.headers.get("x-forwarded-for") || "";
      const clientIp = (
        forwarded.split(",")[0]?.trim() ||
        request.headers.get("cf-connecting-ip")?.trim() ||
        request.headers.get("x-real-ip")?.trim() ||
        "unknown"
      ).replace(/^::ffff:/i, "");
      const isLocal =
        clientIp === "127.0.0.1" || clientIp === "::1" || clientIp === "localhost";
      const allowList = allowedRaw
        .split(/[,\s]+/)
        .map((s) => s.trim().replace(/^::ffff:/i, ""))
        .filter(Boolean);
      const allowed =
        isLocal ||
        allowList.some((entry) =>
          entry.endsWith(".") ? clientIp.startsWith(entry) : clientIp === entry
        );
      if (!allowed) {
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

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|assets/|wp-content/|uploads/|external-media/|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
