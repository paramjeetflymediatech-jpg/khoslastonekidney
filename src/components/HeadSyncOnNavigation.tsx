"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { versionCssHref } from "@/lib/asset-href";

interface HeadPayload {
  json_ld?: Array<Record<string, unknown>>;
  extra_css?: string[];
  inline_styles?: string[];
}

export function HeadSyncOnNavigation() {
  const pathname = usePathname();
  const isInitialMount = useRef(true);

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
    // Only sync <head> dynamically after client-side <Link> route transitions.
    if (isInitialMount.current) {
      isInitialMount.current = false;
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

    let cancelled = false;
    const syncHead = async () => {
      try {
        const res = await fetch(
          `/api/page-head/?pathname=${encodeURIComponent(pathname || "/")}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as HeadPayload;
        if (cancelled) return;

        const head = document.head;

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

        // Replace dynamic per-page extra stylesheets inside <head>
        head
          .querySelectorAll('link[rel="stylesheet"][data-khosla-head="1"]')
          .forEach((el) => el.remove());

        for (const href of data.extra_css || []) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = versionCssHref(href);
          link.setAttribute("data-khosla-head", "1");
          head.appendChild(link);
        }

        // Replace dynamic per-page inline <style> blocks inside <head>
        head
          .querySelectorAll('style[data-khosla-head="1"]')
          .forEach((el) => el.remove());

        for (const cssText of data.inline_styles || []) {
          const style = document.createElement("style");
          style.setAttribute("data-khosla-head", "1");
          style.textContent = cssText;
          head.appendChild(style);
        }
      } catch {
        // ignore abort/network error on fast navigation
      }
    };

    syncHead();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return null;
}
