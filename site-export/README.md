# Khosla Stone Kidney Website Export (`khoslastonekidney.com`)

Complete export of pages, SEO metadata, structured data (`JSON-LD`), content, and media assets for Next.js migration.

## Directory Structure

- `pages/<category>/<slug>.json` — Structured JSON per page (`279` total fetched pages):
  - `core/` (9): `/`, `/about-us/`, `/contact-us/`, `/our-team/`, `/blog/`, `/empanelments/`, `/virtual-tour/`, `/video/`, `/book-appointment/`
  - `location/` (7): `/best-urologist-near-moga/`, `/best-urologist-near-bathinda/`, `/best-urologist-near-barnala/`, `/best-urologist-near-patiala/`, `/best-urologist-near-jagraon/`, `/best-urologist-near-firozpur/`, `/urologist-in-srinagar/`
  - `specialty/` (16): `/rirs/`, `/mini-pcnl/`, `/pcnl/`, `/holep-for-prostate-enlargement/`, `/semirigid-ureteroscopy/`, `/trans-urethral-surgery/`, `/laparoscopic-cholecystectomy/`, `/gallbladder-stone-treatment/`, `/laparoscopic-hernia-repair/`, `/laparoscopic-appendicectomy/`, `/laparoscopic-hysterectomy/`, `/laparoscopic-urology/`, `/endourology/`, `/erectile-dysfunction-treatment/`, `/advanced-urology/`, `/laparoscopic-and-general-surgery/`
  - `blog/` (243): All dynamic blog articles (each includes `content.article_meta` and `content.article_html`)
  - `other/` (4): Extra discovered internal URLs (`/2022/08/`, `/contact`, `/l`, `/pandit-shri-cham-mishra-told-how-dr-rajendra-khosla-freed-him-from-the-problem-of-kidney-stones/`)
- `raw-html/<category>/<slug>.html` — Exact raw HTML responses for every fetched page (`279` files).
- `public/` — All downloaded media and local static assets (`390` files on disk, `~64 MB` total), mirroring their root URL paths (`/assets/...`, `/wp-content/...`, `/uploads/...`, `/favicon.ico`, plus `/external-media/...` for YouTube thumbnails and external assets). You can copy `public/` directly into your Next.js `public/` directory.
- `pages-index.json` — Index of all `279` pages with `url`, `final_url`, `slug`, `category`, `title`, `description`, `canonical`, `h1`, `word_count`, `image_count`, and file paths.
- `blogs-summary.json` — Clean summary list of all `242` non-redirect blog posts (title, slug, SEO title, description, author, dates, reading time, featured image, word count).
- `global.json` — Extracted header HTML/links, footer HTML/links/text, and floating WhatsApp widget markup.
- `sitemap.json` — Parsed `sitemap.xml` entries (`275` URLs) with `lastmod`, `changefreq`, `priority`, and category.
- `redirects.json` — `6` server-side redirects discovered during crawl (ready to map into `next.config.ts` / `next.config.mjs`).
- `migration-manifest.json` — Full crawl summary, downloaded media inventory, and `8` legacy 404 asset URLs detected on the live site.
