import { NextResponse } from "next/server";
import {
  detectPageLanguage,
  getPageBySlug,
  getPageFaqs,
  mergeDynamicFaqSchema,
  pathnameToSlug,
  resolveExtraCssForHead,
} from "@/lib/content";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawPathname = searchParams.get("pathname") || "/";
  const slug = pathnameToSlug(rawPathname);

  try {
    const [page, faqs] = await Promise.all([
      getPageBySlug(slug),
      getPageFaqs(slug),
    ]);
    if (!page) {
      return NextResponse.json(
        {
          json_ld: [],
          extra_css: [],
          extra_css_contents: [],
          inline_styles: [],
          head_scripts: null,
        },
        { status: 404 }
      );
    }

    const { inlineCss, externalLinks } = resolveExtraCssForHead(page.extra_css);
    return NextResponse.json(
      {
        slug: page.slug,
        lang: detectPageLanguage(page),
        json_ld: mergeDynamicFaqSchema(page.seo.json_ld, faqs),
        extra_css: externalLinks,
        extra_css_contents: inlineCss,
        inline_styles: page.content.inline_styles,
        head_scripts: page.head_scripts,
      },
      {
        headers: {
          "Cache-Control":
            "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        json_ld: [],
        extra_css: [],
        extra_css_contents: [],
        inline_styles: [],
        head_scripts: null,
      },
      { status: 500 }
    );
  }
}
