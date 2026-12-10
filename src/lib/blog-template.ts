import type { ArticleMeta } from "@/types/site";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function normalizeInnerArticleHtml(raw: string): string {
  let inner = raw.trim();
  const articleWrapMatch = inner.match(/^<article\b[^>]*>([\s\S]*)<\/article>$/i);
  if (articleWrapMatch) {
    inner = articleWrapMatch[1].trim();
  }
  inner = inner
    .replace(
      /^<div\s+class=["']post-featured-(?:media|image)["'][^>]*>[\s\S]*?<\/div>\s*/i,
      ""
    )
    .trim();
  const bodyWrapMatch = inner.match(
    /^<div\s+class=["']post-(?:content|article)-body["'][^>]*>([\s\S]*)<\/div>$/i
  );
  if (bodyWrapMatch) {
    inner = bodyWrapMatch[1].trim();
  }
  return inner;
}

export function buildBlogMainHtml(params: {
  slug: string;
  title: string;
  author: string;
  publishedDate: string;
  readingTime: string;
  categoryBadge: string;
  featuredImage: string;
  articleHtml: string;
  existingMainHtml?: string | null;
}): string {
  const {
    title,
    author,
    publishedDate,
    readingTime,
    categoryBadge,
    featuredImage,
    articleHtml,
    existingMainHtml,
  } = params;

  const cleanArticleHtml = normalizeInnerArticleHtml(articleHtml);
  const safeTitle = escapeHtml(title);
  const safeAuthor = escapeHtml(author || "Dr. Rajesh Khosla");
  const safeDate = escapeHtml(publishedDate);
  const safeRead = escapeHtml(readingTime || "4 min read");
  const safeBadge = escapeHtml(categoryBadge || "Urology Insights");
  const safeImg = escapeHtml(
    featuredImage || "/assets/images/og-share-preview.png"
  );

  // If updating an existing blog post that already has the hospital's rich sidebar/layout,
  // update its hero H1, badge, date, featured image, and <article> content cleanly while keeping sidebar intact.
  if (
    existingMainHtml &&
    existingMainHtml.includes("<article") &&
    existingMainHtml.includes("blog-hero-banner")
  ) {
    let updated = existingMainHtml;
    updated = updated.replace(
      /<h1([^>]*)>[\s\S]*?<\/h1>/i,
      (_m, attrs: string) => `<h1${attrs}>${safeTitle}</h1>`
    );
    updated = updated.replace(
      /<article([^>]*)>[\s\S]*?<\/article>/i,
      (_m, attrs: string) =>
        `<article${attrs}>${
          featuredImage
            ? `<div class="post-featured-image" style="margin-bottom:24px;"><img src="${safeImg}" alt="${safeTitle}" style="width:100%;height:auto;border-radius:12px;object-fit:cover;max-height:460px;" /></div>`
            : ""
        }<div class="post-article-body">${cleanArticleHtml}</div></article>`
    );
    return updated;
  }

  return `
<section class="blog-hero-banner" id="blogHeroBanner">
  <div class="blog-hero-container">
    <nav aria-label="Breadcrumb" class="blog-breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">»</span>
      <a href="/blog/">Clinical Blogs</a>
      <span aria-hidden="true">»</span>
      <span>${safeTitle}</span>
    </nav>
    <div class="blog-hero-badges">
      <span class="blog-badge">${safeBadge}</span>
      <span class="blog-verified-pill">Medically Verified Publication</span>
    </div>
    <h1 class="blog-hero-title">${safeTitle}</h1>
    <div class="blog-hero-meta">
      <span>By <strong>${safeAuthor}</strong></span>
      <span aria-hidden="true">•</span>
      <span>${safeDate}</span>
      <span aria-hidden="true">•</span>
      <span>${safeRead}</span>
    </div>
  </div>
</section>
<main class="post-main-container" id="mainContent">
  <div class="post-wrap">
    <article class="post-article-card">
      ${
        featuredImage
          ? `<div class="post-featured-image" style="margin-bottom:24px;"><img src="${safeImg}" alt="${safeTitle}" style="width:100%;height:auto;border-radius:12px;object-fit:cover;max-height:460px;" /></div>`
          : ""
      }
      <div class="post-article-body">
        ${cleanArticleHtml}
      </div>
    </article>
    <aside class="post-sidebar">
      <div class="sidebar-cta-card" style="background:#082836;color:#fff;padding:24px;border-radius:14px;">
        <h3 style="margin:0 0 10px;color:#fff;font-size:20px;">Need Specialist Advice?</h3>
        <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px;line-height:1.6;">
          Consult Dr. Rajesh Khosla (Senior Urologist) at Khosla Stone Kidney &amp; Surgical Centre, Ludhiana.
        </p>
        <a href="/book-appointment/" class="btn-appointment" style="width:100%;justify-content:center;">Book Appointment</a>
        <p style="margin:14px 0 0;font-size:13px;color:#5eead4;">
          Surgical Helpline: <a href="tel:+919878027290" style="color:#fff;font-weight:700;">+91-98780-27290</a>
        </p>
      </div>
    </aside>
  </div>
</main>`.trim();
}

export function buildBlogPostingSchema(params: {
  url: string;
  title: string;
  description: string;
  author: string;
  publishedDate: string;
  featuredImage: string;
  siteUrl?: string;
}): Array<Record<string, unknown>> {
  const baseUrl = (params.siteUrl || "https://khoslastonekidney.com").replace(
    /\/+$/,
    ""
  );
  const imgUrl = params.featuredImage.startsWith("http")
    ? params.featuredImage
    : `${baseUrl}${params.featuredImage.startsWith("/") ? "" : "/"}${
        params.featuredImage || "assets/images/og-share-preview.png"
      }`;

  return [
    {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: params.title,
      description: params.description,
      image: imgUrl,
      author: {
        "@type": "Person",
        name: params.author || "Dr. Rajesh Khosla",
      },
      publisher: {
        "@type": "Organization",
        name: "Khosla Stone Kidney & Surgical Centre",
        logo: {
          "@type": "ImageObject",
          url: `${baseUrl}/assets/images/logo/logo-khosla.webp`,
        },
      },
      datePublished: params.publishedDate,
      dateModified: new Date().toISOString().slice(0, 10),
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": params.url,
      },
    },
  ];
}

export function buildArticleMeta(params: {
  title: string;
  author: string;
  publishedDate: string;
  readingTime: string;
  categoryBadge: string;
  featuredImage: string;
  siteUrl?: string;
}): ArticleMeta {
  const baseUrl = (params.siteUrl || "https://khoslastonekidney.com").replace(
    /\/+$/,
    ""
  );
  const localPath = params.featuredImage.startsWith("http")
    ? (() => {
        try {
          return new URL(params.featuredImage).pathname;
        } catch {
          return "/assets/images/og-share-preview.png";
        }
      })()
    : params.featuredImage || "/assets/images/og-share-preview.png";

  return {
    title: params.title,
    author: params.author || "Dr. Rajesh Khosla",
    published_date: params.publishedDate,
    modified_date: new Date().toISOString().slice(0, 10),
    reading_time: params.readingTime || "4 min read",
    category_badge: params.categoryBadge || "Urology Insights",
    featured_image: params.featuredImage.startsWith("http")
      ? params.featuredImage
      : `${baseUrl}${localPath.startsWith("/") ? "" : "/"}${localPath}`,
    featured_image_local: localPath,
  };
}
