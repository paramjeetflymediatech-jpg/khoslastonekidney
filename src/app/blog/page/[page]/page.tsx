import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BlogHubClient } from "@/components/BlogHubClient";
import { DynamicFaqSection } from "@/components/DynamicFaqSection";
import { BLOG_PAGE_SIZE } from "@/lib/blog-constants";
import {
  getBlogsSummary,
  getPageBySlug,
  getPageFaqs,
  prepareMainHtml,
} from "@/lib/content";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ page: string }>;
}): Promise<Metadata> {
  const { page: rawParam } = await params;
  const pageNum = Number.parseInt(rawParam, 10);
  if (!Number.isFinite(pageNum) || pageNum < 2) return {};

  const page = await getPageBySlug("blog");
  if (!page) return {};
  const meta = buildPageMetadata(page);
  const baseTitle =
    typeof meta.title === "object" && meta.title && "absolute" in meta.title
      ? String(meta.title.absolute)
      : "Clinical Blogs | Khosla Stone Kidney & Surgical Centre";

  return {
    ...meta,
    title: { absolute: `${baseTitle} — Page ${pageNum}` },
    alternates: { canonical: `/blog/page/${pageNum}/` },
  };
}

export default async function BlogPaginatedPage({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const { page: rawParam } = await params;
  if (!/^\d+$/.test(rawParam)) {
    notFound();
  }
  const pageNum = Number.parseInt(rawParam, 10);
  if (pageNum === 1) {
    permanentRedirect("/blog/");
  }

  const [page, blogs, faqs] = await Promise.all([
    getPageBySlug("blog"),
    getBlogsSummary(),
    getPageFaqs("blog"),
  ]);
  if (!page) {
    notFound();
  }

  const totalPages = Math.max(1, Math.ceil(blogs.length / BLOG_PAGE_SIZE));
  if (pageNum < 2 || pageNum > totalPages) {
    notFound();
  }

  const { html: contentHtml } = prepareMainHtml(page, faqs);
  const mainIndex = contentHtml.indexOf("<main");
  const heroHtml = mainIndex !== -1 ? contentHtml.slice(0, mainIndex) : "";

  return (
    <>
      {heroHtml ? <div dangerouslySetInnerHTML={{ __html: heroHtml }} /> : null}
      <BlogHubClient blogs={blogs} initialPage={pageNum} />
      {faqs.length > 0 ? <DynamicFaqSection faqs={faqs} /> : null}
    </>
  );
}
