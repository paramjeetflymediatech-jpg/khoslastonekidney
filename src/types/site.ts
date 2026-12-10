export interface HeadingItem {
  level: "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
  text: string;
  id?: string | null;
}

export interface PageImage {
  src: string;
  resolved_url: string;
  local_path: string;
  alt: string;
  title: string;
  width?: string | null;
  height?: string | null;
  loading?: string | null;
  downloaded?: boolean;
}

export interface ArticleMeta {
  title?: string;
  author?: string;
  published_date?: string | null;
  modified_date?: string | null;
  reading_time?: string | null;
  category_badge?: string | null;
  featured_image?: string | null;
  featured_image_local?: string | null;
  hero_meta_text?: string;
}

export interface PageSeo {
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  robots: string;
  og: Record<string, string>;
  twitter: Record<string, string>;
  other_meta: Record<string, string>;
  json_ld: Array<Record<string, unknown>>;
}

export interface PageData {
  url: string;
  final_url: string;
  slug: string;
  category: "core" | "location" | "specialty" | "blog" | "other";
  status_code: number;
  sitemap?: {
    url: string;
    slug: string;
    category: string;
    lastmod: string;
    changefreq: string;
    priority: string;
  } | null;
  seo: PageSeo;
  content: {
    h1: string;
    headings: HeadingItem[];
    breadcrumbs: string[];
    word_count: number;
    text: string;
    main_html: string;
    inline_styles: string[];
    inline_scripts: Array<{ src?: string | null; content: string }>;
    article_meta?: ArticleMeta;
    article_html?: string;
  };
  media: {
    images: PageImage[];
    background_images: Array<{ url: string; local_path: string }>;
    embeds: Array<{
      tag: string;
      src: string;
      resolved_url?: string | null;
      title?: string | null;
      id?: string | null;
    }>;
    documents: Array<{
      href: string;
      resolved_url: string;
      local_path: string;
      text: string;
    }>;
    video_links_in_scripts: string[];
    stylesheets: string[];
  };
  links: {
    internal: Array<{ href: string; resolved_url: string; text: string }>;
    external: Array<{ href: string; text: string }>;
  };
}

export interface PageIndexItem {
  url: string;
  final_url: string;
  slug: string;
  category: "core" | "location" | "specialty" | "blog" | "other";
  status_code: number;
  title: string;
  description: string;
  canonical: string;
  h1: string;
  word_count: number;
  image_count: number;
  json_path: string;
  raw_html_path: string;
  is_redirect?: boolean;
}

export interface SitemapEntry {
  url: string;
  slug: string;
  category: string;
  lastmod: string;
  changefreq: string;
  priority: string;
}

export interface BlogSummaryItem {
  slug: string;
  url: string;
  title: string;
  seo_title: string;
  description: string;
  published_date: string | null;
  modified_date: string | null;
  author: string;
  reading_time: string | null;
  featured_image: string | null;
  featured_image_local: string | null;
  category_badge?: string | null;
  word_count: number;
  json_path: string;
}

export interface FaqItem {
  id: number;
  page_slug: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: number;
}
