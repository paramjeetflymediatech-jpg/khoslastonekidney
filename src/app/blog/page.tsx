import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogHubClient } from "@/components/BlogHubClient";
import { DynamicFaqSection } from "@/components/DynamicFaqSection";
import {
  getBlogsSummary,
  getPageBySlug,
  getPageFaqs,
  prepareMainHtml,
} from "@/lib/content";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPageBySlug("blog");
  if (!page) return {};
  return buildPageMetadata(page);
}

export default async function BlogHubPage() {
  const [page, blogs, faqs] = await Promise.all([
    getPageBySlug("blog"),
    getBlogsSummary(),
    getPageFaqs("blog"),
  ]);
  if (!page) {
    notFound();
  }

  const { html: contentHtml } = prepareMainHtml(page, faqs);
  const mainIndex = contentHtml.indexOf("<main");
  const heroHtml = mainIndex !== -1 ? contentHtml.slice(0, mainIndex) : "";

  return (
    <>
      {heroHtml ? <div dangerouslySetInnerHTML={{ __html: heroHtml }} /> : null}
      <BlogHubClient blogs={blogs} />
      {faqs.length > 0 ? <DynamicFaqSection faqs={faqs} /> : null}
    </>
  );
}
