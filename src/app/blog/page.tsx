import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}): Promise<Metadata> {
  const { page: rawPage } = await searchParams;
  const page = await getPageBySlug("blog");
  if (!page) return {};
  const meta = buildPageMetadata(page);
  const pageNum = Math.max(1, Number.parseInt(rawPage || "1", 10) || 1);
  if (pageNum > 1) {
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
  return meta;
}

export default async function BlogHubPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ page: rawPage }, page, blogs, faqs] = await Promise.all([
    searchParams,
    getPageBySlug("blog"),
    getBlogsSummary(),
    getPageFaqs("blog"),
  ]);
  if (!page) {
    notFound();
  }

  const totalPages = Math.max(1, Math.ceil(blogs.length / BLOG_PAGE_SIZE));
  const requestedPage = Number.parseInt(rawPage || "1", 10);
  const initialPage =
    Number.isFinite(requestedPage) && requestedPage >= 1
      ? Math.min(requestedPage, totalPages)
      : 1;

  const { html: contentHtml } = prepareMainHtml(page, faqs);
  const mainIndex = contentHtml.indexOf("<main");
  const heroHtml = mainIndex !== -1 ? contentHtml.slice(0, mainIndex) : "";

  return (
    <>
      {heroHtml ? <div dangerouslySetInnerHTML={{ __html: heroHtml }} /> : null}
      <BlogHubClient blogs={blogs} initialPage={initialPage} />
      {faqs.length > 0 ? <DynamicFaqSection faqs={faqs} /> : null}
    </>
  );
}
