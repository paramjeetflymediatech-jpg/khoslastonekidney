import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DynamicFaqSection } from "@/components/DynamicFaqSection";
import { getPageBySlug, getPageFaqs, prepareMainHtml } from "@/lib/content";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPageBySlug("index");
  if (!page) return {};
  return buildPageMetadata(page);
}

export default async function HomePage() {
  const [page, faqs] = await Promise.all([
    getPageBySlug("index"),
    getPageFaqs("index"),
  ]);
  if (!page) {
    notFound();
  }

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
    </>
  );
}
