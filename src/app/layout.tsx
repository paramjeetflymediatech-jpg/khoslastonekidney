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
  detectPageLanguage,
  getPageBySlug,
  getPageFaqs,
  getSiteSettings,
  mergeDynamicFaqSchema,
  pathnameToSlug,
  resolveExtraCssForHead,
} from "@/lib/content";
import { renderSnippetNodes } from "@/lib/script-snippets";
import { versionCssHref } from "@/lib/asset-href";
import "../../public/assets/css/style.css";
import "../../public/assets/css/responsive.css";
import "../../public/assets/css/home-clean-theme.css";
import "../../public/assets/css/logo-marquee.css";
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
      default: "Urologist in Ludhiana | Urology Hospital in Punjab",
      template: "%s",
    },
    description:
      "Consult experienced urologists in Ludhiana at Khosla Stone Kidney & Surgical Centre for kidney stone, gallbladder stone, and urology surgical care.",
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
  const { inlineCss: inlinedExtraCss, externalLinks: externalExtraCss } =
    resolveExtraCssForHead(extraCss);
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
  const pageLang = detectPageLanguage(currentPage);
  const gaId = (siteSettings.ga_id || "").trim();
  const gtmId = (siteSettings.gtm_id || "").trim();
  const hasValidGa = /^G-[A-Z0-9]+$/i.test(gaId) && !globalHeaderScripts.includes(gaId);
  const hasValidGtm = /^GTM-[A-Z0-9]+$/i.test(gtmId) && !globalHeaderScripts.includes(gtmId);

  return (
    <html className={`${dmSans.variable} ${lora.variable}`} lang={pageLang}>
      <head>
        <meta content="strict-origin-when-cross-origin" name="referrer" />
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

        {/* Keep <noscript> Font Awesome inside raw HTML so React 19 does not hoist it as render-blocking */}
        <noscript
          dangerouslySetInnerHTML={{
            __html:
              '<link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" rel="stylesheet" />',
          }}
        />

        {/* Dynamic per-page local stylesheets inlined directly into <head> (zero extra CSS request) */}
        {inlinedExtraCss.map((cssText, idx) => (
          <style
            key={`extra-css-${idx}`}
            data-khosla-head="1"
            dangerouslySetInnerHTML={{ __html: cssText }}
          />
        ))}
        {externalExtraCss.map((href) => (
          <link key={href} data-khosla-head="1" href={versionCssHref(href)} rel="stylesheet" />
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

        {/* Google Tag Manager & Google Analytics (gtag.js) inside <head> */}
        {hasValidGtm ? (
          <script
            id="khosla-gtm"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
            }}
          />
        ) : null}
        {hasValidGa ? (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
            />
            <script
              id="khosla-ga4"
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`,
              }}
            />
          </>
        ) : null}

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
        {hasValidGtm ? (
          <noscript>
            <iframe
              height="0"
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              style={{ display: "none", visibility: "hidden" }}
              width="0"
            />
          </noscript>
        ) : null}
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
