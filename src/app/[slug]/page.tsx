import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { DynamicFaqSection } from "@/components/DynamicFaqSection";
import { RelatedBlogsSection } from "@/components/RelatedBlogsSection";
import {
  getPageBySlug,
  getPageFaqs,
  getRedirectMatch,
  getRelatedBlogs,
  getTopicMatchedBlogs,
  prepareMainHtml,
} from "@/lib/content";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPageBySlug(slug);
  if (!page) return {};
  return buildPageMetadata(page);
}

export default async function DynamicSitePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [page, faqs] = await Promise.all([
    getPageBySlug(slug),
    getPageFaqs(slug),
  ]);

  if (!page) {
    const redir = await getRedirectMatch(`/${slug}/`);
    if (redir) {
      if (redir.permanent) permanentRedirect(redir.destination);
      redirect(redir.destination);
    }
    notFound();
  }

  const relatedBlogs =
    page.category === "blog"
      ? await getRelatedBlogs(page.slug, 6)
      : page.category === "specialty" || page.category === "location"
      ? await getTopicMatchedBlogs(
          page.slug,
          page.content.h1 || page.seo.title,
          6
        )
      : [];

  const { html: contentHtml, hasInlineFaqContainer } = prepareMainHtml(
    page,
    faqs
  );

  return (
    <>
      <div dangerouslySetInnerHTML={{ __html: contentHtml }} />
      {!hasInlineFaqContainer && faqs.length > 0 ? (
        <DynamicFaqSection faqs={faqs} />
      ) : null}
      {relatedBlogs.length > 0 ? (
        <RelatedBlogsSection blogs={relatedBlogs} />
      ) : null}
    </>
  );
}
