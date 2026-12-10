import { NextResponse } from "next/server";
import {
  getPageBySlug,
  getPageFaqs,
  mergeDynamicFaqSchema,
  pathnameToSlug,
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
        { json_ld: [], extra_css: [], inline_styles: [], head_scripts: null },
        { status: 404 }
      );
    }

    return NextResponse.json({
      slug: page.slug,
      json_ld: mergeDynamicFaqSchema(page.seo.json_ld, faqs),
      extra_css: page.extra_css,
      inline_styles: page.content.inline_styles,
      head_scripts: page.head_scripts,
    });
  } catch {
    return NextResponse.json(
      { json_ld: [], extra_css: [], inline_styles: [], head_scripts: null },
      { status: 500 }
    );
  }
}
