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
    featuredImage || "/assets/images/og-share-preview.webp"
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
            ? `<div class="post-featured-media"><img alt="${safeTitle}" class="post-featured-img" loading="lazy" src="${safeImg}"/></div>`
            : ""
        }<div class="post-content-body">${cleanArticleHtml}</div></article>`
    );
    return updated;
  }

  return `
<section class="blog-hero-banner" id="blogHeroBanner">
  <div aria-hidden="true" class="blog-hero-overlay-glow"></div>
  <div class="blog-hero-container">
    <nav aria-label="Breadcrumb" class="blog-breadcrumb-nav">
      <ol class="blog-breadcrumb-list">
        <li><a href="/">Home</a></li>
        <li aria-hidden="true" class="blog-breadcrumb-separator">»</li>
        <li><a href="/blog/">Clinical Blogs</a></li>
        <li aria-hidden="true" class="blog-breadcrumb-separator">»</li>
        <li aria-current="page" class="blog-breadcrumb-current">${safeTitle}</li>
      </ol>
    </nav>
    <div class="blog-hero-badge-row">
      <span class="blog-hero-cat-tag"><i class="fa-solid fa-notes-medical"></i> ${safeBadge}</span>
      <span class="blog-hero-verified-tag"><i class="fa-solid fa-circle-check" style="color:#2dd4bf;"></i> Medically Verified Publication</span>
    </div>
    <h1 class="blog-hero-main-title">${safeTitle}</h1>
    <div class="blog-hero-meta-bar">
      <div class="blog-hero-author-group">
        <img alt="${safeAuthor}" class="blog-hero-author-avatar" src="/assets/images/doctor.jpeg"/>
        <span>By <strong>${safeAuthor}</strong></span>
      </div>
      <div class="blog-hero-meta-item">
        <i class="fa-regular fa-calendar" style="color:#2dd4bf;"></i>
        <span>${safeDate}</span>
      </div>
      <div class="blog-hero-meta-item">
        <i class="fa-regular fa-clock" style="color:#2dd4bf;"></i>
        <span>${safeRead}</span>
      </div>
    </div>
  </div>
</section>
<main class="post-main-container" id="mainContent">
  <div class="post-wrap">
    <div class="post-layout-grid">
      <article class="post-article-card">
        ${
          featuredImage
            ? `<div class="post-featured-media"><img alt="${safeTitle}" class="post-featured-img" loading="lazy" src="${safeImg}"/></div>`
            : ""
        }
        <div class="post-content-body">
          ${cleanArticleHtml}
        </div>
      </article>
      <aside class="post-sidebar">
        <div class="cta-widget-box">
          <h3>Need Specialist Advice?</h3>
          <p>
            Consult Dr. Rajesh Khosla (Senior Urologist) at Khosla Stone Kidney &amp; Surgical Centre, Ludhiana.
          </p>
          <a href="/book-appointment/" class="cta-widget-btn">Book Appointment</a>
          <p style="margin:14px 0 0;font-size:13px;color:#5eead4;">
            Surgical Helpline: <a href="tel:+919878027290" style="color:#fff;font-weight:700;">+91-98780-27290</a>
          </p>
        </div>
      </aside>
    </div>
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
  const rawImg = (params.featuredImage || "").trim();
  const localPath = rawImg.startsWith("http")
    ? (() => {
        try {
          return new URL(rawImg).pathname.replace(/^\/api\/media\//i, "/");
        } catch {
          return "/assets/images/og-share-preview.webp";
        }
      })()
    : rawImg.replace(/^\/api\/media\//i, "/") || "/assets/images/og-share-preview.webp";

  return {
    title: params.title,
    author: params.author || "Dr. Rajesh Khosla",
    published_date: params.publishedDate,
    modified_date: new Date().toISOString().slice(0, 10),
    reading_time: params.readingTime || "4 min read",
    category_badge: params.categoryBadge || "Urology Insights",
    featured_image: rawImg.startsWith("http")
      ? rawImg
      : `${baseUrl}${localPath.startsWith("/") ? "" : "/"}${localPath}`,
    featured_image_local: localPath,
  };
}
