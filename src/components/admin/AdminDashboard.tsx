"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const BlogCkEditor = dynamic(
  () => import("@/components/admin/BlogCkEditor").then((m) => m.BlogCkEditor),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          border: "1px solid var(--adm-border-strong)",
          borderRadius: "9px",
          padding: "24px",
          minHeight: "360px",
          background: "#f8fafc",
          color: "#64748b",
          fontSize: "14px",
        }}
      >
        Loading CKEditor...
      </div>
    ),
  }
);
import {
  IconBlog,
  IconClose,
  IconDashboard,
  IconFaq,
  IconInquiry,
  IconMedia,
  IconMenu,
  IconPages,
  IconRedirect,
  IconRefresh,
  IconSettings,
} from "@/components/admin/AdminIcons";
import { PageFaqsManager } from "@/components/admin/PageFaqsManager";
import { PaginationBar } from "@/components/admin/PaginationBar";

type SectionKey =
  | "overview"
  | "blogs"
  | "faqs"
  | "pages"
  | "inquiries"
  | "redirects"
  | "media"
  | "settings";

type EditorTab = "seo" | "head" | "content" | "faqs" | "sitemap";
type BlogEditorTab = "article" | "seo" | "head" | "faqs" | "sitemap";

interface OverviewData {
  totalPages: number;
  categories: Record<string, number>;
  seoAudit: {
    missing_title: number;
    missing_desc: number;
    missing_h1: number;
    missing_schema: number;
  };
  inquiries: { total: number; newCount: number };
  redirectsCount: number;
  faqsCount: number;
  recentInquiries: Array<{
    id: number;
    inquiry_ref: string;
    form_type: string;
    name: string;
    phone: string;
    city: string | null;
    service: string | null;
    status: string;
    created_at: string;
  }>;
}

interface PageListItem {
  id: number;
  slug: string;
  url: string;
  category: string;
  seo_title: string;
  seo_description: string;
  canonical_url: string;
  h1: string;
  word_count: number;
  schema_count: number;
  sitemap_priority: string | number;
  updated_at: string;
}

interface EditablePage {
  isNew?: boolean;
  slug: string;
  category: string;
  h1: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  canonical_url: string;
  robots: string;
  og_json_str: string;
  twitter_json_str: string;
  json_ld_str: string;
  extra_css_str: string;
  inline_styles_str: string;
  head_scripts: string;
  main_html: string;
  sitemap_lastmod: string;
  sitemap_changefreq: string;
  sitemap_priority: string;
}

interface BlogListItem {
  id: number;
  slug: string;
  url: string;
  title: string;
  seo_title: string;
  seo_description: string;
  author: string;
  published_date: string;
  reading_time: string;
  category_badge: string;
  featured_image: string;
  word_count: number;
  updated_at: string;
}

interface EditableBlog {
  isNew?: boolean;
  slug: string;
  title: string;
  author: string;
  published_date: string;
  reading_time: string;
  category_badge: string;
  featured_image: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  canonical_url: string;
  robots: string;
  head_scripts: string;
  og_json_str: string;
  twitter_json_str: string;
  json_ld_str: string;
  sitemap_lastmod: string;
  sitemap_changefreq: string;
  sitemap_priority: string;
  article_html: string;
}

interface FaqRowItem {
  id: number;
  page_slug: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: number;
}

interface EditableFaq {
  id?: number;
  page_slug: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
}

interface InquiryRow {
  id: number;
  inquiry_ref: string;
  form_type: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  service: string | null;
  preferred_date: string | null;
  message: string | null;
  status: "new" | "contacted" | "scheduled" | "closed";
  admin_notes: string | null;
  created_at: string;
}

interface RedirectRow {
  id: number;
  source_path: string;
  destination_path: string;
  permanent: number;
}

interface MediaFile {
  path: string;
  name: string;
  bytes: number;
}

function parseJsonSafe(raw: unknown, fallback: unknown) {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }
  return raw;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

async function readJsonSafe<T = Record<string, unknown>>(
  res: Response
): Promise<T & { error?: string }> {
  try {
    return (await res.json()) as T & { error?: string };
  } catch {
    return {} as T & { error?: string };
  }
}

