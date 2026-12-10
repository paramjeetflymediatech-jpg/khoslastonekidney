"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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

type EditorTab = "seo" | "head" | "content" | "sitemap";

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
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Overview
  const [overview, setOverview] = useState<OverviewData | null>(null);

  // Blogs
  const [blogs, setBlogs] = useState<BlogListItem[]>([]);
  const [blogsTotal, setBlogsTotal] = useState(0);
  const [blogSearch, setBlogSearch] = useState("");
  const [blogLimit, setBlogLimit] = useState(20);
  const [blogOffset, setBlogOffset] = useState(0);
  const [editingBlog, setEditingBlog] = useState<EditableBlog | null>(null);
  const [blogPreviewMode, setBlogPreviewMode] = useState(false);
  const [savingBlog, setSavingBlog] = useState(false);
  const blogTextareaRef = useRef<HTMLTextAreaElement>(null);

  // FAQs
  const [faqs, setFaqs] = useState<FaqRowItem[]>([]);
  const [faqsTotal, setFaqsTotal] = useState(0);
  const [faqSlugFilter, setFaqSlugFilter] = useState("all");
  const [faqSearch, setFaqSearch] = useState("");
  const [faqLimit, setFaqLimit] = useState(20);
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
  const [pageLimit, setPageLimit] = useState(20);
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

  // Media Picker dialog for Blog featured image
  const mediaPickerRef = useRef<HTMLDialogElement>(null);
  const [pickerImages, setPickerImages] = useState<MediaFile[]>([]);
  const [pickerQuery, setPickerQuery] = useState("");

  // Inquiries
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [inquiriesTotal, setInquiriesTotal] = useState(0);
  const [inqStatusFilter, setInqStatusFilter] = useState("all");
  const [inqSearch, setInqSearch] = useState("");
  const [inqLimit, setInqLimit] = useState(20);
  const [inqOffset, setInqOffset] = useState(0);

  // Redirects
  const [redirects, setRedirects] = useState<RedirectRow[]>([]);
  const [redirOffset, setRedirOffset] = useState(0);
  const [newSource, setNewSource] = useState("");
  const [newDest, setNewDest] = useState("");

  // Media Library
  const [mediaFiles, setMediaFiles] = useState<MediaFile[]>([]);
  const [mediaTotal, setMediaTotal] = useState(0);
  const [mediaQuery, setMediaQuery] = useState("");
  const [mediaLimit, setMediaLimit] = useState(24);
  const [mediaOffset, setMediaOffset] = useState(0);

  // Settings
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [savingSettings, setSavingSettings] = useState(false);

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
      limit: String(pageLimit),
      offset: String(pageOffset),
    });
    const res = await fetch(`/api/admin/pages/?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setPages(data.pages || []);
      setPagesTotal(data.total || 0);
    }
  }, [pageSearch, pageCat, pageLimit, pageOffset]);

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

  // --- BLOG HANDLERS ---
  const openNewBlog = () => {
    setBlogPreviewMode(false);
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
      featured_image: "/assets/images/og-share-preview.png",
      seo_title: "",
      seo_description: "",
      seo_keywords: "",
      canonical_url: "",
      article_html:
        "<p>Write your clinical article introduction here.</p>\n<h2>Symptoms &amp; Diagnosis</h2>\n<p>Explain symptoms and diagnostic evaluation.</p>\n<h2>Treatment Options</h2>\n<p>Describe minimally invasive laser or surgical care.</p>",
    });
  };

  const openEditBlog = async (slug: string) => {
    const res = await fetch(`/api/admin/blogs/${encodeURIComponent(slug)}/`);
    if (!res.ok) {
      showToast("error", "Failed to load blog post.");
      return;
    }
    const { blog } = await res.json();
    setBlogPreviewMode(false);
    setEditingBlog({ ...blog, isNew: false });
  };

  const handleSaveBlog = async () => {
    if (!editingBlog) return;
    if (!editingBlog.title.trim() || !editingBlog.article_html.trim()) {
      showToast("error", "Blog title and article content are required.");
      return;
    }

    setSavingBlog(true);
    try {
      const res = editingBlog.isNew
        ? await fetch("/api/admin/blogs/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(editingBlog),
          })
        : await fetch(
            `/api/admin/blogs/${encodeURIComponent(editingBlog.slug)}/`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(editingBlog),
            }
          );

      const data = await res.json();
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
    } finally {
      setSavingBlog(false);
    }
  };

  const insertHtmlSnippet = (openTag: string, closeTag: string) => {
    if (!editingBlog) return;
    const ta = blogTextareaRef.current;
    if (!ta) {
      setEditingBlog({
        ...editingBlog,
        article_html: `${editingBlog.article_html}\n${openTag}Text${closeTag}`,
      });
      return;
    }
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const val = editingBlog.article_html;
    const selected = val.slice(start, end) || "Text";
    const nextVal = `${val.slice(0, start)}${openTag}${selected}${closeTag}${val.slice(end)}`;
    setEditingBlog({ ...editingBlog, article_html: nextVal });
  };

  const openMediaPicker = async (q = "") => {
    setPickerQuery(q);
    const res = await fetch(
      `/api/admin/media/?q=${encodeURIComponent(q)}&limit=36&offset=0`
    );
    if (res.ok) {
      const d = await res.json();
      setPickerImages(d.files || []);
    }
    mediaPickerRef.current?.showModal();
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
      const data = await res.json();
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
    } finally {
      setSavingFaq(false);
    }
  };

  const toggleFaqActive = async (faq: FaqRowItem) => {
    const res = await fetch(`/api/admin/faqs/${faq.id}/`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: faq.is_active ? 0 : 1 }),
    });
    if (res.ok) {
      showToast("success", `FAQ ${faq.is_active ? "disabled" : "enabled"}.`);
      loadFaqs();
      loadOverview();
    }
  };

  // --- PAGE HANDLERS ---
  const openEditPage = async (slug: string) => {
    const res = await fetch(`/api/admin/pages/${encodeURIComponent(slug)}/`);
    if (!res.ok) {
      showToast("error", "Failed to load page data.");
      return;
    }
    const { page } = await res.json();
    setEditorTab("seo");
    setEditingPage({
      isNew: false,
      slug: page.slug,
      category: page.category || "core",
      h1: page.h1 || "",
      seo_title: page.seo_title || "",
      seo_description: page.seo_description || "",
      seo_keywords: page.seo_keywords || "",
      canonical_url: page.canonical_url || "",
      robots: page.robots || "index, follow",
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
      head_scripts: page.head_scripts || "",
      main_html: page.main_html || "",
      sitemap_lastmod:
        page.sitemap_lastmod || new Date().toISOString().slice(0, 10),
      sitemap_changefreq: page.sitemap_changefreq || "weekly",
      sitemap_priority: String(page.sitemap_priority ?? "0.8"),
    });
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
            "https://khoslastonekidney.com/assets/images/og-share-preview.png",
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

      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "Save failed.");
        return;
      }

      showToast(
        "success",
        `Saved '${editingPage.slug}' to MySQL (head SEO & schemas updated).`
      );
      setEditingPage(null);
      loadPages();
      loadOverview();
    } finally {
      setSavingPage(false);
    }
  };

  // --- DELETE DIALOG HANDLER ---
  const executeDelete = async () => {
    if (!pendingDelete) return;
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
      const d = await res.json();
      showToast("error", d.error || "Delete failed.");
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

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout/", { method: "POST" });
    router.push("/admin/login/");
    router.refresh();
  };

  const REDIR_LIMIT = 20;
  const pagedRedirects = redirects.slice(redirOffset, redirOffset + REDIR_LIMIT);

  return (
    <div className="adm-layout">
      {/* Mobile Header Bar */}
      <div className="adm-mobile-bar">
        <strong>Khosla Hospital CMS</strong>
        <button
          aria-expanded={mobileMenuOpen}
          className="adm-btn adm-btn-secondary"
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
        >
          {mobileMenuOpen ? "Close Menu" : "Menu"}
        </button>
      </div>

      {/* Sidebar */}
      <aside className={`adm-sidebar${mobileMenuOpen ? " is-open" : ""}`}>
        <div className="adm-brand">
          <p className="adm-brand-title">Khosla Hospital CMS</p>
          <p className="adm-brand-sub">
            Signed in as {username} ({role})
          </p>
        </div>

        <nav aria-label="Admin sections" className="adm-nav">
          <button
            aria-current={section === "overview" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("overview")}
          >
            <span>Overview</span>
          </button>

          <button
            aria-current={section === "blogs" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("blogs")}
          >
            <span>Blogs</span>
            {overview ? <span>{overview.categories.blog || 0}</span> : null}
          </button>

          <button
            aria-current={section === "faqs" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("faqs")}
          >
            <span>Dynamic FAQs</span>
            {overview ? <span>{overview.faqsCount}</span> : null}
          </button>

          <button
            aria-current={section === "pages" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("pages")}
          >
            <span>Pages &amp; Head SEO</span>
            {overview ? <span>{overview.totalPages}</span> : null}
          </button>

          <button
            aria-current={section === "inquiries" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("inquiries")}
          >
            <span>Appointments &amp; Inquiries</span>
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
            <span>Redirects</span>
          </button>

          <button
            aria-current={section === "media" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("media")}
          >
            <span>Media Library</span>
          </button>

          <button
            aria-current={section === "settings" ? "page" : undefined}
            className="adm-nav-btn"
            type="button"
            onClick={() => switchSection("settings")}
          >
            <span>Global SEO Settings</span>
          </button>
        </nav>

        <div className="adm-sidebar-footer">
          <Link
            className="adm-btn adm-btn-secondary"
            href="/"
            rel="noopener noreferrer"
            target="_blank"
          >
            View Live Website ↗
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
              <h1>Dashboard Overview</h1>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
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
                    switchSection("faqs");
                    openNewFaq("index");
                  }}
                >
                  + Add Dynamic FAQ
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
              </div>
            </div>

            {overview ? (
              <>
                <div className="adm-kpi-grid">
                  <div className="adm-kpi-card">
                    <p className="adm-kpi-label">Total Active Pages</p>
                    <p className="adm-kpi-val">{overview.totalPages}</p>
                  </div>
                  <div className="adm-kpi-card">
                    <p className="adm-kpi-label">Blog Articles</p>
                    <p className="adm-kpi-val">{overview.categories.blog || 0}</p>
                  </div>
                  <div className="adm-kpi-card">
                    <p className="adm-kpi-label">Active Dynamic FAQs</p>
                    <p className="adm-kpi-val">{overview.faqsCount}</p>
                  </div>
                  <div className="adm-kpi-card">
                    <p className="adm-kpi-label">New Inquiries</p>
                    <p className="adm-kpi-val">{overview.inquiries.newCount}</p>
                  </div>
                  <div className="adm-kpi-card">
                    <p className="adm-kpi-label">Redirects</p>
                    <p className="adm-kpi-val">{overview.redirectsCount}</p>
                  </div>
                </div>

                <div className="adm-card">
                  <h2>Dynamic Head SEO Health Check</h2>
                  <p style={{ margin: "0 0 12px", color: "#475569", fontSize: "14px" }}>
                    All titles, meta descriptions, canonicals, OG/Twitter tags, and JSON-LD
                    schemas are served dynamically from MySQL inside <code>&lt;head&gt;</code>.
                  </p>
                  <div className="adm-kpi-grid" style={{ marginBottom: 0 }}>
                    <div className="adm-kpi-card">
                      <p className="adm-kpi-label">Missing Title</p>
                      <p className="adm-kpi-val">{overview.seoAudit.missing_title}</p>
                    </div>
                    <div className="adm-kpi-card">
                      <p className="adm-kpi-label">Missing Description</p>
                      <p className="adm-kpi-val">{overview.seoAudit.missing_desc}</p>
                    </div>
                    <div className="adm-kpi-card">
                      <p className="adm-kpi-label">Missing H1</p>
                      <p className="adm-kpi-val">{overview.seoAudit.missing_h1}</p>
                    </div>
                    <div className="adm-kpi-card">
                      <p className="adm-kpi-label">Missing JSON-LD</p>
                      <p className="adm-kpi-val">{overview.seoAudit.missing_schema}</p>
                    </div>
                  </div>
                </div>

                <div className="adm-card">
                  <h2>Recent Patient Inquiries</h2>
                  {overview.recentInquiries.length === 0 ? (
                    <p style={{ color: "#64748b", margin: 0 }}>No inquiries recorded yet.</p>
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
                          {overview.recentInquiries.map((inq) => (
                            <tr key={inq.id}>
                              <th>{inq.inquiry_ref}</th>
                              <td>{inq.name}</td>
                              <td>{inq.phone}</td>
                              <td>{[inq.service, inq.city].filter(Boolean).join(" • ") || "—"}</td>
                              <td>
                                <span className={`adm-status-pill adm-pill-${inq.status}`}>
                                  {inq.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p>Loading dashboard...</p>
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
                        <td>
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
                        <th>
                          <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                            {b.title}
                          </div>
                          <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 400 }}>
                            /{b.slug}/ • {b.word_count} words
                          </div>
                        </th>
                        <td>
                          <div>{b.category_badge}</div>
                          <div style={{ fontSize: "12px", color: "#64748b" }}>{b.author}</div>
                        </td>
                        <td>
                          <div>{b.published_date || "—"}</div>
                          <div style={{ fontSize: "12px", color: "#64748b" }}>
                            {b.reading_time}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="adm-btn adm-btn-secondary"
                              type="button"
                              onClick={() => openEditBlog(b.slug)}
                            >
                              Update Blog
                            </button>
                            <a
                              className="adm-btn adm-btn-secondary"
                              href={`/${b.slug}/`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              View ↗
                            </a>
                            <button
                              className="adm-btn adm-btn-danger"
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
              <div style={{ display: "flex", gap: "10px" }}>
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
              <label htmlFor="blogFeaturedImg">Featured Image URL / Path</label>
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <input
                  className="adm-input"
                  id="blogFeaturedImg"
                  value={editingBlog.featured_image}
                  onChange={(e) =>
                    setEditingBlog({ ...editingBlog, featured_image: e.target.value })
                  }
                />
                <button
                  className="adm-btn adm-btn-secondary"
                  style={{ flexShrink: 0 }}
                  type="button"
                  onClick={() => openMediaPicker("")}
                >
                  Pick Image
                </button>
              </div>
            </div>

            <div className="adm-field">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <label htmlFor="blogArticleHtml">Article Content (HTML) *</label>
                <button
                  className="adm-tool-btn"
                  type="button"
                  onClick={() => setBlogPreviewMode((v) => !v)}
                >
                  {blogPreviewMode ? "Edit HTML" : "Visual Preview"}
                </button>
              </div>

              {!blogPreviewMode ? (
                <>
                  <div className="adm-editor-toolbar">
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() => insertHtmlSnippet("<h2>", "</h2>")}
                    >
                      H2
                    </button>
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() => insertHtmlSnippet("<h3>", "</h3>")}
                    >
                      H3
                    </button>
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() => insertHtmlSnippet("<p>", "</p>")}
                    >
                      Paragraph
                    </button>
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() => insertHtmlSnippet("<strong>", "</strong>")}
                    >
                      Bold
                    </button>
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() =>
                        insertHtmlSnippet("<ul>\n  <li>", "</li>\n</ul>")
                      }
                    >
                      Bullet List
                    </button>
                    <button
                      className="adm-tool-btn"
                      type="button"
                      onClick={() =>
                        insertHtmlSnippet('<a href="/book-appointment/">', "</a>")
                      }
                    >
                      Link
                    </button>
                  </div>
                  <textarea
                    ref={blogTextareaRef}
                    className="adm-textarea"
                    id="blogArticleHtml"
                    style={{
                      minHeight: "320px",
                      borderRadius: "0 0 8px 8px",
                    }}
                    value={editingBlog.article_html}
                    onChange={(e) =>
                      setEditingBlog({
                        ...editingBlog,
                        article_html: e.target.value,
                      })
                    }
                  />
                </>
              ) : (
                <div
                  style={{
                    border: "1px solid #cbd5e1",
                    borderRadius: "8px",
                    padding: "20px",
                    minHeight: "320px",
                    background: "#ffffff",
                    lineHeight: 1.7,
                  }}
                  dangerouslySetInnerHTML={{ __html: editingBlog.article_html }}
                />
              )}
            </div>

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
                <label htmlFor="blogSeoTitle">SEO Title (&lt;head&gt;)</label>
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
              <label htmlFor="blogSeoDesc">SEO Meta Description (&lt;head&gt;)</label>
              <textarea
                className="adm-textarea"
                id="blogSeoDesc"
                style={{ minHeight: "76px", fontFamily: "inherit" }}
                value={editingBlog.seo_description}
                onChange={(e) =>
                  setEditingBlog({ ...editingBlog, seo_description: e.target.value })
                }
              />
            </div>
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
                  style={{ maxWidth: "280px" }}
                  value={faqSlugFilter}
                  onChange={(e) => {
                    setFaqOffset(0);
                    setFaqSlugFilter(e.target.value);
                  }}
                >
                  <option value="all">All Pages</option>
                  <option value="global">Global (All Pages)</option>
                  <option value="index">Homepage (/)</option>
                  <option value="rirs">RIRS (/rirs/)</option>
                  <option value="pcnl">PCNL (/pcnl/)</option>
                  <option value="gallbladder-stone-treatment">
                    Gallbladder Stone Treatment
                  </option>
                  <option value="urologist-in-srinagar">Urologist in Srinagar</option>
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
                        <th>
                          {f.page_slug === "index"
                            ? "/"
                            : f.page_slug === "global"
                            ? "global"
                            : `/${f.page_slug}/`}
                        </th>
                        <td>{f.sort_order}</td>
                        <td>
                          <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                            {f.question}
                          </div>
                          <div style={{ fontSize: "12.5px", color: "#475569" }}>
                            {f.answer.slice(0, 160)}
                            {f.answer.length > 160 ? "..." : ""}
                          </div>
                        </td>
                        <td>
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
                        <td>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="adm-btn adm-btn-secondary"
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
                              className="adm-btn adm-btn-danger"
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
                        <th>
                          <div style={{ fontWeight: 700 }}>
                            {p.slug === "index" ? "/" : `/${p.slug}/`}
                          </div>
                        </th>
                        <td>{p.category}</td>
                        <td>
                          <div style={{ fontWeight: 600, marginBottom: "4px" }}>
                            {p.seo_title || "(no title)"}
                          </div>
                          <div style={{ color: "#64748b", fontSize: "12.5px" }}>
                            {(p.seo_description || "").slice(0, 130)}
                            {(p.seo_description || "").length > 130 ? "..." : ""}
                          </div>
                        </td>
                        <td>{p.schema_count} JSON-LD</td>
                        <td>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <button
                              className="adm-btn adm-btn-secondary"
                              type="button"
                              onClick={() => openEditPage(p.slug)}
                            >
                              Edit SEO &amp; Content
                            </button>
                            <a
                              className="adm-btn adm-btn-secondary"
                              href={p.slug === "index" ? "/" : `/${p.slug}/`}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              View ↗
                            </a>
                            {p.slug !== "index" && p.slug !== "blog" ? (
                              <button
                                className="adm-btn adm-btn-danger"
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
              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  className="adm-btn adm-btn-secondary"
                  type="button"
                  onClick={() => {
                    const targetSlug = editingPage.slug;
                    switchSection("faqs");
                    setFaqSlugFilter(targetSlug);
                    openNewFaq(targetSlug);
                  }}
                >
                  Manage Page FAQs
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
                  <code>&lt;body&gt;</code>.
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
                    Custom &lt;head&gt; Script Content (JS only, optional)
                  </label>
                  <textarea
                    className="adm-textarea"
                    id="edHeadScripts"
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
                          <th>{inq.inquiry_ref}</th>
                          <td>
                            <div style={{ fontWeight: 700 }}>{inq.name}</div>
                            <div>{inq.phone}</div>
                            {inq.email ? (
                              <div style={{ fontSize: "12px", color: "#64748b" }}>
                                {inq.email}
                              </div>
                            ) : null}
                          </td>
                          <td>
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
                          <td>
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
                          <td>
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
                          <td>
                            <button
                              className="adm-btn adm-btn-danger"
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
                        <th>{r.source_path}</th>
                        <td>{r.destination_path}</td>
                        <td>{r.permanent ? "301/308 Permanent" : "302 Temporary"}</td>
                        <td>
                          <button
                            className="adm-btn adm-btn-danger"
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
                limit={REDIR_LIMIT}
                offset={redirOffset}
                total={redirects.length}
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
                  style={{ maxWidth: "360px" }}
                  type="search"
                  value={mediaQuery}
                  onChange={(e) => {
                    setMediaOffset(0);
                    setMediaQuery(e.target.value);
                  }}
                />
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                  gap: "14px",
                }}
              >
                {mediaFiles.map((f) => (
                  <div
                    key={f.path}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      padding: "10px",
                      background: "#ffffff",
                    }}
                  >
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
                        marginBottom: "6px",
                      }}
                    >
                      {f.path}
                    </div>
                    <button
                      className="adm-btn adm-btn-secondary"
                      style={{ width: "100%", minHeight: "34px", fontSize: "12px" }}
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
              <h1>Global Site &amp; Head SEO Settings</h1>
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
              {Object.entries(settings).map(([key, val]) => (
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
          </>
        )}
      </main>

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
            Select Featured Image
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
            onChange={(e) => openMediaPicker(e.target.value)}
          />
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
            gap: "10px",
            maxHeight: "55vh",
            overflowY: "auto",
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
                if (editingBlog) {
                  setEditingBlog({ ...editingBlog, featured_image: img.path });
                }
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
      </dialog>
    </div>
  );
}
