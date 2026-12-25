"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { versionCssHref } from "@/lib/asset-href";

interface HeadPayload {
  lang?: string;
  json_ld?: Array<Record<string, unknown>>;
  extra_css?: string[];
  extra_css_contents?: string[];
  inline_styles?: string[];
}

const headCache = new Map<string, HeadPayload>();
const headInFlight = new Map<string, Promise<HeadPayload | null>>();

function normalizeCachePath(rawPathname: string): string {
  const withoutHash = rawPathname.split("#")[0] || "/";
  const withoutQuery = withoutHash.split("?")[0] || "/";
  if (!withoutQuery) return "/";
  return withoutQuery.startsWith("/") ? withoutQuery : `/${withoutQuery}`;
}

function isInternalPrefetchPath(href: string): boolean {
  if (!href || !href.startsWith("/") || href.startsWith("//")) return false;
  if (href.startsWith("/api/") || href.startsWith("/admin")) return false;
  return !/\.(pdf|png|jpe?g|webp|svg|css|js|xml|txt|ico)$/i.test(
    href.split("?")[0] || ""
  );
}

function fetchHeadPayload(rawPathname: string): Promise<HeadPayload | null> {
  const key = normalizeCachePath(rawPathname);
  const cached = headCache.get(key);
  if (cached) return Promise.resolve(cached);

  const pending = headInFlight.get(key);
  if (pending) return pending;

  const promise = fetch(`/api/page-head/?pathname=${encodeURIComponent(key)}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as HeadPayload;
      headCache.set(key, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      headInFlight.delete(key);
    });

  headInFlight.set(key, promise);
  return promise;
}

function applyHeadPayload(data: HeadPayload) {
  const head = document.head;

  if (data.lang) {
    document.documentElement.lang = data.lang;
  }

  // Replace dynamic per-page JSON-LD schemas inside <head>
  head
    .querySelectorAll('script[type="application/ld+json"][data-khosla-head="1"]')
    .forEach((el) => el.remove());

  for (const schema of data.json_ld || []) {
    if (!schema || typeof schema !== "object") continue;
    const sc = document.createElement("script");
    sc.type = "application/ld+json";
    sc.setAttribute("data-khosla-head", "1");
    if ("_raw" in schema && typeof schema._raw === "string") {
      sc.textContent = schema._raw;
    } else {
      sc.textContent = JSON.stringify(schema);
    }
    head.appendChild(sc);
  }

  // Append new inline styles BEFORE removing old ones to avoid any unstyled frame
  const oldStyles = Array.from(head.querySelectorAll('style[data-khosla-head="1"]'));
  for (const cssText of [...(data.extra_css_contents || []), ...(data.inline_styles || [])]) {
    if (!cssText) continue;
    const style = document.createElement("style");
    style.setAttribute("data-khosla-head", "1");
    style.textContent = cssText;
    head.appendChild(style);
  }
  oldStyles.forEach((el) => el.remove());

  // Replace any remaining external stylesheets cleanly
  const oldLinks = Array.from(
    head.querySelectorAll('link[rel="stylesheet"][data-khosla-head="1"]')
  );
  const nextLinks = data.extra_css || [];
  if (nextLinks.length === 0) {
    oldLinks.forEach((el) => el.remove());
    return;
  }

  let pendingCount = nextLinks.length;
  const removeOldLinks = () => {
    pendingCount -= 1;
    if (pendingCount <= 0) {
      oldLinks.forEach((el) => el.remove());
    }
  };
  for (const href of nextLinks) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = versionCssHref(href);
    link.setAttribute("data-khosla-head", "1");
    link.onload = removeOldLinks;
    link.onerror = removeOldLinks;
    head.appendChild(link);
  }
}

export function HeadSyncOnNavigation() {
  const pathname = usePathname();
  const isInitialMount = useRef(true);

  useEffect(() => {
    const handlePreloadIntent = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const rawHref = anchor.getAttribute("href") || "";
      if (isInternalPrefetchPath(rawHref)) {
        void fetchHeadPayload(rawHref);
      }
    };

    document.addEventListener("mouseover", handlePreloadIntent, { passive: true });
    document.addEventListener("focusin", handlePreloadIntent, { passive: true });
    document.addEventListener("touchstart", handlePreloadIntent, { passive: true });

    return () => {
      document.removeEventListener("mouseover", handlePreloadIntent);
      document.removeEventListener("focusin", handlePreloadIntent);
      document.removeEventListener("touchstart", handlePreloadIntent);
    };
  }, []);

  useEffect(() => {
    // Load non-critical Font Awesome icons when idle after hydration (avoids blocking LCP & TBT)
    let idleHandle: number | null = null;
    const injectFontAwesome = () => {
      if (!document.getElementById("fa-stylesheet")) {
        const faLink = document.createElement("link");
        faLink.id = "fa-stylesheet";
        faLink.rel = "stylesheet";
        faLink.href =
          "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css";
        document.head.appendChild(faLink);
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(injectFontAwesome, { timeout: 1200 });
    } else {
      idleHandle = window.setTimeout(injectFontAwesome, 150);
    }

    // SSR already placed the initial page's <link>, <style>, and <script type="application/ld+json"> inside <head>.
    // Seed initial page CSS into memory cache so Back/Home transitions are instantaneous.
    if (isInitialMount.current) {
      isInitialMount.current = false;
      const key = normalizeCachePath(pathname || "/");
      if (!headCache.has(key)) {
        const initialJsonLd: Array<Record<string, unknown>> = [];
        document.head
          .querySelectorAll('script[type="application/ld+json"][data-khosla-head="1"]')
          .forEach((el) => {
            if (el.textContent) initialJsonLd.push({ _raw: el.textContent });
          });
        const initialLinks: string[] = [];
        document.head
          .querySelectorAll('link[rel="stylesheet"][data-khosla-head="1"]')
          .forEach((el) => {
            const href = el.getAttribute("href");
            if (href) initialLinks.push(href);
          });
        const initialStyles: string[] = [];
        document.head
          .querySelectorAll('style[data-khosla-head="1"]')
          .forEach((el) => {
            if (el.textContent) initialStyles.push(el.textContent);
          });
        headCache.set(key, {
          lang: document.documentElement.lang || undefined,
          json_ld: initialJsonLd,
          extra_css: initialLinks,
          extra_css_contents: initialStyles,
          inline_styles: [],
        });
      }
      return () => {
        if (idleHandle !== null) {
          if (typeof window.cancelIdleCallback === "function") {
            window.cancelIdleCallback(idleHandle);
          } else {
            window.clearTimeout(idleHandle);
          }
        }
      };
    }

    const cached = headCache.get(normalizeCachePath(pathname || "/"));
    if (cached) {
      applyHeadPayload(cached);
      return;
    }

    let cancelled = false;
    void fetchHeadPayload(pathname || "/").then((data) => {
      if (!cancelled && data) {
        applyHeadPayload(data);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
