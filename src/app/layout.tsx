import type { Metadata } from "next";
import { DM_Sans, Lora } from "next/font/google";
import { headers } from "next/headers";
import { HeadSyncOnNavigation } from "@/components/HeadSyncOnNavigation";
import { JsonLdScripts } from "@/components/JsonLdScripts";
import { PageInteractiveEnhancer } from "@/components/PageInteractiveEnhancer";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import {
  getPageBySlug,
  getPageFaqs,
  getSiteSettings,
  mergeDynamicFaqSchema,
  pathnameToSlug,
} from "@/lib/content";
import { renderSnippetNodes } from "@/lib/script-snippets";
import "./globals.css";

export const dynamic = "force-dynamic";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-dm-sans",
});

const lora = Lora({
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-lora",
});

export async function generateMetadata(): Promise<Metadata> {
  let siteUrl = "https://khoslastonekidney.com";
  let googleVerification = "x1qHkGPcsywQ2Thds_I0-t8Kj9jSD2IvpKD61qPeKMA";
  try {
    const settings = await getSiteSettings();
    if (settings.site_url) siteUrl = settings.site_url;
    if (settings.google_site_verification) {
      googleVerification = settings.google_site_verification;
    }
  } catch {
    // fallback if DB unavailable during build-time check
  }

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: "Best Urologist in Ludhiana | Urology Hospital Near Punjab",
      template: "%s",
    },
    description:
      "Find the best urologist in Ludhiana at Punjab's top urology hospital, where you can get treatment for kidney stones, gallbladder stones, and other problems.",
    icons: {
      icon: [
        { url: "/assets/images/logo/favicon.png", type: "image/png" },
        { url: "/favicon.ico", rel: "shortcut icon" },
      ],
      apple: [{ url: "/assets/images/logo/favicon.png", sizes: "180x180" }],
    },
    verification: {
      google: googleVerification,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const headerStore = await headers();
  const pathname = headerStore.get("x-pathname") || "/";
  const isAdminRoute = pathname.startsWith("/admin");

  if (isAdminRoute) {
    return (
      <html className={`${dmSans.variable} ${lora.variable}`} lang="en">
        <body className="admin-body">{children}</body>
      </html>
    );
  }

  const slug = pathnameToSlug(pathname);

  let currentPage = null;
  let pageFaqs = [] as Awaited<ReturnType<typeof getPageFaqs>>;
  let siteSettings: Record<string, string> = {};
  try {
    [currentPage, pageFaqs, siteSettings] = await Promise.all([
      getPageBySlug(slug),
      getPageFaqs(slug),
      getSiteSettings(),
    ]);
  } catch {
    currentPage = null;
    pageFaqs = [];
    siteSettings = {};
  }

  const extraCss = currentPage?.extra_css || [];
  const inlineStyles = currentPage?.content.inline_styles || [];
  const jsonLdSchemas = mergeDynamicFaqSchema(
    currentPage?.seo.json_ld || [],
    pageFaqs
  );
  const headScripts = currentPage?.head_scripts || "";
  const globalHeaderScripts = siteSettings.global_header_scripts || "";
  const globalFooterScripts = siteSettings.global_footer_scripts || "";
  const turnstileEnabled = siteSettings.turnstile_enabled !== "false";
  const turnstileSiteKey = (
    siteSettings.turnstile_site_key ||
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
    ""
  ).trim();

  return (
    <html className={`${dmSans.variable} ${lora.variable}`} lang="en">
      <head>
        <link crossOrigin="anonymous" href="https://cdnjs.cloudflare.com" rel="preconnect" />
        {slug === "index" ? (
          <>
            <link
              as="image"
              fetchPriority="high"
              href="/assets/images/banner/banner1-mobile.webp"
              media="(max-width: 768px)"
              rel="preload"
            />
            <link
              as="image"
              fetchPriority="high"
              href="/assets/images/banner/banner1.webp"
              media="(min-width: 769px)"
              rel="preload"
            />
          </>
        ) : null}

        <link href="/assets/css/style.css" rel="stylesheet" />
        <link href="/assets/css/responsive.css" rel="stylesheet" />
        <link href="/assets/css/home-clean-theme.css" rel="stylesheet" />

        {/* Non-blocking delivery for below-the-fold marquee CSS and external Font Awesome */}
        <link
          href="/assets/css/logo-marquee.css"
          id="marquee-stylesheet"
          media="print"
          rel="stylesheet"
        />
        <link
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
          id="fa-stylesheet"
          media="print"
          rel="stylesheet"
        />
        <noscript>
          <link href="/assets/css/logo-marquee.css" rel="stylesheet" />
          <link
            href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css"
            rel="stylesheet"
          />
        </noscript>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){["marquee-stylesheet","fa-stylesheet"].forEach(function(id){var el=document.getElementById(id);if(!el)return;if(el.sheet)el.media="all";else el.addEventListener("load",function(){el.media="all";});});})();`,
          }}
        />

        {/* Dynamic per-page stylesheets from MySQL (kept strictly in <head>) */}
        {extraCss.map((href) => (
          <link key={href} data-khosla-head="1" href={href} rel="stylesheet" />
        ))}

        {/* Dynamic per-page CSS styles from MySQL (kept strictly in <head>) */}
        {inlineStyles.map((cssText, idx) => (
          <style
            key={`page-style-${idx}`}
            data-khosla-head="1"
            dangerouslySetInnerHTML={{ __html: cssText }}
          />
        ))}

        {/* Dynamic JSON-LD structured data schemas from MySQL (kept strictly in <head>) */}
        <JsonLdScripts schemas={jsonLdSchemas} />

        {/* Global Header Scripts configured in Admin Panel */}
        {renderSnippetNodes(globalHeaderScripts, "head", "global-head")}

        {/* Optional custom per-page head scripts from MySQL */}
        {renderSnippetNodes(headScripts, "head", "page-head", {
          "data-khosla-head": "1",
        })}

        {/* Client-side guard for malformed fragments (e.g. /##, /#, /#??) which browsers never send to the server */}
        <script
          data-khosla-head="1"
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=window.location.pathname;if(p==="/404/"||p==="/404")return;var h=window.location.href,hs=window.location.hash;if(h.indexOf("#")!==-1){if(!hs||hs.indexOf("#",1)!==-1||(hs.indexOf(":~:text=")!==1&&!/^#[a-zA-Z0-9_-]+$/.test(hs))){window.location.replace("/404/");}}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <SiteHeader />
        <div className="page-content-root">{children}</div>
        <WhatsAppFloat />
        <SiteFooter />
        <HeadSyncOnNavigation />
        <PageInteractiveEnhancer
          turnstileEnabled={turnstileEnabled}
          turnstileSiteKey={turnstileSiteKey}
        />

        {/* Global Footer Scripts configured in Admin Panel */}
        {renderSnippetNodes(globalFooterScripts, "footer", "global-footer")}
      </body>
    </html>
  );
}
