import "dotenv/config";
import http from "node:http";
import { parse as parseUrl } from "node:url";
import next from "next";
import {
  extractRawPathname,
  isMalformedOrSpecialUrl,
  urlValidationConfig,
} from "./src/config/url-rules.mjs";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = Number(process.env.PORT || 3000);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function shouldEnablePublicPageCache(req, rawPathname) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (
    rawPathname.startsWith("/admin") ||
    rawPathname.startsWith("/api/") ||
    rawPathname.startsWith("/_next/")
  ) {
    return false;
  }
  const cookieHeader = String(req.headers.cookie || "");
  if (cookieHeader.includes("khosla_admin_session=")) {
    return false;
  }
  return true;
}

app.prepare().then(() => {
  const server = http.createServer(async (req, res) => {
    try {
      const rawUrl = req.url || "/";
      const rawPathname = extractRawPathname(rawUrl, "/");

      // Intercept repeated slashes (e.g. https://khoslastonekidney.com////),
      // malformed query strings (/??), and special characters BEFORE Next.js normalizes them.
      if (isMalformedOrSpecialUrl(rawUrl)) {
        if (urlValidationConfig.invalidUrlMode === "rewrite") {
          res.statusCode = 404;
          await app.render(req, res, "/404", {});
          return;
        }
        res.statusCode = 302;
        res.setHeader("Location", urlValidationConfig.notFoundPath);
        res.setHeader("Cache-Control", "no-store");
        res.end();
        return;
      }

      // Allow bfcache + edge/proxy caching on public HTML pages instead of Next.js `no-store`
      if (shouldEnablePublicPageCache(req, rawPathname)) {
        const origSetHeader = res.setHeader.bind(res);
        res.setHeader = (name, value) => {
          if (
            typeof name === "string" &&
            name.toLowerCase() === "cache-control" &&
            String(value).includes("no-store")
          ) {
            return origSetHeader(
              name,
              "public, max-age=0, s-maxage=120, stale-while-revalidate=600"
            );
          }
          return origSetHeader(name, value);
        };
      }

      const parsedUrl = parseUrl(rawUrl, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error("Error handling request:", err);
      res.statusCode = 500;
      res.end("Internal Server Error");
    }
  });

  server.listen(port, hostname, () => {
    console.log(
      `> Ready on http://${hostname === "0.0.0.0" ? "localhost" : hostname}:${port} (${dev ? "dev" : "production"})`
    );
  });
});