export function AdminDashboard({
  username,
  role,
}: {
  username: string;
  role: string;
}) {
  const router = useRouter();
  const [section, setSection] = useState<SectionKey>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Overview
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [overviewInqLimit, setOverviewInqLimit] = useState(5);
  const [overviewInqOffset, setOverviewInqOffset] = useState(0);

  // Blogs
  const [blogs, setBlogs] = useState<BlogListItem[]>([]);
  const [blogsTotal, setBlogsTotal] = useState(0);
  const [blogSearch, setBlogSearch] = useState("");
  const [blogLimit, setBlogLimit] = useState(10);
  const [blogOffset, setBlogOffset] = useState(0);
  const [editingBlog, setEditingBlog] = useState<EditableBlog | null>(null);
  const [blogTab, setBlogTab] = useState<BlogEditorTab>("article");
  const [blogEditorMode, setBlogEditorMode] = useState<"ck" | "html" | "preview">("ck");
  const [savingBlog, setSavingBlog] = useState(false);

  // FAQs
  const [faqs, setFaqs] = useState<FaqRowItem[]>([]);
  const [faqsTotal, setFaqsTotal] = useState(0);
  const [faqSlugFilter, setFaqSlugFilter] = useState("all");
  const [faqSearch, setFaqSearch] = useState("");
  const [faqLimit, setFaqLimit] = useState(10);
  const [faqOffset, setFaqOffset] = useState(0);
  const [availableSlugs, setAvailableSlugs] = useState<string[]>([
    "global",
    "index",
    "rirs",
    "pcnl",
    "gallbladder-stone-treatment",
    "urologist-in-srinagar",
  ]);
  const [editingFaq, setEditingFaq] = useState<EditableFaq | null>(null);
  const [savingFaq, setSavingFaq] = useState(false);

  // Pages
  const [pages, setPages] = useState<PageListItem[]>([]);
  const [pagesTotal, setPagesTotal] = useState(0);
  const [pageSearch, setPageSearch] = useState("");
  const [pageCat, setPageCat] = useState("all");
  const [pageSeoFilter, setPageSeoFilter] = useState("all");
  const [pageLimit, setPageLimit] = useState(10);
  const [pageOffset, setPageOffset] = useState(0);
  const [editingPage, setEditingPage] = useState<EditablePage | null>(null);
  const [editorTab, setEditorTab] = useState<EditorTab>("seo");
  const [savingPage, setSavingPage] = useState(false);

  // Delete confirmation dialog
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "page" | "blog" | "faq";
    idOrSlug: string | number;
    label: string;
  } | null>(null);

  // Media Picker dialog for Blog featured image, Page og:image, and Default OG image
  const mediaPickerRef = useRef<HTMLDialogElement>(null);
  const [pickerImages, setPickerImages] = useState<MediaFile[]>([]);
  const [pickerTotal, setPickerTotal] = useState(0);
  const [pickerOffset, setPickerOffset] = useState(0);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerTarget, setPickerTarget] = useState<
    "blog" | "blog-og" | "page-og" | "default-og"
  >("blog");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [mediaUploadFolder, setMediaUploadFolder] = useState<"seo" | "blog" | "uploads">("seo");

  // Inquiries
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [inquiriesTotal, setInquiriesTotal] = useState(0);
  const [inqStatusFilter, setInqStatusFilter] = useState("all");
  const [inqSearch, setInqSearch] = useState("");
  const [inqLimit, setInqLimit] = useState(10);
  const [inqOffset, setInqOffset] = useState(0);

  // Redirects
  const [redirects, setRedirects] = useState<RedirectRow[]>([]);
  const [redirLimit, setRedirLimit] = useState(10);
  const [redirOffset, setRedirOffset] = useState(0);
  const [newSource, setNewSource] = useState("");
  const [newDest, setNewDest] = useState("");

  // Media Library
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [mediaTotal, setMediaTotal] = useState(0);
  const [mediaQuery, setMediaQuery] = useState("");
  const [mediaLimit, setMediaLimit] = useState(12);
  const [mediaOffset, setMediaOffset] = useState(0);

  // Settings
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [settingsPage, setSettingsPage] = useState<0 | 1 | 2>(0);
  const [savingSettings, setSavingSettings] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview/");
    if (res.status === 401) {
      router.push("/admin/login/");
      return;
    }
    if (res.ok) setOverview(await res.json());
  }, [router]);

  const loadBlogs = useCallback(async () => {
    const qs = new URLSearchParams({
      search: blogSearch,
      limit: String(blogLimit),
      offset: String(blogOffset),
    });
    const res = await fetch(`/api/admin/blogs/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setBlogs(data.blogs || []);
      setBlogsTotal(data.total || 0);
    }
  }, [blogSearch, blogLimit, blogOffset]);

  const loadFaqs = useCallback(async () => {
    const qs = new URLSearchParams({
      page_slug: faqSlugFilter,
      search: faqSearch,
      limit: String(faqLimit),
      offset: String(faqOffset),
    });
    const res = await fetch(`/api/admin/faqs/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setFaqs(data.faqs || []);
      setFaqsTotal(data.total || 0);
      if (Array.isArray(data.availableSlugs)) {
        setAvailableSlugs(data.availableSlugs);
      }
    }
  }, [faqSlugFilter, faqSearch, faqLimit, faqOffset]);

  const loadPages = useCallback(async () => {
    const qs = new URLSearchParams({
      search: pageSearch,
      category: pageCat,
      seo_issue: pageSeoFilter,
      limit: String(pageLimit),
      offset: String(pageOffset),
    });
    const res = await fetch(`/api/admin/pages/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setPages(data.pages || []);
      setPagesTotal(data.total || 0);
    }
  }, [pageSearch, pageCat, pageSeoFilter, pageLimit, pageOffset]);

  const loadInquiries = useCallback(async () => {
    const qs = new URLSearchParams({
      status: inqStatusFilter,
      search: inqSearch,
      limit: String(inqLimit),
      offset: String(inqOffset),
    });
    const res = await fetch(`/api/admin/inquiries/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setInquiries(data.inquiries || []);
      setInquiriesTotal(data.total || 0);
    }
  }, [inqStatusFilter, inqSearch, inqLimit, inqOffset]);

  const loadRedirects = useCallback(async () => {
    const res = await fetch("/api/admin/redirects/");
    if (res.ok) {
      const data = await res.json();
      setRedirects(data.redirects || []);
    }
  }, []);

  const loadMedia = useCallback(async () => {
    const qs = new URLSearchParams({
      q: mediaQuery,
      limit: String(mediaLimit),
      offset: String(mediaOffset),
    });
    const res = await fetch(`/api/admin/media/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setMediaFiles(data.files || []);
      setMediaTotal(data.total || 0);
    }
  }, [mediaQuery, mediaLimit, mediaOffset]);

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/admin/settings/");
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings || {});
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("section") as SectionKey | null;
    const validTabs: SectionKey[] = [
      "overview",
      "blogs",
      "faqs",
      "pages",
      "inquiries",
      "redirects",
      "media",
      "settings",
    ];
    if (tab && validTabs.includes(tab)) {
      setSection(tab);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("section", section);
    window.history.replaceState({}, "", `${url.pathname}${url.search}`);
  }, [section]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (section === "blogs") loadBlogs();
    else if (section === "faqs") loadFaqs();
    else if (section === "pages") loadPages();
    else if (section === "inquiries") loadInquiries();
    else if (section === "redirects") loadRedirects();
    else if (section === "media") loadMedia();
    else if (section === "settings") loadSettings();
  }, [
    section,
    loadBlogs,
    loadFaqs,
    loadPages,
    loadInquiries,
    loadRedirects,
    loadMedia,
    loadSettings,
  ]);

  const switchSection = (next: SectionKey) => {
    setEditingPage(null);
    setEditingBlog(null);
    setEditingFaq(null);
    setMobileMenuOpen(false);
    setSection(next);
  };

  const toggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1100) {
      setMobileMenuOpen((v) => !v);
    } else {
      setSidebarCollapsed((v) => !v);
    }
  };

  const refreshCurrentSection = async () => {
    setRefreshing(true);
    try {
      await loadOverview();
      if (section === "blogs") await loadBlogs();
      else if (section === "faqs") await loadFaqs();
      else if (section === "pages") await loadPages();
      else if (section === "inquiries") await loadInquiries();
      else if (section === "redirects") await loadRedirects();
      else if (section === "media") await loadMedia();
      else if (section === "settings") await loadSettings();
      showToast("success", "Synced latest data from MySQL.");
    } finally {
      setRefreshing(false);
    }
  };

  // --- BLOG HANDLERS ---
  const openNewBlog = () => {
    setBlogTab("article");
    setBlogEditorMode("ck");
    const today = new Date().toISOString().slice(0, 10);
    setEditingBlog({
      isNew: true,
      slug: "",
      title: "",
      author: "Dr. Rajesh Khosla",
      published_date: new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      reading_time: "4 min read",
      category_badge: "Urology Insights",
      featured_image: "/assets/images/og-share-preview.webp",
      seo_title: "",
      seo_description: "",
      seo_keywords: "",
      canonical_url: "",
      robots: "index, follow",
      head_scripts: "",
      og_json_str: JSON.stringify(
        {
          "og:site_name": "Khosla Stone Kidney & Surgical Centre",
          "og:type": "article",
          "og:image": "/assets/images/og-share-preview.webp",
        },
        null,
        2
      ),
      twitter_json_str: JSON.stringify(
        {
          "twitter:card": "summary_large_image",
          "twitter:image": "/assets/images/og-share-preview.webp",
        },
        null,
        2
      ),
      json_ld_str: "[]",
      sitemap_lastmod: today,
      sitemap_changefreq: "weekly",
      sitemap_priority: "0.80",
      article_html:
        "<p>Write your clinical article introduction here.</p>\n<h2>Symptoms &amp; Diagnosis</h2>\n<p>Explain symptoms and diagnostic evaluation.</p>\n<h2>Treatment Options</h2>\n<p>Describe minimally invasive laser or surgical care.</p>",
    });
  };

  const openEditBlog = async (slug: string, initialTab: BlogEditorTab = "article") => {
    try {
      const res = await fetch(`/api/admin/blogs/${encodeURIComponent(slug)}/`);
      const data = await readJsonSafe<{
        blog?: Record<string, unknown>;
      }>(res);
      if (!res.ok || !data.blog) {
        showToast("error", data.error || "Failed to load blog post.");
        return;
      }
      const b = data.blog;
      setBlogTab(initialTab);
      setBlogEditorMode("ck");
      setEditingBlog({
        isNew: false,
        slug: String(b.slug || slug),
        title: String(b.title || ""),
        author: String(b.author || "Dr. Rajesh Khosla"),
        published_date: String(b.published_date || ""),
        reading_time: String(b.reading_time || ""),
        category_badge: String(b.category_badge || "Urology Insights"),
        featured_image: String(
          b.featured_image || "/assets/images/og-share-preview.webp"
        ),
        seo_title: String(b.seo_title || ""),
        seo_description: String(b.seo_description || ""),
        seo_keywords: String(b.seo_keywords || ""),
        canonical_url: String(b.canonical_url || ""),
        robots: String(b.robots || "index, follow"),
        head_scripts: String(b.head_scripts || ""),
        og_json_str: JSON.stringify(parseJsonSafe(b.og_json, {}), null, 2),
        twitter_json_str: JSON.stringify(
          parseJsonSafe(b.twitter_json, {}),
          null,
          2
        ),
        json_ld_str: JSON.stringify(
          parseJsonSafe(b.json_ld_schemas, []),
          null,
          2
        ),
        sitemap_lastmod: String(
          b.sitemap_lastmod || new Date().toISOString().slice(0, 10)
        ),
        sitemap_changefreq: String(b.sitemap_changefreq || "weekly"),
        sitemap_priority: String(b.sitemap_priority ?? "0.80"),
        article_html: String(b.article_html || ""),
      });
    } catch {
      showToast("error", "Network error while loading blog post.");
    }
  };

  const handleSaveBlog = async () => {
    if (!editingBlog) return;
    if (!editingBlog.title.trim() || !editingBlog.article_html.trim()) {
      showToast("error", "Blog title and article content are required.");
      return;
    }

    let ogObj: Record<string, string> | undefined;
    let twitterObj: Record<string, string> | undefined;
    let jsonLdArr: Array<Record<string, unknown>> | undefined;
    try {
      if (editingBlog.og_json_str.trim()) {
        ogObj = JSON.parse(editingBlog.og_json_str) as Record<string, string>;
      }
      if (editingBlog.twitter_json_str.trim()) {
        twitterObj = JSON.parse(editingBlog.twitter_json_str) as Record<
          string,
          string
        >;
      }
      if (editingBlog.json_ld_str.trim() && !editingBlog.isNew) {
        jsonLdArr = JSON.parse(editingBlog.json_ld_str) as Array<
          Record<string, unknown>
        >;
      }
    } catch {
      showToast(
        "error",
        "Invalid JSON in Blog Open Graph, Twitter Card, or JSON-LD fields."
      );
      return;
    }

    const payload = {
      ...editingBlog,
      ...(ogObj ? { og_json: ogObj } : {}),
      ...(twitterObj ? { twitter_json: twitterObj } : {}),
      ...(jsonLdArr ? { json_ld_schemas: jsonLdArr } : {}),
    };

    setSavingBlog(true);
    try {
      const res = editingBlog.isNew
        ? await fetch("/api/admin/blogs/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(
            `/api/admin/blogs/${encodeURIComponent(editingBlog.slug)}/`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }
          );

      const data = await readJsonSafe<{ slug?: string }>(res);
      if (!res.ok) {
        showToast("error", data.error || "Failed to save blog post.");
        return;
      }

      showToast(
        "success",
        editingBlog.isNew
          ? `Published new blog '/${data.slug}/' to MySQL & /blog/!`
          : `Updated blog '/${editingBlog.slug}/' in MySQL!`
      );
      setEditingBlog(null);
      loadBlogs();
      loadOverview();
    } catch {
      showToast("error", "Network error while saving blog post.");
    } finally {
      setSavingBlog(false);
    }
  };

  const getPageOgImage = (ogJsonStr: string): string => {
    try {
      const obj = JSON.parse(ogJsonStr || "{}") as Record<string, string>;
      return obj["og:image"] || obj["og:image:secure_url"] || "";
    } catch {
      return "";
    }
  };

  const setPageOgImage = (nextImgPath: string) => {
    setEditingPage((prev) => {
      if (!prev) return prev;
      let ogObj: Record<string, string> = {};
      try {
        const parsed = JSON.parse(prev.og_json_str || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          ogObj = { ...(parsed as Record<string, string>) };
        }
      } catch {
        ogObj = {};
      }
      if (nextImgPath) {
        ogObj["og:image"] = nextImgPath;
      } else {
        delete ogObj["og:image"];
      }
      return {
        ...prev,
        og_json_str: JSON.stringify(ogObj, null, 2),
      };
    });
  };

  const setBlogOgImage = (nextImgPath: string) => {
    setEditingBlog((prev) => {
      if (!prev) return prev;
      let ogObj: Record<string, string> = {};
      try {
        const parsed = JSON.parse(prev.og_json_str || "{}");
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          ogObj = { ...(parsed as Record<string, string>) };
        }
      } catch {
        ogObj = {};
      }
      if (nextImgPath) {
        ogObj["og:image"] = nextImgPath;
      } else {
        delete ogObj["og:image"];
      }
      return {
        ...prev,
        og_json_str: JSON.stringify(ogObj, null, 2),
      };
    });
  };

  const syncBlogFeaturedImage = (prev: EditableBlog | null, imagePath: string): EditableBlog | null => {
    if (!prev) return prev;
    let ogObj: Record<string, string> = {};
    try {
      const parsed = JSON.parse(prev.og_json_str || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        ogObj = { ...(parsed as Record<string, string>) };
      }
    } catch {
      ogObj = {};
    }
    if (!ogObj["og:image"] || ogObj["og:image"].endsWith("/og-share-preview.png")) {
      ogObj["og:image"] = imagePath;
    }
    let twObj: Record<string, string> = {};
    try {
      const parsed = JSON.parse(prev.twitter_json_str || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        twObj = { ...(parsed as Record<string, string>) };
      }
    } catch {
      twObj = {};
    }
    if (!twObj["twitter:image"] || twObj["twitter:image"].endsWith("/og-share-preview.png")) {
      twObj["twitter:image"] = imagePath;
    }
    return {
      ...prev,
      featured_image: imagePath,
      og_json_str: JSON.stringify(ogObj, null, 2),
      twitter_json_str: JSON.stringify(twObj, null, 2),
    };
  };

  const applyPickedImagePath = (
    imagePath: string,
    target: "blog" | "blog-og" | "page-og" | "default-og" = pickerTarget
  ) => {
    if (target === "blog") {
      setEditingBlog((prev) => syncBlogFeaturedImage(prev, imagePath));
    } else if (target === "blog-og") {
      setBlogOgImage(imagePath);
    } else if (target === "page-og") {
      setPageOgImage(imagePath);
    } else if (target === "default-og") {
      setSettings((prev) => ({ ...prev, default_og_image: imagePath }));
    }
  };

  const uploadLocalImage = async (
    file: File,
    folder: "seo" | "blog" | "uploads" = "seo"
  ): Promise<string | null> => {
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);
      const res = await fetch("/api/admin/media/", {
        method: "POST",
        body: formData,
      });
      const data = await readJsonSafe<{ path?: string }>(res);
      if (!res.ok || !data.path) {
        showToast("error", data.error || "Image upload failed.");
        return null;
      }
      showToast("success", `Uploaded image: ${data.path}`);
      return data.path;
    } catch {
      showToast("error", "Network error while uploading image.");
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const PICKER_LIMIT = 12;
  const openMediaPicker = async (
    q = "",
    offset = 0,
    target?: "blog" | "blog-og" | "page-og" | "default-og"
  ) => {
    if (target) setPickerTarget(target);
    setPickerQuery(q);
    setPickerOffset(offset);
    const res = await fetch(
      `/api/admin/media/?q=${encodeURIComponent(q)}&limit=${PICKER_LIMIT}&offset=${offset}`
    );
    if (res.ok) {
      const d = await res.json();
      setPickerImages(d.files || []);
      setPickerTotal(Number(d.total || 0));
    }
    if (!mediaPickerRef.current?.open) {
      mediaPickerRef.current?.showModal();
    }
  };

  // --- FAQ HANDLERS ---
  const openNewFaq = (defaultSlug = "index") => {
    setEditingFaq({
      page_slug: defaultSlug === "all" ? "index" : defaultSlug,
      question: "",
      answer: "",
      sort_order: faqsTotal + 1,
      is_active: true,
    });
  };

  const handleSaveFaq = async () => {
    if (!editingFaq) return;
    if (!editingFaq.question.trim() || !editingFaq.answer.trim()) {
      showToast("error", "Both question and answer are required.");
      return;
    }
    setSavingFaq(true);
    try {
      const res = editingFaq.id
        ? await fetch(`/api/admin/faqs/${editingFaq.id}/`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(editingFaq),
          })
        : await fetch("/api/admin/faqs/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(editingFaq),
          });
      const data = await readJsonSafe(res);
      if (!res.ok) {
        showToast("error", data.error || "Failed to save FAQ.");
        return;
      }
      showToast(
        "success",
        `FAQ saved for '/${editingFaq.page_slug === "index" ? "" : editingFaq.page_slug}' (FAQPage JSON-LD synced in <head>).`
      );
      setEditingFaq(null);
      loadFaqs();
      loadOverview();
    } catch {
      showToast("error", "Network error while saving FAQ.");
    } finally {
      setSavingFaq(false);
    }
  };

  const toggleFaqActive = async (faq: FaqRowItem) => {
    try {
      const res = await fetch(`/api/admin/faqs/${faq.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: faq.is_active ? 0 : 1 }),
      });
      const data = await readJsonSafe(res);
      if (res.ok) {
        showToast("success", `FAQ ${faq.is_active ? "disabled" : "enabled"}.`);
        loadFaqs();
        loadOverview();
      } else {
        showToast("error", data.error || "Failed to update FAQ status.");
      }
    } catch {
      showToast("error", "Network error while updating FAQ.");
    }
  };

  // --- PAGE HANDLERS ---
  const openEditPage = async (slug: string, initialTab: EditorTab = "seo") => {
    try {
      const res = await fetch(`/api/admin/pages/${encodeURIComponent(slug)}/`);
      const data = await readJsonSafe<{ page?: Record<string, unknown> }>(res);
      if (!res.ok || !data.page) {
        showToast("error", data.error || "Failed to load page data.");
        return;
      }
      const page = data.page;
      setEditorTab(initialTab);
      setEditingPage({
        isNew: false,
        slug: String(page.slug || slug),
        category: String(page.category || "core"),
        h1: String(page.h1 || ""),
        seo_title: String(page.seo_title || ""),
        seo_description: String(page.seo_description || ""),
        seo_keywords: String(page.seo_keywords || ""),
        canonical_url: String(page.canonical_url || ""),
        robots: String(page.robots || "index, follow"),
        og_json_str: JSON.stringify(parseJsonSafe(page.og_json, {}), null, 2),
        twitter_json_str: JSON.stringify(
          parseJsonSafe(page.twitter_json, {}),
          null,
          2
        ),
        json_ld_str: JSON.stringify(
          parseJsonSafe(page.json_ld_schemas, []),
          null,
          2
        ),
        extra_css_str: JSON.stringify(
          parseJsonSafe(page.extra_css_json, []),
          null,
          2
        ),
        inline_styles_str: JSON.stringify(
          parseJsonSafe(page.inline_styles_json, []),
          null,
          2
        ),
        head_scripts: String(page.head_scripts || ""),
        main_html: String(page.main_html || ""),
        sitemap_lastmod: String(
          page.sitemap_lastmod || new Date().toISOString().slice(0, 10)
        ),
        sitemap_changefreq: String(page.sitemap_changefreq || "weekly"),
        sitemap_priority: String(page.sitemap_priority ?? "0.8"),
      });
    } catch {
      showToast("error", "Network error while loading page data.");
    }
  };

  const openNewPage = () => {
    setEditorTab("seo");
    setEditingPage({
      isNew: true,
      slug: "",
      category: "specialty",
      h1: "",
      seo_title: "",
      seo_description: "",
      seo_keywords: "",
      canonical_url: "",
      robots: "index, follow",
      og_json_str: JSON.stringify(
        {
          "og:site_name": "Khosla Stone Kidney & Surgical Centre",
          "og:type": "website",
          "og:image":
            "https://khoslastonekidney.com/assets/images/og-share-preview.webp",
        },
        null,
        2
      ),
      twitter_json_str: JSON.stringify(
        { "twitter:card": "summary_large_image" },
        null,
        2
      ),
      json_ld_str: JSON.stringify(
        [
          {
            "@context": "https://schema.org",
            "@type": "MedicalWebPage",
            name: "",
            description: "",
          },
        ],
        null,
        2
      ),
      extra_css_str: "[]",
      inline_styles_str: "[]",
      head_scripts: "",
      main_html:
        '<section class="container" style="padding:48px 16px;"><h1>New Page</h1><p>Content goes here.</p></section>',
      sitemap_lastmod: new Date().toISOString().slice(0, 10),
      sitemap_changefreq: "weekly",
      sitemap_priority: "0.8",
    });
  };

  const handleSavePage = async () => {
    if (!editingPage) return;
    if (editingPage.isNew && !slugify(editingPage.slug)) {
      showToast("error", "A valid URL slug is required (e.g. kidney-care).");
      return;
    }
    let ogObj, twitterObj, jsonLdArr, extraCssArr, inlineStylesArr;
    try {
      ogObj = JSON.parse(editingPage.og_json_str || "{}");
      twitterObj = JSON.parse(editingPage.twitter_json_str || "{}");
      jsonLdArr = JSON.parse(editingPage.json_ld_str || "[]");
      extraCssArr = JSON.parse(editingPage.extra_css_str || "[]");
      inlineStylesArr = JSON.parse(editingPage.inline_styles_str || "[]");
    } catch {
      showToast(
        "error",
        "Invalid JSON in Open Graph, Twitter, JSON-LD, or CSS arrays."
      );
      return;
    }

    setSavingPage(true);
    try {
      const payload = {
        slug: editingPage.slug,
        category: editingPage.category,
        h1: editingPage.h1,
        seo_title: editingPage.seo_title,
        seo_description: editingPage.seo_description,
        seo_keywords: editingPage.seo_keywords,
        canonical_url: editingPage.canonical_url,
        robots: editingPage.robots,
        og_json: ogObj,
        twitter_json: twitterObj,
        json_ld_schemas: jsonLdArr,
        extra_css_json: extraCssArr,
        extra_css: extraCssArr,
        inline_styles_json: inlineStylesArr,
        inline_styles: inlineStylesArr,
        head_scripts: editingPage.head_scripts,
        main_html: editingPage.main_html,
        sitemap_lastmod: editingPage.sitemap_lastmod,
        sitemap_changefreq: editingPage.sitemap_changefreq,
        sitemap_priority: editingPage.sitemap_priority,
      };

      const res = editingPage.isNew
        ? await fetch("/api/admin/pages/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(
            `/api/admin/pages/${encodeURIComponent(editingPage.slug)}/`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            }
          );

      const data = await readJsonSafe<{ slug?: string }>(res);
      if (!res.ok) {
        showToast("error", data.error || "Save failed.");
        return;
      }

      const savedSlug = data.slug || editingPage.slug;
      showToast(
        "success",
        `Saved '${savedSlug}' to MySQL (head SEO & schemas updated).`
      );
      setEditingPage(null);
      loadPages();
      loadOverview();
    } catch {
      showToast("error", "Network error while saving page.");
    } finally {
      setSavingPage(false);
    }
  };

  // --- DELETE DIALOG HANDLER ---
  const executeDelete = async () => {
    if (!pendingDelete) return;
    try {
      let res: Response;
      if (pendingDelete.kind === "page") {
        res = await fetch(
          `/api/admin/pages/${encodeURIComponent(String(pendingDelete.idOrSlug))}/`,
          { method: "DELETE" }
        );
      } else if (pendingDelete.kind === "blog") {
        res = await fetch(
          `/api/admin/blogs/${encodeURIComponent(String(pendingDelete.idOrSlug))}/`,
          { method: "DELETE" }
        );
      } else {
        res = await fetch(`/api/admin/faqs/${pendingDelete.idOrSlug}/`, {
          method: "DELETE",
        });
      }

      const d = await readJsonSafe(res);
      deleteDialogRef.current?.close();
      const deletedKind = pendingDelete.kind;
      setPendingDelete(null);

      if (res.ok) {
        showToast("success", `Deleted ${deletedKind} from MySQL.`);
        if (deletedKind === "page") loadPages();
        else if (deletedKind === "blog") loadBlogs();
        else loadFaqs();
        loadOverview();
      } else {
        showToast("error", d.error || "Delete failed.");
      }
    } catch {
      deleteDialogRef.current?.close();
      setPendingDelete(null);
      showToast("error", "Network error while deleting record.");
    }
  };

  const updateInquiry = async (
    id: number,
    patch: { status?: string; admin_notes?: string }
  ) => {
    const res = await fetch(`/api/admin/inquiries/${id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      showToast("success", "Inquiry updated.");
      loadInquiries();
      loadOverview();
    }
  };

  const deleteInquiry = async (id: number) => {
    const res = await fetch(`/api/admin/inquiries/${id}/`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("success", "Inquiry deleted.");
      loadInquiries();
      loadOverview();
    }
  };

  const addRedirect = async () => {
    const res = await fetch("/api/admin/redirects/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source_path: newSource.trim(),
        destination_path: newDest.trim(),
        permanent: true,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setNewSource("");
      setNewDest("");
      showToast("success", "Redirect added.");
      loadRedirects();
      loadOverview();
    } else {
      showToast("error", d.error || "Invalid redirect.");
    }
  };

  const deleteRedirect = async (id: number) => {
    const res = await fetch(`/api/admin/redirects/?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("success", "Redirect deleted.");
      loadRedirects();
      loadOverview();
    }
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings/", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (res.ok) {
        showToast("success", "Global SEO settings saved to MySQL.");
      } else {
        showToast("error", "Failed to save settings.");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestSmtpEmail = async () => {
    setTestingSmtp(true);
    try {
      const res = await fetch("/api/admin/settings/test-email/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_email: settings.inquiry_notify_email || settings.smtp_user || "",
          settings,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
      };
      if (res.ok && data.ok) {
        showToast("success", data.message || "Test email sent successfully.");
      } else {
        showToast("error", data.message || "Failed to send test email.");
      }
    } catch {
      showToast("error", "Network error while testing SMTP.");
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout/", { method: "POST" });
    router.push("/admin/login/");
    router.refresh();
  };

  const pagedRedirects = redirects.slice(redirOffset, redirOffset + redirLimit);
  const recentInquiriesAll = overview?.recentInquiries || [];
  const pagedRecentInquiries = recentInquiriesAll.slice(
    overviewInqOffset,
    overviewInqOffset + overviewInqLimit
  );

  const sectionLabels: Record<SectionKey, string> = {
    overview: "Dashboard Overview",
    blogs: editingBlog ? (editingBlog.isNew ? "New Blog Post" : `Edit Blog: /${editingBlog.slug}/`) : "Blogs Manager",
    faqs: "Dynamic FAQs",
    pages: editingPage ? (editingPage.isNew ? "Create New Page" : `Edit Page: ${editingPage.slug === "index" ? "/" : `/${editingPage.slug}/`}`) : "All Pages & Head SEO",
    inquiries: "Appointments & Inquiries",
    redirects: "URL Redirects",
    media: "Media Library",
    settings: "Global Scripts & SEO",
  };

  const seoScore = overview && overview.totalPages > 0
    ? Math.max(
        0,
        Math.round(
          ((overview.totalPages * 4 -
            (Number(overview.seoAudit.missing_title) +
              Number(overview.seoAudit.missing_desc) +
              Number(overview.seoAudit.missing_h1) +
              Number(overview.seoAudit.missing_schema))) /
            (overview.totalPages * 4)) *
            100
        )
      )
    : 100;

  return (
    <div
      className={`adm-layout${mobileMenuOpen ? " is-drawer-open" : ""}${
        sidebarCollapsed ? " is-sidebar-collapsed" : ""
      }`}
    >
      {/* Tablet / Mobile Drawer Backdrop */}
      <div
        aria-hidden="true"
        className="adm-backdrop"
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* Sidebar */}
      <aside aria-label="Admin navigation sidebar" className="adm-sidebar">
        <div className="adm-brand">
          <div className="adm-brand-logo">
            <span aria-hidden="true" className="adm-brand-mark">
              K
            </span>
            <div style={{ minWidth: 0 }}>
              <p className="adm-brand-title">Khosla Hospital CMS</p>
              <p className="adm-brand-sub">
                {username} • {role}
              </p>
            </div>
          </div>
          <button
            aria-label="Close navigation menu"
            className="adm-drawer-close"
            type="button"
            onClick={() => setMobileMenuOpen(false)}
          >
            <IconClose />
          </button>
        </div>

        <div className="adm-sidebar-scroll">
          <div>
            <p className="adm-nav-group-label">Workspace</p>
            <nav aria-label="Admin sections" className="adm-nav">
              <button
                aria-current={section === "overview" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("overview")}
              >
                <span className="adm-nav-btn-left">
                  <IconDashboard />
                  <span>Overview</span>
                </span>
              </button>

              <button
                aria-current={section === "pages" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("pages")}
              >
                <span className="adm-nav-btn-left">
                  <IconPages />
                  <span>All Pages &amp; SEO</span>
                </span>
                {overview ? (
                  <span className="adm-nav-count">{overview.totalPages}</span>
                ) : null}
              </button>

              <button
                aria-current={section === "blogs" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("blogs")}
              >
                <span className="adm-nav-btn-left">
                  <IconBlog />
                  <span>Blogs</span>
                </span>
                {overview ? (
                  <span className="adm-nav-count">{overview.categories.blog || 0}</span>
                ) : null}
              </button>

              <button
                aria-current={section === "faqs" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("faqs")}
              >
                <span className="adm-nav-btn-left">
                  <IconFaq />
                  <span>Dynamic FAQs</span>
                </span>
                {overview ? (
                  <span className="adm-nav-count">{overview.faqsCount}</span>
                ) : null}
              </button>

              <button
                aria-current={section === "inquiries" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("inquiries")}
              >
                <span className="adm-nav-btn-left">
                  <IconInquiry />
                  <span>Inquiries</span>
                </span>
                {overview && overview.inquiries.newCount > 0 ? (
                  <span className="adm-badge">{overview.inquiries.newCount}</span>
                ) : null}
              </button>

              <button
                aria-current={section === "redirects" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("redirects")}
              >
                <span className="adm-nav-btn-left">
                  <IconRedirect />
                  <span>Redirects</span>
                </span>
                {overview ? (
                  <span className="adm-nav-count">{overview.redirectsCount}</span>
                ) : null}
              </button>

              <button
                aria-current={section === "media" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("media")}
              >
                <span className="adm-nav-btn-left">
                  <IconMedia />
                  <span>Media Library</span>
                </span>
              </button>

              <button
                aria-current={section === "settings" ? "page" : undefined}
                className="adm-nav-btn"
                type="button"
                onClick={() => switchSection("settings")}
              >
                <span className="adm-nav-btn-left">
                  <IconSettings />
                  <span>Global Scripts &amp; SEO</span>
                </span>
              </button>
            </nav>
          </div>
        </div>

        <div className="adm-sidebar-footer">
          <Link
            className="adm-btn adm-btn-secondary"
            href="/"
            rel="noopener noreferrer"
            target="_blank"
          >
            Live Site ↗
          </Link>
          <button
            className="adm-btn adm-btn-secondary"
            type="button"
            onClick={handleLogout}
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Content Column */}
      <div className="adm-content-col">
        {/* Sticky Top Workspace Header (Mobile, Tablet, Desktop) */}
        <header className="adm-workspace-bar">
          <div className="adm-workspace-left">
            <button
              aria-label="Toggle navigation sidebar"
              className="adm-sidebar-toggle-btn"
              type="button"
              onClick={toggleSidebar}
            >
              <IconMenu />
            </button>
            <div className="adm-breadcrumb">
              <span className="adm-hide-mobile">Admin</span>
              <span className="adm-hide-mobile">/</span>
              <strong>{sectionLabels[section]}</strong>
            </div>
          </div>

          <div className="adm-workspace-actions">
            <button
              aria-label="Refresh current data"
              className="adm-btn adm-btn-secondary adm-btn-sm"
              disabled={refreshing}
              type="button"
              onClick={refreshCurrentSection}
            >
              <IconRefresh />
              <span className="adm-hide-mobile">
                {refreshing ? "Syncing..." : "Sync"}
              </span>
            </button>
            <button
              className="adm-btn adm-btn-primary adm-btn-sm"
              type="button"
              onClick={() => {
                switchSection("blogs");
                openNewBlog();
              }}
            >
              + New Blog
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="adm-main">
          {toast ? (
            <div
              aria-live="polite"
              className={`adm-alert ${
                toast.type === "success" ? "adm-alert-success" : "adm-alert-error"
              }`}
              role="status"
            >
              {toast.text}
            </div>
          ) : null}

          {/* ================= OVERVIEW ================= */}
          {section === "overview" && (
            <>
              <div className="adm-topbar">
                <div>
                  <h1>Dashboard Overview</h1>
                  <p className="adm-topbar-sub">
                    Real-time MySQL CMS metrics, SEO diagnostics, and quick publishing tools.
                  </p>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  <button
                    className="adm-btn adm-btn-primary"
                    type="button"
                    onClick={() => {
                      switchSection("blogs");
                      openNewBlog();
                    }}
                  >
                    + Add New Blog
                  </button>
                  <button
                    className="adm-btn adm-btn-secondary"
                    type="button"
                    onClick={() => {
                      switchSection("pages");
                      openNewPage();
                    }}
                  >
                    + New Page
                  </button>
                  <button
                    className="adm-btn adm-btn-secondary"
                    type="button"
                    onClick={() => switchSection("settings")}
                  >
                    Header / Footer Scripts
                  </button>
                </div>
              </div>

              {overview ? (
                <>
                  <div className="adm-kpi-grid">
                    <button
                      className="adm-kpi-card is-clickable"
                      type="button"
                      onClick={() => switchSection("pages")}
                    >
                      <div className="adm-kpi-head">
                        <p className="adm-kpi-label">Total Active Pages</p>
                        <span className="adm-kpi-icon">
                          <IconPages />
                        </span>
                      </div>
                      <p className="adm-kpi-val">{overview.totalPages}</p>
                      <p className="adm-kpi-hint">View &amp; edit all pages →</p>
                    </button>

                    <button
                      className="adm-kpi-card is-clickable"
                      type="button"
                      onClick={() => switchSection("blogs")}
                    >
                      <div className="adm-kpi-head">
                        <p className="adm-kpi-label">Blog Articles</p>
                        <span className="adm-kpi-icon">
                          <IconBlog />
                        </span>
                      </div>
                      <p className="adm-kpi-val">{overview.categories.blog || 0}</p>
                      <p className="adm-kpi-hint">Publish &amp; manage posts →</p>
                    </button>

                    <button
                      className="adm-kpi-card is-clickable"
                      type="button"
                      onClick={() => switchSection("faqs")}
                    >
                      <div className="adm-kpi-head">
                        <p className="adm-kpi-label">Active FAQs</p>
                        <span className="adm-kpi-icon">
                          <IconFaq />
                        </span>
                      </div>
                      <p className="adm-kpi-val">{overview.faqsCount}</p>
                      <p className="adm-kpi-hint">Synced with FAQPage JSON-LD →</p>
                    </button>

                    <button
                      className="adm-kpi-card is-clickable"
                      type="button"
                      onClick={() => switchSection("inquiries")}
                    >
                      <div className="adm-kpi-head">
                        <p className="adm-kpi-label">New Inquiries</p>
                        <span className="adm-kpi-icon">
                          <IconInquiry />
                        </span>
                      </div>
                      <p className="adm-kpi-val">{overview.inquiries.newCount}</p>
                      <p className="adm-kpi-hint">
                        {overview.inquiries.total} total submissions →
                      </p>
                    </button>

                    <button
                      className="adm-kpi-card is-clickable"
                      type="button"
                      onClick={() => switchSection("redirects")}
                    >
                      <div className="adm-kpi-head">
                        <p className="adm-kpi-label">Redirects</p>
                        <span className="adm-kpi-icon">
                          <IconRedirect />
                        </span>
                      </div>
                      <p className="adm-kpi-val">{overview.redirectsCount}</p>
                      <p className="adm-kpi-hint">301/302 URL mappings →</p>
                    </button>
                  </div>

                  <div className="adm-overview-split">
                    <div className="adm-card" style={{ marginBottom: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        <h2 style={{ margin: 0 }}>Dynamic SEO Health</h2>
                        <strong style={{ color: "var(--adm-accent)", fontSize: "18px" }}>
                          {seoScore}%
                        </strong>
                      </div>
                      <p style={{ margin: "6px 0 0", color: "#475569", fontSize: "13.5px" }}>
                        Titles, meta descriptions, H1s, and JSON-LD schemas served in{" "}
                        <code>&lt;head&gt;</code>.
                      </p>
                      <div
                        aria-label={`SEO completeness ${seoScore}%`}
                        className="adm-progress-track"
                      >
                        <div
                          className="adm-progress-fill"
                          style={{ width: `${seoScore}%` }}
                        />
                      </div>
                      <div className="adm-cat-grid">
                        {[
                          {
                            key: "missing_title",
                            label: "Missing Title",
                            val: overview.seoAudit.missing_title,
                          },
                          {
                            key: "missing_desc",
                            label: "Missing Desc",
                            val: overview.seoAudit.missing_desc,
                          },
                          {
                            key: "missing_h1",
                            label: "Missing H1",
                            val: overview.seoAudit.missing_h1,
                          },
                          {
                            key: "missing_schema",
                            label: "Missing Schema",
                            val: overview.seoAudit.missing_schema,
                          },
                        ].map((audit) => (
                          <button
                            key={audit.key}
                            className="adm-cat-tile"
                            type="button"
                            onClick={() => {
                              setPageOffset(0);
                              setPageCat("all");
                              setPageSeoFilter(audit.key);
                              switchSection("pages");
                            }}
                          >
                            <span className="adm-cat-tile-name">{audit.label}</span>
                            <span className="adm-cat-tile-count">{audit.val}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="adm-card" style={{ marginBottom: 0 }}>
                      <h2 style={{ marginTop: 0 }}>All Pages by Category</h2>
                      <p style={{ margin: "0 0 14px", color: "#475569", fontSize: "13.5px" }}>
                        Click any category to filter All Pages or use the sidebar page tree.
                      </p>
                      <div className="adm-cat-grid">
                        {[
                          { key: "core", label: "Core Pages" },
                          { key: "specialty", label: "Specialties" },
                          { key: "location", label: "Locations" },
                          { key: "blog", label: "Blog Posts" },
                          { key: "other", label: "Other" },
                        ].map((c) => (
                          <button
                            key={c.key}
                            className="adm-cat-tile"
                            type="button"
                            onClick={() => {
                              setPageOffset(0);
                              setPageCat(c.key);
                              switchSection("pages");
                            }}
                          >
                            <span className="adm-cat-tile-name">{c.label}</span>
                            <span className="adm-cat-tile-count">
                              {overview.categories[c.key] || 0}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="adm-card">
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "10px",
                        marginBottom: "14px",
                      }}
                    >
                      <h2 style={{ margin: 0 }}>Recent Patient Inquiries</h2>
                      <button
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        type="button"
                        onClick={() => switchSection("inquiries")}
                      >
                        Manage All Inquiries →
                      </button>
                    </div>
                    {overview.recentInquiries.length === 0 ? (
                      <p style={{ color: "#64748b", margin: 0 }}>
                        No inquiries recorded yet.
                      </p>
                    ) : (
                      <div
                        aria-label="Recent patient inquiries"
                        className="adm-table-wrapper"
                        role="region"
                        tabIndex={0}
                      >
                        <table className="adm-table">
                          <thead>
                            <tr>
                              <th>Ref</th>
                              <th>Patient</th>
                              <th>Phone</th>
                              <th>Service / City</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {pagedRecentInquiries.map((inq) => (
                              <tr key={inq.id}>
                                <th data-label="Ref">{inq.inquiry_ref}</th>
                                <td data-label="Patient">{inq.name}</td>
                                <td data-label="Phone">{inq.phone}</td>
                                <td data-label="Service / City">
                                  {[inq.service, inq.city].filter(Boolean).join(" • ") ||
                                    "—"}
                                </td>
                                <td data-label="Status">
                                  <span
                                    className={`adm-status-pill adm-pill-${inq.status}`}
                                  >
                                    {inq.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {recentInquiriesAll.length > 0 ? (
                      <PaginationBar
                        itemLabel="recent inquiries"
                        limit={overviewInqLimit}
                        offset={overviewInqOffset}
                        total={recentInquiriesAll.length}
                        onLimitChange={(l) => {
                          setOverviewInqOffset(0);
                          setOverviewInqLimit(l);
                        }}
                        onPageChange={setOverviewInqOffset}
                      />
                    ) : null}
                  </div>
                </>
              ) : (
                <div className="adm-card">
                  <p style={{ margin: 0, color: "#64748b" }}>Loading dashboard...</p>
                </div>
              )}
            </>
          )}

        {/* ================= BLOGS LIST ================= */}
        {section === "blogs" && !editingBlog && (
          <>
            <div className="adm-topbar">
              <h1>Blogs Manager ({blogsTotal})</h1>
              <div style={{ display: "flex", gap: "10px" }}>
                <a
                  className="adm-btn adm-btn-secondary"
                  href="/blog/"
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Open Blog Hub ↗
                </a>
                <button
                  className="adm-btn adm-btn-primary"
                  type="button"
                  onClick={openNewBlog}
                >
                  + Add New Blog
                </button>
              </div>
            </div>

            <div className="adm-card">
              <div className="adm-toolbar">
                <input
                  aria-label="Search blogs"
                  className="adm-input"
                  placeholder="Search blog title, SEO title, or slug..."
                  style={{ maxWidth: "380px" }}
                  type="search"
                  value={blogSearch}
                  onChange={(e) => {
                    setBlogOffset(0);
                    setBlogSearch(e.target.value);
                  }}
                />
              </div>

              <div
                aria-label="Blogs table"
                className="adm-table-wrapper"
                role="region"
                tabIndex={0}
              >
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Image</th>
                      <th>Title &amp; Slug</th>
                      <th>Category / Author</th>
                      <th>Published</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blogs.map((b) => (
                      <tr key={b.id}>
                        <td data-label="Image">
                          <img
                            alt=""
                            loading="lazy"
                            src={b.featured_image}
                            style={{
                              width: "72px",
                              height: "48px",
                              objectFit: "cover",
                              borderRadius: "6px",
                              background: "#f1f5f9",
                            }}
                          />
                        </td>
                        <th data-label="Title & Slug">
                          <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                            {b.title}
                          </div>
                          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 400 }}>
                            /{b.slug}/ • {b.word_count} words
                          </div>
                        </th>
                        <td data-label="Category / Author">
                          <div>{b.category_badge}</div>
                          <div style={{ fontSize: "12px", color: "#64748b" }}>{b.author}</div>
                        </td>
                        <td data-label="Published">
                          <div>{b.published_date || "—"}</div>
                          <div style={{ fontSize: "12px", color: "#64748b" }}>
                            {b.reading_time}
                          </div>
                        </td>
                        <td data-label="Actions">
                          <div className="adm-row-actions">
                            <button
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              type="button"
                              onClick={() => openEditBlog(b.slug)}
                            >
                              Update Blog
                            </button>
                            <a
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              href={`/${b.slug}/`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              View ↗
                            </a>
                            <button
                              className="adm-btn adm-btn-danger adm-btn-sm"
                              type="button"
                              onClick={() => {
                                setPendingDelete({
                                  kind: "blog",
                                  idOrSlug: b.slug,
                                  label: b.title,
                                });
                                deleteDialogRef.current?.showModal();
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                itemLabel="blogs"
                limit={blogLimit}
                offset={blogOffset}
                total={blogsTotal}
                onLimitChange={(nextLimit) => {
                  setBlogOffset(0);
                  setBlogLimit(nextLimit);
                }}
                onPageChange={setBlogOffset}
              />
            </div>
          </>
        )}

        {/* ================= BLOG EDITOR (ADD / UPDATE) ================= */}
        {section === "blogs" && editingBlog && (
          <div className="adm-card">
            <div className="adm-topbar" style={{ marginBottom: "18px" }}>
              <h1>
                {editingBlog.isNew
                  ? "Add New Blog Post"
                  : `Update Blog: /${editingBlog.slug}/`}
              </h1>
              <div className="adm-row-actions">
                {!editingBlog.isNew ? (
                  <a
                    className="adm-btn adm-btn-secondary"
                    href={`/${editingBlog.slug}/`}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    View Live ↗
                  </a>
                ) : null}
                <button
                  className="adm-btn adm-btn-secondary"
                  type="button"
                  onClick={() => setEditingBlog(null)}
                >
                  Back to Blogs
                </button>
                <button
                  className="adm-btn adm-btn-primary"
                  disabled={savingBlog}
                  type="button"
                  onClick={handleSaveBlog}
                >
                  {savingBlog
                    ? "Saving..."
                    : editingBlog.isNew
                    ? "Publish Blog"
                    : "Save Changes"}
                </button>
              </div>
            </div>

            <div aria-label="Blog editor tabs" className="adm-tablist" role="tablist">
              <button
                aria-selected={blogTab === "article"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setBlogTab("article")}
              >
                Article &amp; Media
              </button>
              <button
                aria-selected={blogTab === "seo"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setBlogTab("seo")}
              >
                SEO, OG Image &amp; Meta
              </button>
              <button
                aria-selected={blogTab === "head"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setBlogTab("head")}
              >
                JSON-LD &amp; Head Scripts
              </button>
              <button
                aria-selected={blogTab === "faqs"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setBlogTab("faqs")}
              >
                Blog FAQs
              </button>
              <button
                aria-selected={blogTab === "sitemap"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setBlogTab("sitemap")}
              >
                Sitemap
              </button>
            </div>

            {blogTab === "article" && (
              <div>
                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="blogTitle">Blog Title (H1) *</label>
                    <input
                      className="adm-input"
                      id="blogTitle"
                      value={editingBlog.title}
                      onChange={(e) => {
                        const nextTitle = e.target.value;
                        setEditingBlog({
                          ...editingBlog,
                          title: nextTitle,
                          ...(editingBlog.isNew
                            ? {
                                slug: slugify(nextTitle),
                                seo_title: `${nextTitle} | Khosla Stone Kidney & Surgical Centre`,
                              }
                            : {}),
                        });
                      }}
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="blogSlug">URL Slug *</label>
                    <input
                      className="adm-input"
                      disabled={!editingBlog.isNew}
                      id="blogSlug"
                      placeholder="auto-generated-from-title"
                      value={editingBlog.slug}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, slug: slugify(e.target.value) })
                      }
                    />
                  </div>
                </div>

                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="blogCategory">Category Badge</label>
                    <input
                      className="adm-input"
                      id="blogCategory"
                      value={editingBlog.category_badge}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, category_badge: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="blogAuthor">Author</label>
                    <input
                      className="adm-input"
                      id="blogAuthor"
                      value={editingBlog.author}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, author: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="blogDate">Published Date</label>
                    <input
                      className="adm-input"
                      id="blogDate"
                      value={editingBlog.published_date}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, published_date: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="blogReadTime">Reading Time</label>
                    <input
                      className="adm-input"
                      id="blogReadTime"
                      value={editingBlog.reading_time}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, reading_time: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="blogFeaturedImg">
                    Featured Image URL or Local Upload
                  </label>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "10px",
                      alignItems: "center",
                    }}
                  >
                    {editingBlog.featured_image ? (
                      <img
                        alt="Blog featured preview"
                        src={editingBlog.featured_image}
                        style={{
                          width: "76px",
                          height: "48px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          border: "1px solid var(--adm-border)",
                          background: "#f8fafc",
                          flexShrink: 0,
                        }}
                      />
                    ) : null}
                    <input
                      className="adm-input"
                      id="blogFeaturedImg"
                      style={{ flex: "1 1 240px" }}
                      value={editingBlog.featured_image}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, featured_image: e.target.value })
                      }
                    />
                    <button
                      className="adm-btn adm-btn-secondary"
                      style={{ flexShrink: 0 }}
                      type="button"
                      onClick={() => openMediaPicker("", 0, "blog")}
                    >
                      Pick Image
                    </button>
                    <label
                      className="adm-btn adm-btn-primary"
                      style={{ flexShrink: 0, cursor: uploadingImage ? "wait" : "pointer" }}
                    >
                      {uploadingImage ? "Uploading..." : "Upload Local Image"}
                      <input
                        accept="image/*"
                        disabled={uploadingImage}
                        style={{ display: "none" }}
                        type="file"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          const uploadedPath = await uploadLocalImage(file, "blog");
                          if (uploadedPath) {
                            setEditingBlog((prev) => syncBlogFeaturedImage(prev, uploadedPath));
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="adm-field" style={{ marginBottom: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "8px",
                    }}
                  >
                    <label htmlFor="blogArticleHtml" style={{ margin: 0 }}>
                      Article Content (CKEditor / HTML) *
                    </label>
                    <div className="adm-row-actions">
                      <button
                        className={`adm-btn adm-btn-sm ${
                          blogEditorMode === "ck" ? "adm-btn-primary" : "adm-btn-secondary"
                        }`}
                        type="button"
                        onClick={() => setBlogEditorMode("ck")}
                      >
                        CKEditor
                      </button>
                      <button
                        className={`adm-btn adm-btn-sm ${
                          blogEditorMode === "html" ? "adm-btn-primary" : "adm-btn-secondary"
                        }`}
                        type="button"
                        onClick={() => setBlogEditorMode("html")}
                      >
                        Raw HTML
                      </button>
                      <button
                        className={`adm-btn adm-btn-sm ${
                          blogEditorMode === "preview"
                            ? "adm-btn-primary"
                            : "adm-btn-secondary"
                        }`}
                        type="button"
                        onClick={() => setBlogEditorMode("preview")}
                      >
                        Preview
                      </button>
                    </div>
                  </div>

                  {blogEditorMode === "ck" ? (
                    <BlogCkEditor
                      key={editingBlog.isNew ? "new-blog-ck" : `blog-ck-${editingBlog.slug}`}
                      value={editingBlog.article_html}
                      onChange={(nextHtml) =>
                        setEditingBlog((prev) =>
                          prev ? { ...prev, article_html: nextHtml } : prev
                        )
                      }
                    />
                  ) : blogEditorMode === "html" ? (
                    <textarea
                      className="adm-textarea"
                      id="blogArticleHtml"
                      style={{ minHeight: "360px" }}
                      value={editingBlog.article_html}
                      onChange={(e) =>
                        setEditingBlog({
                          ...editingBlog,
                          article_html: e.target.value,
                        })
                      }
                    />
                  ) : (
                    <div
                      style={{
                        border: "1px solid #cbd5e1",
                        borderRadius: "8px",
                        padding: "20px",
                        minHeight: "360px",
                        background: "#ffffff",
                        lineHeight: 1.7,
                      }}
                      dangerouslySetInnerHTML={{ __html: editingBlog.article_html }}
                    />
                  )}
                </div>
              </div>
            )}

            {blogTab === "seo" && (
              <div>
                <div className="adm-serp-preview">
                  <div className="adm-serp-url">
                    {editingBlog.canonical_url ||
                      `https://khoslastonekidney.com/${editingBlog.slug || "new-blog"}/`}
                  </div>
                  <p className="adm-serp-title">
                    {editingBlog.seo_title || editingBlog.title || "SEO Title Preview"}
                  </p>
                  <p className="adm-serp-desc">
                    {editingBlog.seo_description || "Meta description preview..."}
                  </p>
                </div>

                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="blogSeoTitle">
                      SEO Title (&lt;head&gt;) ({editingBlog.seo_title.length} chars)
                    </label>
                    <input
                      className="adm-input"
                      id="blogSeoTitle"
                      value={editingBlog.seo_title}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, seo_title: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="blogSeoKeywords">SEO Keywords</label>
                    <input
                      className="adm-input"
                      id="blogSeoKeywords"
                      value={editingBlog.seo_keywords}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, seo_keywords: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="blogSeoDesc">
                    SEO Meta Description (&lt;head&gt;) ({editingBlog.seo_description.length} chars)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="blogSeoDesc"
                    style={{ minHeight: "80px", fontFamily: "inherit" }}
                    value={editingBlog.seo_description}
                    onChange={(e) =>
                      setEditingBlog({ ...editingBlog, seo_description: e.target.value })
                    }
                  />
                </div>

                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="blogCanonical">Canonical URL</label>
                    <input
                      className="adm-input"
                      id="blogCanonical"
                      placeholder={`https://khoslastonekidney.com/${editingBlog.slug || "slug"}/`}
                      value={editingBlog.canonical_url}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, canonical_url: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="blogRobots">Robots Directive</label>
                    <input
                      className="adm-input"
                      id="blogRobots"
                      placeholder="index, follow"
                      value={editingBlog.robots}
                      onChange={(e) =>
                        setEditingBlog({ ...editingBlog, robots: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="blogOgImgInput">
                    Blog Open Graph Share Image (<code>og:image</code>)
                  </label>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "10px",
                      alignItems: "center",
                    }}
                  >
                    {getPageOgImage(editingBlog.og_json_str) ? (
                      <img
                        alt="Blog Open Graph preview"
                        src={getPageOgImage(editingBlog.og_json_str)}
                        style={{
                          width: "84px",
                          height: "48px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          border: "1px solid var(--adm-border)",
                          background: "#f8fafc",
                          flexShrink: 0,
                        }}
                      />
                    ) : null}
                    <input
                      className="adm-input"
                      id="blogOgImgInput"
                      placeholder="/assets/images/og-share-preview.webp"
                      style={{ flex: "1 1 240px" }}
                      value={getPageOgImage(editingBlog.og_json_str)}
                      onChange={(e) => setBlogOgImage(e.target.value)}
                    />
                    <button
                      className="adm-btn adm-btn-secondary"
                      type="button"
                      onClick={() => openMediaPicker("", 0, "blog-og")}
                    >
                      Pick from Media
                    </button>
                    <label
                      className="adm-btn adm-btn-primary"
                      style={{ cursor: uploadingImage ? "wait" : "pointer" }}
                    >
                      {uploadingImage ? "Uploading..." : "Upload Local OG Image"}
                      <input
                        accept="image/*"
                        disabled={uploadingImage}
                        style={{ display: "none" }}
                        type="file"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          const uploadedPath = await uploadLocalImage(file, "seo");
                          if (uploadedPath) setBlogOgImage(uploadedPath);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="blogOgJson">Open Graph Tags (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="blogOgJson"
                    value={editingBlog.og_json_str}
                    onChange={(e) =>
                      setEditingBlog({ ...editingBlog, og_json_str: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="blogTwitterJson">Twitter Card Tags (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="blogTwitterJson"
                    value={editingBlog.twitter_json_str}
                    onChange={(e) =>
                      setEditingBlog({
                        ...editingBlog,
                        twitter_json_str: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}

            {blogTab === "head" && (
              <div>
                <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                  JSON-LD schemas and per-post head scripts rendered inside{" "}
                  <code>&lt;head&gt;</code>. Dynamic <code>FAQPage</code> schema from{" "}
                  <strong>Blog FAQs</strong> is merged automatically on SSR View Source.
                </p>
                <div className="adm-field">
                  <label htmlFor="blogJsonLd">JSON-LD Schemas Array (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="blogJsonLd"
                    style={{ minHeight: "240px" }}
                    value={editingBlog.json_ld_str}
                    onChange={(e) =>
                      setEditingBlog({ ...editingBlog, json_ld_str: e.target.value })
                    }
                  />
                </div>
                <div className="adm-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="blogHeadScripts">
                    Per-Post &lt;head&gt; Script Snippet (optional)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="blogHeadScripts"
                    placeholder='<script type="application/ld+json">...</script> or custom JS'
                    style={{ minHeight: "100px" }}
                    value={editingBlog.head_scripts}
                    onChange={(e) =>
                      setEditingBlog({ ...editingBlog, head_scripts: e.target.value })
                    }
                  />
                </div>
              </div>
            )}

            {blogTab === "faqs" && (
              <div>
                {!editingBlog.isNew && editingBlog.slug ? (
                  <PageFaqsManager
                    pageSlug={editingBlog.slug}
                    onChanged={loadOverview}
                    onToast={showToast}
                  />
                ) : (
                  <p style={{ margin: 0, fontSize: "13.5px", color: "#64748b" }}>
                    Save/publish this blog post first to add post-specific FAQs.
                  </p>
                )}
              </div>
            )}

            {blogTab === "sitemap" && (
              <div>
                <div className="adm-field">
                  <label htmlFor="blogLastmod">Last Modified (YYYY-MM-DD)</label>
                  <input
                    className="adm-input"
                    id="blogLastmod"
                    value={editingBlog.sitemap_lastmod}
                    onChange={(e) =>
                      setEditingBlog({
                        ...editingBlog,
                        sitemap_lastmod: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="adm-field">
                  <label htmlFor="blogFreq">Change Frequency</label>
                  <select
                    className="adm-select"
                    id="blogFreq"
                    value={editingBlog.sitemap_changefreq}
                    onChange={(e) =>
                      setEditingBlog({
                        ...editingBlog,
                        sitemap_changefreq: e.target.value,
                      })
                    }
                  >
                    <option value="daily">daily</option>
                    <option value="weekly">weekly</option>
                    <option value="monthly">monthly</option>
                    <option value="yearly">yearly</option>
                  </select>
                </div>
                <div className="adm-field" style={{ marginBottom: 0 }}>
                  <label htmlFor="blogPriority">Priority (0.0 – 1.0)</label>
                  <input
                    className="adm-input"
                    id="blogPriority"
                    value={editingBlog.sitemap_priority}
                    onChange={(e) =>
                      setEditingBlog({
                        ...editingBlog,
                        sitemap_priority: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= DYNAMIC FAQS ================= */}
        {section === "faqs" && (
          <>
            <div className="adm-topbar">
              <h1>Dynamic FAQs ({faqsTotal})</h1>
              <button
                className="adm-btn adm-btn-primary"
                type="button"
                onClick={() => openNewFaq(faqSlugFilter)}
              >
                + Add New FAQ
              </button>
            </div>

            {editingFaq ? (
              <div className="adm-card">
                <h2>{editingFaq.id ? "Edit Dynamic FAQ" : "Add Dynamic FAQ"}</h2>
                <div className="adm-grid-2">
                  <div className="adm-field">
                    <label htmlFor="faqSlug">Target Page Slug</label>
                    <input
                      className="adm-input"
                      id="faqSlug"
                      list="faqSlugOptions"
                      value={editingFaq.page_slug}
                      onChange={(e) =>
                        setEditingFaq({ ...editingFaq, page_slug: e.target.value })
                      }
                    />
                    <datalist id="faqSlugOptions">
                      {availableSlugs.map((s) => (
                        <option key={s} value={s}>
                          {s === "index"
                            ? "Homepage (/)"
                            : s === "global"
                            ? "Global (All Content Pages)"
                            : `/${s}/`}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  <div className="adm-field">
                    <label htmlFor="faqOrder">Sort Order</label>
                    <input
                      className="adm-input"
                      id="faqOrder"
                      type="number"
                      value={editingFaq.sort_order}
                      onChange={(e) =>
                        setEditingFaq({
                          ...editingFaq,
                          sort_order: Number(e.target.value || 0),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="faqQuestion">Question *</label>
                  <input
                    className="adm-input"
                    id="faqQuestion"
                    value={editingFaq.question}
                    onChange={(e) =>
                      setEditingFaq({ ...editingFaq, question: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="faqAnswer">Answer *</label>
                  <textarea
                    className="adm-textarea"
                    id="faqAnswer"
                    style={{ minHeight: "110px", fontFamily: "inherit" }}
                    value={editingFaq.answer}
                    onChange={(e) =>
                      setEditingFaq({ ...editingFaq, answer: e.target.value })
                    }
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginBottom: "16px",
                  }}
                >
                  <input
                    checked={editingFaq.is_active}
                    id="faqActive"
                    type="checkbox"
                    onChange={(e) =>
                      setEditingFaq({ ...editingFaq, is_active: e.target.checked })
                    }
                  />
                  <label htmlFor="faqActive" style={{ fontSize: "14px", fontWeight: 600 }}>
                    Active (visible on page &amp; included in FAQPage JSON-LD schema in &lt;head&gt;)
                  </label>
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    className="adm-btn adm-btn-primary"
                    disabled={savingFaq}
                    type="button"
                    onClick={handleSaveFaq}
                  >
                    {savingFaq ? "Saving..." : "Save FAQ"}
                  </button>
                  <button
                    className="adm-btn adm-btn-secondary"
                    type="button"
                    onClick={() => setEditingFaq(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : null}

            <div className="adm-card">
              <div className="adm-toolbar">
                <input
                  aria-label="Search FAQs"
                  className="adm-input"
                  placeholder="Search question, answer, or page slug..."
                  style={{ maxWidth: "340px" }}
                  type="search"
                  value={faqSearch}
                  onChange={(e) => {
                    setFaqOffset(0);
                    setFaqSearch(e.target.value);
                  }}
                />
                <select
                  aria-label="Filter FAQs by page"
                  className="adm-select"
                  style={{ maxWidth: "320px" }}
                  value={faqSlugFilter}
                  onChange={(e) => {
                    setFaqOffset(0);
                    setFaqSlugFilter(e.target.value);
                  }}
                >
                  <option value="all">All Pages</option>
                  {availableSlugs.map((slug) => (
                    <option key={slug} value={slug}>
                      {slug === "global"
                        ? "Global (All Content Pages)"
                        : slug === "index"
                        ? "Homepage (/)"
                        : `/${slug}/`}
                    </option>
                  ))}
                </select>
              </div>

              <div
                aria-label="Dynamic FAQs table"
                className="adm-table-wrapper"
                role="region"
                tabIndex={0}
              >
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Page</th>
                      <th>Order</th>
                      <th>Question &amp; Answer</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {faqs.map((f) => (
                      <tr key={f.id}>
                        <th data-label="Page">
                          {f.page_slug === "index"
                            ? "/"
                            : f.page_slug === "global"
                            ? "global"
                            : `/${f.page_slug}/`}
                        </th>
                        <td data-label="Order">{f.sort_order}</td>
                        <td data-label="Question & Answer">
                          <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                            {f.question}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#475569" }}>
                            {f.answer.slice(0, 160)}
                            {f.answer.length > 160 ? "..." : ""}
                          </div>
                        </td>
                        <td data-label="Status">
                          <button
                            className={`adm-status-pill ${
                              f.is_active ? "adm-pill-scheduled" : "adm-pill-closed"
                            }`}
                            style={{ border: 0, cursor: "pointer" }}
                            type="button"
                            onClick={() => toggleFaqActive(f)}
                          >
                            {f.is_active ? "Active" : "Hidden"}
                          </button>
                        </td>
                        <td data-label="Actions">
                          <div className="adm-row-actions">
                            <button
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              type="button"
                              onClick={() =>
                                setEditingFaq({
                                  id: f.id,
                                  page_slug: f.page_slug,
                                  question: f.question,
                                  answer: f.answer,
                                  sort_order: f.sort_order,
                                  is_active: Boolean(f.is_active),
                                })
                              }
                            >
                              Edit
                            </button>
                            <button
                              className="adm-btn adm-btn-danger adm-btn-sm"
                              type="button"
                              onClick={() => {
                                setPendingDelete({
                                  kind: "faq",
                                  idOrSlug: f.id,
                                  label: f.question,
                                });
                                deleteDialogRef.current?.showModal();
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                itemLabel="FAQs"
                limit={faqLimit}
                offset={faqOffset}
                total={faqsTotal}
                onLimitChange={(l) => {
                  setFaqOffset(0);
                  setFaqLimit(l);
                }}
                onPageChange={setFaqOffset}
              />
            </div>
          </>
        )}

        {/* ================= PAGES & SEO ================= */}
        {section === "pages" && !editingPage && (
          <>
            <div className="adm-topbar">
              <h1>Pages &amp; Dynamic Head SEO ({pagesTotal})</h1>
              <button
                className="adm-btn adm-btn-primary"
                type="button"
                onClick={openNewPage}
              >
                + Create Page
              </button>
            </div>

            <div className="adm-card">
              <div className="adm-toolbar">
                <input
                  aria-label="Search pages by slug, title, or H1"
                  className="adm-input"
                  placeholder="Search slug, SEO title, or H1..."
                  style={{ maxWidth: "360px" }}
                  type="search"
                  value={pageSearch}
                  onChange={(e) => {
                    setPageOffset(0);
                    setPageSearch(e.target.value);
                  }}
                />
                <select
                  aria-label="Filter by category"
                  className="adm-select"
                  style={{ maxWidth: "200px" }}
                  value={pageCat}
                  onChange={(e) => {
                    setPageOffset(0);
                    setPageCat(e.target.value);
                  }}
                >
                  <option value="all">All Categories</option>
                  <option value="core">Core Pages</option>
                  <option value="specialty">Specialties</option>
                  <option value="location">Locations</option>
                  <option value="blog">Blog Posts</option>
                  <option value="other">Other</option>
                </select>
                <select
                  aria-label="Filter by SEO health issue"
                  className="adm-select"
                  style={{ maxWidth: "220px" }}
                  value={pageSeoFilter}
                  onChange={(e) => {
                    setPageOffset(0);
                    setPageSeoFilter(e.target.value);
                  }}
                >
                  <option value="all">All SEO States</option>
                  <option value="missing_title">Missing SEO Title</option>
                  <option value="missing_desc">Missing Meta Description</option>
                  <option value="missing_h1">Missing H1</option>
                  <option value="missing_schema">Missing JSON-LD Schema</option>
                </select>
              </div>

              <div
                aria-label="Pages and SEO table"
                className="adm-table-wrapper"
                role="region"
                tabIndex={0}
              >
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Slug</th>
                      <th>Category</th>
                      <th>SEO Title &amp; Description</th>
                      <th>Schemas</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pages.map((p) => (
                      <tr key={p.id}>
                        <th data-label="Slug">
                          <div style={{ fontWeight: 700 }}>
                            {p.slug === "index" ? "/" : `/${p.slug}/`}
                          </div>
                        </th>
                        <td data-label="Category">{p.category}</td>
                        <td data-label="SEO Title & Description">
                          <div style={{ fontWeight: 600, marginBottom: "4px" }}>
                            {p.seo_title || "(no title)"}
                          </div>
                          <div style={{ color: "#64748b", fontSize: "12.5px" }}>
                            {(p.seo_description || "").slice(0, 130)}
                            {(p.seo_description || "").length > 130 ? "..." : ""}
                          </div>
                        </td>
                        <td data-label="Schemas">{p.schema_count} JSON-LD</td>
                        <td data-label="Actions">
                          <div className="adm-row-actions">
                            <button
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              type="button"
                              onClick={() => openEditPage(p.slug)}
                            >
                              Edit SEO &amp; Content
                            </button>
                            <button
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              type="button"
                              onClick={() => openEditPage(p.slug, "faqs")}
                            >
                              FAQs
                            </button>
                            <a
                              className="adm-btn adm-btn-secondary adm-btn-sm"
                              href={p.slug === "index" ? "/" : `/${p.slug}/`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              View ↗
                            </a>
                            {p.slug !== "index" && p.slug !== "blog" ? (
                              <button
                                className="adm-btn adm-btn-danger adm-btn-sm"
                                type="button"
                                onClick={() => {
                                  setPendingDelete({
                                    kind: "page",
                                    idOrSlug: p.slug,
                                    label: `/${p.slug}/`,
                                  });
                                  deleteDialogRef.current?.showModal();
                                }}
                              >
                                Delete
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                itemLabel="pages"
                limit={pageLimit}
                offset={pageOffset}
                total={pagesTotal}
                onLimitChange={(l) => {
                  setPageOffset(0);
                  setPageLimit(l);
                }}
                onPageChange={setPageOffset}
              />
            </div>
          </>
        )}

        {/* ================= PAGE & SEO EDITOR ================= */}
        {section === "pages" && editingPage && (
          <div className="adm-card">
            <div className="adm-topbar" style={{ marginBottom: "16px" }}>
              <h1>
                {editingPage.isNew
                  ? "Create New Page"
                  : `Editing: /${editingPage.slug === "index" ? "" : `${editingPage.slug}/`}`}
              </h1>
              <div className="adm-row-actions">
                {!editingPage.isNew && editingPage.category === "blog" ? (
                  <button
                    className="adm-btn adm-btn-secondary"
                    type="button"
                    onClick={() => {
                      const targetSlug = editingPage.slug;
                      setEditingPage(null);
                      setSection("blogs");
                      openEditBlog(targetSlug);
                    }}
                  >
                    Open Blog Article Editor
                  </button>
                ) : null}
                <button
                  className="adm-btn adm-btn-secondary"
                  type="button"
                  onClick={() => setEditorTab("faqs")}
                >
                  Page FAQs
                </button>
                <button
                  className="adm-btn adm-btn-secondary"
                  type="button"
                  onClick={() => setEditingPage(null)}
                >
                  Back to List
                </button>
                <button
                  className="adm-btn adm-btn-primary"
                  disabled={savingPage}
                  type="button"
                  onClick={handleSavePage}
                >
                  {savingPage ? "Saving..." : "Save to MySQL"}
                </button>
              </div>
            </div>

            <div aria-label="Page editor tabs" className="adm-tablist" role="tablist">
              <button
                aria-selected={editorTab === "seo"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setEditorTab("seo")}
              >
                SEO &amp; Meta (&lt;head&gt;)
              </button>
              <button
                aria-selected={editorTab === "head"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setEditorTab("head")}
              >
                JSON-LD Schemas &amp; Head Scripts
              </button>
              <button
                aria-selected={editorTab === "content"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setEditorTab("content")}
              >
                Page Content &amp; H1
              </button>
              <button
                aria-selected={editorTab === "faqs"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setEditorTab("faqs")}
              >
                Page FAQs
              </button>
              <button
                aria-selected={editorTab === "sitemap"}
                className="adm-tab"
                role="tab"
                type="button"
                onClick={() => setEditorTab("sitemap")}
              >
                Sitemap
              </button>
            </div>

            {editorTab === "seo" && (
              <div>
                <div className="adm-serp-preview">
                  <div className="adm-serp-url">
                    {editingPage.canonical_url ||
                      `https://khoslastonekidney.com/${editingPage.slug}/`}
                  </div>
                  <p className="adm-serp-title">
                    {editingPage.seo_title || "Page Title Preview"}
                  </p>
                  <p className="adm-serp-desc">
                    {editingPage.seo_description || "Meta description preview..."}
                  </p>
                </div>

                {editingPage.isNew ? (
                  <div className="adm-field">
                    <label htmlFor="edSlug">URL Slug</label>
                    <input
                      className="adm-input"
                      id="edSlug"
                      value={editingPage.slug}
                      onChange={(e) =>
                        setEditingPage({ ...editingPage, slug: e.target.value })
                      }
                    />
                  </div>
                ) : null}

                <div className="adm-field">
                  <label htmlFor="edCategory">Category</label>
                  <select
                    className="adm-select"
                    id="edCategory"
                    value={editingPage.category}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, category: e.target.value })
                    }
                  >
                    <option value="core">core</option>
                    <option value="specialty">specialty</option>
                    <option value="location">location</option>
                    <option value="blog">blog</option>
                    <option value="other">other</option>
                  </select>
                </div>

                <div className="adm-field">
                  <label htmlFor="edTitle">
                    Meta Title ({editingPage.seo_title.length} chars)
                  </label>
                  <input
                    className="adm-input"
                    id="edTitle"
                    value={editingPage.seo_title}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, seo_title: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edDesc">
                    Meta Description ({editingPage.seo_description.length} chars)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edDesc"
                    style={{ minHeight: "80px", fontFamily: "inherit" }}
                    value={editingPage.seo_description}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        seo_description: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edKeywords">Meta Keywords</label>
                  <input
                    className="adm-input"
                    id="edKeywords"
                    value={editingPage.seo_keywords}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        seo_keywords: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edCanonical">Canonical URL</label>
                  <input
                    className="adm-input"
                    id="edCanonical"
                    value={editingPage.canonical_url}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        canonical_url: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edRobots">Robots Directive</label>
                  <input
                    className="adm-input"
                    id="edRobots"
                    value={editingPage.robots}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, robots: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edOgImage">
                    SEO Open Graph Share Image (<code>og:image</code>)
                  </label>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "10px",
                      alignItems: "center",
                    }}
                  >
                    {getPageOgImage(editingPage.og_json_str) ? (
                      <img
                        alt="Open Graph preview"
                        src={getPageOgImage(editingPage.og_json_str)}
                        style={{
                          width: "84px",
                          height: "48px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          border: "1px solid var(--adm-border)",
                          background: "#f8fafc",
                          flexShrink: 0,
                        }}
                      />
                    ) : null}
                    <input
                      className="adm-input"
                      id="edOgImage"
                      placeholder="/assets/images/og-share-preview.webp"
                      style={{ flex: "1 1 240px" }}
                      value={getPageOgImage(editingPage.og_json_str)}
                      onChange={(e) => setPageOgImage(e.target.value)}
                    />
                    <button
                      className="adm-btn adm-btn-secondary"
                      type="button"
                      onClick={() => openMediaPicker("", 0, "page-og")}
                    >
                      Pick from Media
                    </button>
                    <label
                      className="adm-btn adm-btn-primary"
                      style={{ cursor: uploadingImage ? "wait" : "pointer" }}
                    >
                      {uploadingImage ? "Uploading..." : "Upload Local OG Image"}
                      <input
                        accept="image/*"
                        disabled={uploadingImage}
                        style={{ display: "none" }}
                        type="file"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          const uploadedPath = await uploadLocalImage(file, "seo");
                          if (uploadedPath) setPageOgImage(uploadedPath);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="adm-field">
                  <label htmlFor="edOg">Open Graph Tags (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="edOg"
                    value={editingPage.og_json_str}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, og_json_str: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edTwitter">Twitter Card Tags (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="edTwitter"
                    value={editingPage.twitter_json_str}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        twitter_json_str: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}

            {editorTab === "head" && (
              <div>
                <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                  All JSON-LD schemas, page stylesheets, and custom head scripts below are
                  rendered strictly inside <code>&lt;head&gt;</code>, never inside{" "}
                  <code>&lt;body&gt;</code>. Dynamic <code>FAQPage</code> JSON-LD from{" "}
                  <strong>Page FAQs</strong> (or Global/Default FAQs) is also merged
                  automatically inside <code>&lt;head&gt;</code> on SSR View Source.
                </p>

                <div className="adm-field">
                  <label htmlFor="edJsonLd">JSON-LD Schemas Array (JSON)</label>
                  <textarea
                    className="adm-textarea"
                    id="edJsonLd"
                    style={{ minHeight: "260px" }}
                    value={editingPage.json_ld_str}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, json_ld_str: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edExtraCss">
                    Per-Page External Stylesheets (JSON Array)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edExtraCss"
                    style={{ minHeight: "80px" }}
                    value={editingPage.extra_css_str}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        extra_css_str: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edInlineCss">
                    Per-Page Inline CSS Styles rendered in &lt;head&gt; (JSON Array)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edInlineCss"
                    style={{ minHeight: "120px" }}
                    value={editingPage.inline_styles_str}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        inline_styles_str: e.target.value,
                      })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edHeadScripts">
                    Custom &lt;head&gt; Scripts / Snippets (optional)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edHeadScripts"
                    placeholder='<script>...</script> or custom JS'
                    style={{ minHeight: "100px" }}
                    value={editingPage.head_scripts}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        head_scripts: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}

            {editorTab === "content" && (
              <div>
                <div className="adm-field">
                  <label htmlFor="edH1">Primary H1 Heading</label>
                  <input
                    className="adm-input"
                    id="edH1"
                    value={editingPage.h1}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, h1: e.target.value })
                    }
                  />
                </div>

                <div className="adm-field">
                  <label htmlFor="edMainHtml">
                    Body Content HTML (script/style tags are automatically stripped from
                    body)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edMainHtml"
                    style={{ minHeight: "380px" }}
                    value={editingPage.main_html}
                    onChange={(e) =>
                      setEditingPage({ ...editingPage, main_html: e.target.value })
                    }
                  />
                </div>
              </div>
            )}

            {editorTab === "faqs" && (
              <div>
                {editingPage.isNew || !editingPage.slug.trim() ? (
                  <p style={{ color: "#64748b", margin: 0 }}>
                    Save this new page first (with a valid URL slug), then you can
                    add and manage page-specific FAQs here.
                  </p>
                ) : (
                  <PageFaqsManager
                    pageSlug={editingPage.slug}
                    onChanged={loadOverview}
                    onToast={showToast}
                  />
                )}
              </div>
            )}

            {editorTab === "sitemap" && (
              <div>
                <div className="adm-field">
                  <label htmlFor="edLastmod">Last Modified (YYYY-MM-DD)</label>
                  <input
                    className="adm-input"
                    id="edLastmod"
                    value={editingPage.sitemap_lastmod}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        sitemap_lastmod: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="adm-field">
                  <label htmlFor="edFreq">Change Frequency</label>
                  <select
                    className="adm-select"
                    id="edFreq"
                    value={editingPage.sitemap_changefreq}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        sitemap_changefreq: e.target.value,
                      })
                    }
                  >
                    <option value="daily">daily</option>
                    <option value="weekly">weekly</option>
                    <option value="monthly">monthly</option>
                    <option value="yearly">yearly</option>
                  </select>
                </div>
                <div className="adm-field">
                  <label htmlFor="edPriority">Priority (0.0 – 1.0)</label>
                  <input
                    className="adm-input"
                    id="edPriority"
                    value={editingPage.sitemap_priority}
                    onChange={(e) =>
                      setEditingPage({
                        ...editingPage,
                        sitemap_priority: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= INQUIRIES ================= */}
        {section === "inquiries" && (
          <>
            <div className="adm-topbar">
              <h1>Appointments &amp; Patient Inquiries ({inquiriesTotal})</h1>
            </div>
            <div className="adm-card">
              <div className="adm-toolbar">
                <input
                  aria-label="Search inquiries"
                  className="adm-input"
                  placeholder="Search patient name, phone, ref..."
                  style={{ maxWidth: "320px" }}
                  type="search"
                  value={inqSearch}
                  onChange={(e) => {
                    setInqOffset(0);
                    setInqSearch(e.target.value);
                  }}
                />
                <select
                  aria-label="Filter inquiries by status"
                  className="adm-select"
                  style={{ maxWidth: "180px" }}
                  value={inqStatusFilter}
                  onChange={(e) => {
                    setInqOffset(0);
                    setInqStatusFilter(e.target.value);
                  }}
                >
                  <option value="all">All Statuses</option>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              {inquiries.length === 0 ? (
                <p style={{ color: "#64748b", margin: 0 }}>
                  No inquiries match your filter.
                </p>
              ) : (
                <div
                  aria-label="Patient inquiries table"
                  className="adm-table-wrapper"
                  role="region"
                  tabIndex={0}
                >
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Ref</th>
                        <th>Patient &amp; Contact</th>
                        <th>Details</th>
                        <th>Status</th>
                        <th>Staff Notes</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inquiries.map((inq) => (
                        <tr key={inq.id}>
                          <th data-label="Ref">{inq.inquiry_ref}</th>
                          <td data-label="Patient & Contact">
                            <div style={{ fontWeight: 700 }}>{inq.name}</div>
                            <div>{inq.phone}</div>
                            {inq.email ? (
                              <div style={{ fontSize: "12px", color: "#64748b" }}>
                                {inq.email}
                              </div>
                            ) : null}
                          </td>
                          <td data-label="Details">
                            <div>{inq.service || inq.form_type}</div>
                            {inq.city ? (
                              <div style={{ fontSize: "12px", color: "#64748b" }}>
                                City: {inq.city}
                              </div>
                            ) : null}
                            {inq.message ? (
                              <div style={{ fontSize: "12.5px", marginTop: "4px" }}>
                                {inq.message}
                              </div>
                            ) : null}
                          </td>
                          <td data-label="Status">
                            <select
                              aria-label={`Status for ${inq.name}`}
                              className="adm-select"
                              style={{ minWidth: "130px" }}
                              value={inq.status}
                              onChange={(e) =>
                                updateInquiry(inq.id, { status: e.target.value })
                              }
                            >
                              <option value="new">new</option>
                              <option value="contacted">contacted</option>
                              <option value="scheduled">scheduled</option>
                              <option value="closed">closed</option>
                            </select>
                          </td>
                          <td data-label="Staff Notes">
                            <input
                              aria-label={`Notes for ${inq.name}`}
                              className="adm-input"
                              defaultValue={inq.admin_notes || ""}
                              placeholder="Add coordinator note..."
                              onBlur={(e) => {
                                if (e.target.value !== (inq.admin_notes || "")) {
                                  updateInquiry(inq.id, {
                                    admin_notes: e.target.value,
                                  });
                                }
                              }}
                            />
                          </td>
                          <td data-label="Actions">
                            <button
                              className="adm-btn adm-btn-danger adm-btn-sm"
                              type="button"
                              onClick={() => deleteInquiry(inq.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PaginationBar
                itemLabel="inquiries"
                limit={inqLimit}
                offset={inqOffset}
                total={inquiriesTotal}
                onLimitChange={(l) => {
                  setInqOffset(0);
                  setInqLimit(l);
                }}
                onPageChange={setInqOffset}
              />
            </div>
          </>
        )}

        {/* ================= REDIRECTS ================= */}
        {section === "redirects" && (
          <>
            <div className="adm-topbar">
              <h1>URL Redirects ({redirects.length})</h1>
            </div>
            <div className="adm-card">
              <h2>Add Redirect</h2>
              <div className="adm-toolbar">
                <input
                  aria-label="Source path"
                  className="adm-input"
                  placeholder="/old-slug/"
                  style={{ maxWidth: "280px" }}
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                />
                <input
                  aria-label="Destination path"
                  className="adm-input"
                  placeholder="/new-slug/"
                  style={{ maxWidth: "280px" }}
                  value={newDest}
                  onChange={(e) => setNewDest(e.target.value)}
                />
                <button
                  className="adm-btn adm-btn-primary"
                  type="button"
                  onClick={addRedirect}
                >
                  Add Redirect
                </button>
              </div>

              <div
                aria-label="Redirects table"
                className="adm-table-wrapper"
                role="region"
                tabIndex={0}
              >
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Source Path</th>
                      <th>Destination Path</th>
                      <th>Type</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRedirects.map((r) => (
                      <tr key={r.id}>
                        <th data-label="Source Path">{r.source_path}</th>
                        <td data-label="Destination Path">{r.destination_path}</td>
                        <td data-label="Type">
                          {r.permanent ? "301/308 Permanent" : "302 Temporary"}
                        </td>
                        <td data-label="Action">
                          <button
                            className="adm-btn adm-btn-danger adm-btn-sm"
                            type="button"
                            onClick={() => deleteRedirect(r.id)}
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                itemLabel="redirects"
                limit={redirLimit}
                offset={redirOffset}
                total={redirects.length}
                onLimitChange={(l) => {
                  setRedirOffset(0);
                  setRedirLimit(l);
                }}
                onPageChange={setRedirOffset}
              />
            </div>
          </>
        )}

        {/* ================= MEDIA LIBRARY ================= */}
        {section === "media" && (
          <>
            <div className="adm-topbar">
              <h1>Media Library ({mediaTotal} images)</h1>
            </div>
            <div className="adm-card">
              <div className="adm-toolbar">
                <input
                  aria-label="Search images"
                  className="adm-input"
                  placeholder="Filter images by filename..."
                  style={{ maxWidth: "320px" }}
                  type="search"
                  value={mediaQuery}
                  onChange={(e) => {
                    setMediaOffset(0);
                    setMediaQuery(e.target.value);
                  }}
                />
                <select
                  aria-label="Target upload folder"
                  className="adm-select"
                  style={{ maxWidth: "180px" }}
                  value={mediaUploadFolder}
                  onChange={(e) =>
                    setMediaUploadFolder(
                      e.target.value as "seo" | "blog" | "uploads"
                    )
                  }
                >
                  <option value="seo">Folder: /images/seo/</option>
                  <option value="blog">Folder: /images/blog/</option>
                  <option value="uploads">Folder: /images/uploads/</option>
                </select>
                <label
                  className="adm-btn adm-btn-primary"
                  style={{ cursor: uploadingImage ? "wait" : "pointer" }}
                >
                  {uploadingImage ? "Uploading..." : "+ Upload Local Image"}
                  <input
                    accept="image/*"
                    disabled={uploadingImage}
                    style={{ display: "none" }}
                    type="file"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      const uploadedPath = await uploadLocalImage(
                        file,
                        mediaUploadFolder
                      );
                      if (uploadedPath) {
                        setMediaOffset(0);
                        loadMedia();
                      }
                    }}
                  />
                </label>
              </div>
              <div className="adm-media-grid">
                {mediaFiles.map((f) => (
                  <div className="adm-media-card" key={f.path}>
                    <div>
                      <img
                        alt={f.name}
                        loading="lazy"
                        src={f.path}
                        style={{
                          width: "100%",
                          height: "110px",
                          objectFit: "cover",
                          borderRadius: "6px",
                          marginBottom: "8px",
                          background: "#f1f5f9",
                        }}
                      />
                      <div
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          wordBreak: "break-all",
                          marginBottom: "8px",
                        }}
                      >
                        {f.path}
                      </div>
                    </div>
                    <button
                      className="adm-btn adm-btn-secondary adm-btn-sm"
                      style={{ width: "100%" }}
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(f.path);
                        showToast("success", `Copied: ${f.path}`);
                      }}
                    >
                      Copy Path
                    </button>
                  </div>
                ))}
              </div>

              <PaginationBar
                itemLabel="images"
                limit={mediaLimit}
                offset={mediaOffset}
                total={mediaTotal}
                onLimitChange={(l) => {
                  setMediaOffset(0);
                  setMediaLimit(l);
                }}
                onPageChange={setMediaOffset}
              />
            </div>
          </>
        )}

        {/* ================= GLOBAL SETTINGS ================= */}
        {section === "settings" && (
          <>
            <div className="adm-topbar">
              <h1>Global Header, Footer Scripts &amp; SEO Settings</h1>
              <button
                className="adm-btn adm-btn-primary"
                disabled={savingSettings}
                type="button"
                onClick={saveSettings}
              >
                {savingSettings ? "Saving..." : "Save Settings"}
              </button>
            </div>

            <div className="adm-card">
              <div className="adm-tablist" role="tablist" aria-label="Settings sections">
                <button
                  aria-selected={settingsPage === 0}
                  className="adm-tab"
                  role="tab"
                  type="button"
                  onClick={() => setSettingsPage(0)}
                >
                  1. Header &amp; Footer Scripts
                </button>
                <button
                  aria-selected={settingsPage === 1}
                  className="adm-tab"
                  role="tab"
                  type="button"
                  onClick={() => setSettingsPage(1)}
                >
                  2. Sitemap, Robots &amp; LLMs.txt
                </button>
                <button
                  aria-selected={settingsPage === 2}
                  className="adm-tab"
                  role="tab"
                  type="button"
                  onClick={() => setSettingsPage(2)}
                >
                  3. Site &amp; Head SEO Config
                </button>
              </div>

              {settingsPage === 0 && (
                <div>
                  <h2 style={{ marginTop: 0 }}>Global Header &amp; Footer Scripts</h2>
                  <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                    Paste tracking, analytics, verification, or widget snippets below (e.g.
                    Google Tag Manager, Google Analytics, Meta Pixel, Microsoft Clarity,
                    chat widgets). Scripts saved here are injected on every public page.
                  </p>

                  <div className="adm-field">
                    <label htmlFor="set-global_header_scripts">
                      Global Header Scripts (rendered inside <code>&lt;head&gt;</code>)
                    </label>
                    <textarea
                      className="adm-textarea"
                      id="set-global_header_scripts"
                      placeholder={`<!-- Example: Google Analytics / Tag Manager / Meta Pixel -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){dataLayer.push(arguments);}\n  gtag('js', new Date());\n  gtag('config', 'G-XXXXXXXXXX');\n</script>`}
                      style={{ minHeight: "160px" }}
                      value={settings.global_header_scripts ?? ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          global_header_scripts: e.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="adm-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="set-global_footer_scripts">
                      Global Footer Scripts (rendered before <code>&lt;/body&gt;</code>)
                    </label>
                    <textarea
                      className="adm-textarea"
                      id="set-global_footer_scripts"
                      placeholder={`<!-- Example: GTM noscript, chat widget, or deferred scripts -->\n<script>\n  // Custom footer script\n</script>`}
                      style={{ minHeight: "160px" }}
                      value={settings.global_footer_scripts ?? ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          global_footer_scripts: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {settingsPage === 1 && (
                <div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      marginBottom: "10px",
                    }}
                  >
                    <h2 style={{ margin: 0 }}>
                      Dynamic SEO &amp; AI Files (<code>sitemap.xml</code>,{" "}
                      <code>robots.txt</code>, <code>llms.txt</code>)
                    </h2>
                    <div className="adm-row-actions">
                      <a
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        href="/sitemap.xml"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        sitemap.xml ↗
                      </a>
                      <a
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        href="/robots.txt"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        robots.txt ↗
                      </a>
                      <a
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        href="/llms.txt"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        llms.txt ↗
                      </a>
                      <a
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        href="/llms.text"
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        llms.text ↗
                      </a>
                    </div>
                  </div>
                  <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                    All three files are generated dynamically from MySQL. Leave{" "}
                    <code>robots.txt</code> or <code>llms.txt</code> blank to use the
                    automatic MySQL-driven output, or customize them below.
                  </p>

                  <div className="adm-field">
                    <label htmlFor="set-robots_txt">
                      Dynamic <code>robots.txt</code> Directives (optional override)
                    </label>
                    <textarea
                      className="adm-textarea"
                      id="set-robots_txt"
                      placeholder={`User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\nDisallow: /config/\nDisallow: /includes/\nSitemap: {{SITE_URL}}/sitemap.xml`}
                      style={{ minHeight: "135px" }}
                      value={settings.robots_txt ?? ""}
                      onChange={(e) =>
                        setSettings({ ...settings, robots_txt: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field">
                    <label htmlFor="set-llms_txt">
                      Dynamic <code>/llms.txt</code> &amp; <code>/llms.text</code> Content
                      (optional; supports <code>{"{{SITE_URL}}"}</code> and{" "}
                      <code>{"{{DYNAMIC_PAGES}}"}</code>)
                    </label>
                    <textarea
                      className="adm-textarea"
                      id="set-llms_txt"
                      placeholder={`Leave blank to auto-generate llms.txt from all active MySQL pages, specialties, locations, and blog posts.\n\nOr write custom Markdown and insert {{DYNAMIC_PAGES}} where the dynamic page directory should appear.`}
                      style={{ minHeight: "145px" }}
                      value={settings.llms_txt ?? ""}
                      onChange={(e) =>
                        setSettings({ ...settings, llms_txt: e.target.value })
                      }
                    />
                  </div>

                  <div className="adm-field" style={{ marginBottom: 0 }}>
                    <label htmlFor="set-sitemap_exclude_slugs">
                      Sitemap Excluded Slugs (comma or space separated; <code>noindex</code>{" "}
                      pages are already excluded automatically)
                    </label>
                    <input
                      className="adm-input"
                      id="set-sitemap_exclude_slugs"
                      placeholder="e.g. thank-you, draft-page"
                      value={settings.sitemap_exclude_slugs ?? ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          sitemap_exclude_slugs: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {settingsPage === 2 && (
                <div>
                  <h2 style={{ marginTop: 0 }}>Global Site &amp; Head SEO Configuration</h2>
                  {[
                    { key: "site_name", label: "Site Name" },
                    { key: "site_url", label: "Primary Site URL" },
                    {
                      key: "google_site_verification",
                      label: "Google Site Verification Meta Token",
                    },
                    { key: "gtm_id", label: "Google Tag Manager ID (Reference)" },
                    { key: "ga_id", label: "Google Analytics Measurement ID (Reference)" },
                  ].map((item) => (
                    <div className="adm-field" key={item.key}>
                      <label htmlFor={`set-${item.key}`}>{item.label}</label>
                      <input
                        className="adm-input"
                        id={`set-${item.key}`}
                        value={settings[item.key] ?? ""}
                        onChange={(e) =>
                          setSettings({ ...settings, [item.key]: e.target.value })
                        }
                      />
                    </div>
                  ))}

                  <div className="adm-field">
                    <label htmlFor="set-default_og_image">
                      Default Open Graph Share Image (<code>default_og_image</code>)
                    </label>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "10px",
                        alignItems: "center",
                      }}
                    >
                      {settings.default_og_image ? (
                        <img
                          alt="Default Open Graph preview"
                          src={settings.default_og_image}
                          style={{
                            width: "84px",
                            height: "48px",
                            objectFit: "cover",
                            borderRadius: "6px",
                            border: "1px solid var(--adm-border)",
                            background: "#f8fafc",
                            flexShrink: 0,
                          }}
                        />
                      ) : null}
                      <input
                        className="adm-input"
                        id="set-default_og_image"
                        placeholder="/assets/images/og-share-preview.webp"
                        style={{ flex: "1 1 240px" }}
                        value={settings.default_og_image ?? ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            default_og_image: e.target.value,
                          })
                        }
                      />
                      <button
                        className="adm-btn adm-btn-secondary"
                        type="button"
                        onClick={() => openMediaPicker("", 0, "default-og")}
                      >
                        Pick Image
                      </button>
                      <label
                        className="adm-btn adm-btn-primary"
                        style={{ cursor: uploadingImage ? "wait" : "pointer" }}
                      >
                        {uploadingImage ? "Uploading..." : "Upload Local OG Image"}
                        <input
                          accept="image/*"
                          disabled={uploadingImage}
                          style={{ display: "none" }}
                          type="file"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            const uploadedPath = await uploadLocalImage(file, "seo");
                            if (uploadedPath) {
                              setSettings((prev) => ({
                                ...prev,
                                default_og_image: uploadedPath,
                              }));
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: "22px",
                      paddingTop: "18px",
                      borderTop: "1px solid var(--adm-border)",
                    }}
                  >
                    <h2 style={{ marginTop: 0 }}>
                      Cloudflare Turnstile (Contact &amp; Appointment Form CAPTCHA)
                    </h2>
                    <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                      Controls the Turnstile widget rendered on contact, appointment,
                      and location inquiry forms and server-side verification in{" "}
                      <code>/api/submit-inquiry/</code>.
                    </p>

                    <div className="adm-grid-2">
                      <div className="adm-field">
                        <label htmlFor="set-turnstile_enabled">
                          Turnstile Status
                        </label>
                        <select
                          className="adm-select"
                          id="set-turnstile_enabled"
                          value={settings.turnstile_enabled ?? "true"}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              turnstile_enabled: e.target.value,
                            })
                          }
                        >
                          <option value="true">Enabled</option>
                          <option value="false">Disabled</option>
                        </select>
                      </div>

                      <div className="adm-field">
                        <label htmlFor="set-turnstile_site_key">
                          Cloudflare Turnstile Site Key (Public)
                        </label>
                        <input
                          className="adm-input"
                          id="set-turnstile_site_key"
                          placeholder="0x4AAAAAAGhDFeKEsUoPWhNj"
                          value={settings.turnstile_site_key ?? ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              turnstile_site_key: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="adm-field">
                      <label htmlFor="set-turnstile_secret_key">
                        Cloudflare Turnstile Secret Key (Server Verification)
                      </label>
                      <input
                        autoComplete="off"
                        className="adm-input"
                        id="set-turnstile_secret_key"
                        placeholder="Enter Turnstile secret key (or set TURNSTILE_SECRET_KEY in .env)"
                        type="password"
                        value={settings.turnstile_secret_key ?? ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            turnstile_secret_key: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: "22px",
                      paddingTop: "18px",
                      borderTop: "1px solid var(--adm-border)",
                    }}
                  >
                    <h2 style={{ marginTop: 0 }}>
                      Nodemailer SMTP (Booking &amp; Contact Email Notifications)
                    </h2>
                    <p style={{ marginTop: 0, color: "#475569", fontSize: "13.5px" }}>
                      Automatically sends clinic email alerts and optional patient confirmation
                      emails whenever someone submits an Appointment Booking or Contact form via{" "}
                      <code>/api/submit-inquiry/</code>. Values saved here override{" "}
                      <code>.env</code>.
                    </p>

                    <div className="adm-grid-2">
                      <div className="adm-field">
                        <label htmlFor="set-smtp_enabled">Email Notifications</label>
                        <select
                          className="adm-select"
                          id="set-smtp_enabled"
                          value={settings.smtp_enabled ?? "true"}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_enabled: e.target.value })
                          }
                        >
                          <option value="true">Enabled</option>
                          <option value="false">Disabled</option>
                        </select>
                      </div>

                      <div className="adm-field">
                        <label htmlFor="set-inquiry_notify_email">
                          Clinic Notification Recipient Email(s)
                        </label>
                        <input
                          className="adm-input"
                          id="set-inquiry_notify_email"
                          placeholder="appointments@khoslastonekidney.com"
                          value={settings.inquiry_notify_email ?? ""}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              inquiry_notify_email: e.target.value,
                            })
                          }
                        />
                      </div>
                    </div>

                    <div className="adm-grid-2">
                      <div className="adm-field">
                        <label htmlFor="set-smtp_host">SMTP Host</label>
                        <input
                          className="adm-input"
                          id="set-smtp_host"
                          placeholder="smtp.gmail.com"
                          value={settings.smtp_host ?? ""}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_host: e.target.value })
                          }
                        />
                      </div>

                      <div className="adm-field">
                        <label htmlFor="set-smtp_port">SMTP Port</label>
                        <input
                          className="adm-input"
                          id="set-smtp_port"
                          placeholder="587 (STARTTLS) or 465 (SSL)"
                          value={settings.smtp_port ?? ""}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_port: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="adm-grid-2">
                      <div className="adm-field">
                        <label htmlFor="set-smtp_user">SMTP Username / Email</label>
                        <input
                          autoComplete="off"
                          className="adm-input"
                          id="set-smtp_user"
                          placeholder="your-email@gmail.com"
                          value={settings.smtp_user ?? ""}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_user: e.target.value })
                          }
                        />
                      </div>

                      <div className="adm-field">
                        <label htmlFor="set-smtp_pass">SMTP Password / App Password</label>
                        <input
                          autoComplete="new-password"
                          className="adm-input"
                          id="set-smtp_pass"
                          placeholder="16-char App Password (or set SMTP_PASS in .env)"
                          type="password"
                          value={settings.smtp_pass ?? ""}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_pass: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="adm-grid-2">
                      <div className="adm-field">
                        <label htmlFor="set-smtp_from">From Address</label>
                        <input
                          className="adm-input"
                          id="set-smtp_from"
                          placeholder="Khosla Hospital <appointments@khoslastonekidney.com>"
                          value={settings.smtp_from ?? ""}
                          onChange={(e) =>
                            setSettings({ ...settings, smtp_from: e.target.value })
                          }
                        />
                      </div>

                      <div className="adm-field">
                        <label htmlFor="set-smtp_send_patient_confirmation">
                          Patient Confirmation Auto-Reply
                        </label>
                        <select
                          className="adm-select"
                          id="set-smtp_send_patient_confirmation"
                          value={settings.smtp_send_patient_confirmation ?? "true"}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              smtp_send_patient_confirmation: e.target.value,
                            })
                          }
                        >
                          <option value="true">
                            Enabled (send confirmation when patient supplies email)
                          </option>
                          <option value="false">Disabled (notify clinic only)</option>
                        </select>
                      </div>
                    </div>

                    <div className="adm-row-actions">
                      <button
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        disabled={testingSmtp}
                        type="button"
                        onClick={handleTestSmtpEmail}
                      >
                        {testingSmtp ? "Sending Test..." : "Send Test Email"}
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      marginTop: "22px",
                      paddingTop: "18px",
                      borderTop: "1px solid var(--adm-border)",
                    }}
                  >
                    <h2 style={{ marginTop: 0 }}>
                      Dynamic <code>FAQPage</code> Schema (&lt;head&gt;) Behavior
                    </h2>
                    <div className="adm-field">
                      <label htmlFor="set-faq_global_fallback">
                        Global / Default FAQ Schema Fallback for All Pages
                      </label>
                      <select
                        className="adm-select"
                        id="set-faq_global_fallback"
                        value={settings.faq_global_fallback ?? "true"}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            faq_global_fallback: e.target.value,
                          })
                        }
                      >
                        <option value="true">
                          Enabled — emit dynamic FAQPage JSON-LD in &lt;head&gt; on every
                          page (page FAQs → global FAQs → default FAQs)
                        </option>
                        <option value="false">
                          Page / Global only — only emit FAQPage schema when page-specific or
                          global FAQs exist
                        </option>
                      </select>
                    </div>
                  </div>

                  {Object.entries(settings)
                    .filter(
                      ([key]) =>
                        ![
                          "global_header_scripts",
                          "global_footer_scripts",
                          "robots_txt",
                          "llms_txt",
                          "sitemap_exclude_slugs",
                          "turnstile_enabled",
                          "turnstile_site_key",
                          "turnstile_secret_key",
                          "smtp_enabled",
                          "smtp_host",
                          "smtp_port",
                          "smtp_secure",
                          "smtp_user",
                          "smtp_pass",
                          "smtp_from",
                          "inquiry_notify_email",
                          "smtp_send_patient_confirmation",
                          "faq_global_fallback",
                          "site_name",
                          "site_url",
                          "google_site_verification",
                          "default_og_image",
                          "gtm_id",
                          "ga_id",
                        ].includes(key)
                    )
                    .map(([key, val]) => (
                      <div className="adm-field" key={key}>
                        <label htmlFor={`set-${key}`}>{key}</label>
                        <input
                          className="adm-input"
                          id={`set-${key}`}
                          value={val}
                          onChange={(e) =>
                            setSettings({ ...settings, [key]: e.target.value })
                          }
                        />
                      </div>
                    ))}
                </div>
              )}

              <PaginationBar
                itemLabel="settings groups"
                limit={1}
                offset={settingsPage}
                total={3}
                onPageChange={(nextOffset) =>
                  setSettingsPage(Math.min(2, Math.max(0, nextOffset)) as 0 | 1 | 2)
                }
              />
            </div>
          </>
        )}
        </main>
      </div>

      {/* Native <dialog> delete confirmation */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby="del-dialog-title"
        className="adm-dialog"
      >
        <h2 id="del-dialog-title" style={{ marginTop: 0 }}>
          Confirm Delete
        </h2>
        <p style={{ color: "#475569", marginBottom: "20px" }}>
          Are you sure you want to permanently delete{" "}
          <strong>{pendingDelete?.label}</strong> from MySQL?
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
          <button
            autoFocus
            className="adm-btn adm-btn-secondary"
            type="button"
            onClick={() => {
              deleteDialogRef.current?.close();
              setPendingDelete(null);
            }}
          >
            Cancel
          </button>
          <button
            className="adm-btn adm-btn-danger"
            type="button"
            onClick={executeDelete}
          >
            Delete
          </button>
        </div>
      </dialog>

      {/* Native <dialog> Media Picker for Blogs */}
      <dialog
        ref={mediaPickerRef}
        aria-labelledby="media-picker-title"
        className="adm-dialog adm-dialog-wide"
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "14px",
          }}
        >
          <h2 id="media-picker-title" style={{ margin: 0 }}>
            {pickerTarget === "page-og" || pickerTarget === "blog-og"
              ? "Select Open Graph Share Image"
              : pickerTarget === "default-og"
              ? "Select Default Open Graph Image"
              : "Select Featured Image"}
          </h2>
          <button
            className="adm-btn adm-btn-secondary"
            type="button"
            onClick={() => mediaPickerRef.current?.close()}
          >
            Close
          </button>
        </div>
        <div className="adm-toolbar">
          <input
            aria-label="Filter images"
            className="adm-input"
            placeholder="Search images..."
            type="search"
            value={pickerQuery}
            onChange={(e) => openMediaPicker(e.target.value, 0)}
          />
          <label
            className="adm-btn adm-btn-primary"
            style={{ cursor: uploadingImage ? "wait" : "pointer" }}
          >
            {uploadingImage ? "Uploading..." : "+ Upload from Computer"}
            <input
              accept="image/*"
              disabled={uploadingImage}
              style={{ display: "none" }}
              type="file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const folder = pickerTarget === "blog" ? "blog" : "seo";
                const uploadedPath = await uploadLocalImage(file, folder);
                if (uploadedPath) {
                  applyPickedImagePath(uploadedPath, pickerTarget);
                  mediaPickerRef.current?.close();
                }
              }}
            />
          </label>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: "10px",
          }}
        >
          {pickerImages.map((img) => (
            <button
              key={img.path}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "8px",
                padding: "6px",
                background: "#ffffff",
                cursor: "pointer",
                textAlign: "left",
              }}
              type="button"
              onClick={() => {
                applyPickedImagePath(img.path, pickerTarget);
                mediaPickerRef.current?.close();
              }}
            >
              <img
                alt={img.name}
                src={img.path}
                style={{
                  width: "100%",
                  height: "84px",
                  objectFit: "cover",
                  borderRadius: "4px",
                  marginBottom: "4px",
                }}
              />
              <div style={{ fontSize: "11px", wordBreak: "break-all" }}>
                {img.name}
              </div>
            </button>
          ))}
        </div>
        <PaginationBar
          itemLabel="images"
          limit={PICKER_LIMIT}
          offset={pickerOffset}
          total={pickerTotal}
          onPageChange={(nextOffset) => openMediaPicker(pickerQuery, nextOffset)}
        />
      </dialog>
    </div>
  );
}
