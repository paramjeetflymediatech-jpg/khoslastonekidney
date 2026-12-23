import type { Metadata } from "next";
import { detectPageLanguage } from "@/lib/content";
import type { PageData } from "@/types/site";

const SITE_URL = "https://khoslastonekidney.com";
const DEFAULT_OG_IMAGE = "/assets/images/og-share-preview.webp";

function toLocalOrAbsoluteImage(rawUrl?: string): string {
  if (!rawUrl) return DEFAULT_OG_IMAGE;
  try {
    const parsed = new URL(rawUrl, SITE_URL);
    if (parsed.hostname.endsWith("khoslastonekidney.com")) {
      return parsed.pathname.startsWith("/") ? parsed.pathname : `/${parsed.pathname}`;
    }
    return parsed.toString();
  } catch {
    return DEFAULT_OG_IMAGE;
  }
}

export function buildPageMetadata(page: PageData): Metadata {
  const seo = page.seo;
  const title = seo.title || page.content.h1 || "Khosla Stone Kidney & Surgical Centre";
  const description =
    seo.description ||
    "Khosla Stone Kidney & Surgical Centre in Ludhiana, Punjab — advanced urology, laser kidney stone treatment, and laparoscopic surgery.";

  const canonicalPath = (() => {
    const raw = seo.canonical || page.final_url || page.url;
    try {
      const parsed = new URL(raw, SITE_URL);
      return parsed.pathname.endsWith("/") ? parsed.pathname : `${parsed.pathname}/`;
    } catch {
      return "/";
    }
  })();

  const ogImage = toLocalOrAbsoluteImage(
    seo.og["og:image"] || seo.og["og:image:secure_url"]
  );
  const twitterImage = toLocalOrAbsoluteImage(seo.twitter["twitter:image"] || ogImage);

  const isArticle =
    page.category === "blog" || seo.og["og:type"] === "article";

  const keywordList = seo.keywords
    ? seo.keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
    : undefined;

  const noIndex = seo.robots.toLowerCase().includes("noindex");
  const noFollow = seo.robots.toLowerCase().includes("nofollow");
  const pageLang = detectPageLanguage(page);
  const ogLocale =
    pageLang === "hi" ? "hi_IN" : pageLang === "pa" ? "pa_IN" : "en_IN";

  return {
    title: {
      absolute: title,
    },
    description,
    keywords: keywordList,
    alternates: {
      canonical: canonicalPath,
    },
    robots: {
      index: !noIndex,
      follow: !noFollow,
      googleBot: {
        index: !noIndex,
        follow: !noFollow,
      },
    },
    openGraph: {
      title: seo.og["og:title"] || title,
      description: seo.og["og:description"] || description,
      url: `${SITE_URL}${canonicalPath}`,
      siteName: seo.og["og:site_name"] || "Khosla Stone Kidney & Surgical Centre",
      type: isArticle ? "article" : "website",
      locale: ogLocale,
      images: [
        {
          url: ogImage,
          width: Number(seo.og["og:image:width"]) || 1200,
          height: Number(seo.og["og:image:height"]) || 630,
          alt: seo.og["og:image:alt"] || title,
        },
      ],
      ...(isArticle && page.content.article_meta?.published_date
        ? {
            publishedTime: page.content.article_meta.published_date,
            modifiedTime:
              page.content.article_meta.modified_date ||
              page.content.article_meta.published_date,
            authors: page.content.article_meta.author
              ? [page.content.article_meta.author]
              : undefined,
          }
        : {}),
    },
    twitter: {
      card:
        (seo.twitter["twitter:card"] as "summary_large_image" | "summary") ||
        "summary_large_image",
      title: seo.twitter["twitter:title"] || title,
      description: seo.twitter["twitter:description"] || description,
      images: [twitterImage],
    },
  };
}
