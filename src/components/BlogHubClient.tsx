"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BLOG_PAGE_SIZE } from "@/lib/blog-constants";
import type { BlogSummaryItem } from "@/types/site";

function pageHref(pageNum: number): string {
  return pageNum <= 1 ? "/blog/" : `/blog/page/${pageNum}/`;
}

export function BlogHubClient({
  blogs,
  initialPage = 1,
}: {
  blogs: BlogSummaryItem[];
  initialPage?: number;
}) {
  const safeInit = Number.isFinite(initialPage) && initialPage >= 1 ? initialPage : 1;
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(safeInit);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return blogs;
    return blogs.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q) ||
        (b.category_badge || "").toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q)
    );
  }, [blogs, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / BLOG_PAGE_SIZE));
  const activePage = query.trim() ? page : safeInit;
  const safePage = Math.min(Math.max(1, activePage), totalPages);
  const sliceStart = (safePage - 1) * BLOG_PAGE_SIZE;
  const pageItems = filtered.slice(sliceStart, sliceStart + BLOG_PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const nums: Array<number | "ellipsis"> = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 2) {
        nums.push(i);
      } else if (nums[nums.length - 1] !== "ellipsis") {
        nums.push("ellipsis");
      }
    }
    return nums;
  }, [totalPages, safePage]);

  return (
    <>
      <div className="blog-search-toolbar">
        <search className="blog-search-box">
          <label className="sr-only" htmlFor="blogSearchInput">
            Search clinical articles
          </label>
          <input
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            className="blog-search-input"
            enterKeyHint="search"
            id="blogSearchInput"
            name="q"
            placeholder="Search urology, kidney stone, prostate & gallbladder articles..."
            spellCheck={false}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
          {query ? (
            <button
              aria-label="Clear search"
              className="blog-search-clear"
              type="button"
              onClick={() => {
                setQuery("");
                setPage(1);
              }}
            >
              Clear
            </button>
          ) : null}
        </search>
        <p aria-live="polite" className="blog-search-count">
          Showing {filtered.length === 0 ? 0 : sliceStart + 1}–
          {Math.min(sliceStart + pageItems.length, filtered.length)} of{" "}
          {filtered.length} articles
        </p>
      </div>

      <main className="blog-hub-container" id="mainContent">
        <div className="blog-hub-wrap">
          {pageItems.length === 0 ? (
            <div
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "14px",
                padding: "40px 24px",
                textAlign: "center",
              }}
            >
              <p style={{ margin: 0, color: "#475569", fontSize: "16px" }}>
                No articles matched &ldquo;{query}&rdquo;.
              </p>
            </div>
          ) : (
            <div className="blog-posts-grid">
              {pageItems.map((post) => {
                const href = `/${post.slug}/`;
                const imgSrc =
                  post.featured_image_local ||
                  "/assets/images/og-share-preview.webp";
                return (
                  <article className="blog-card" key={post.slug}>
                    <div className="blog-card-thumb">
                      <Link aria-label={post.title} href={href}>
                        <img
                          alt={post.title}
                          className="blog-card-img"
                          loading="lazy"
                          src={imgSrc}
                        />
                      </Link>
                    </div>
                    <div className="blog-card-body">
                      <div>
                        <span className="blog-card-cat">
                          {post.category_badge || "Urology Care"}
                        </span>
                        <h2 className="blog-card-title">
                          <Link href={href}>{post.title}</Link>
                        </h2>
                        {post.description ? (
                          <p className="blog-card-desc">
                            {post.description.slice(0, 140)}
                            {post.description.length > 140 ? "..." : ""}
                          </p>
                        ) : null}
                      </div>
                      <div className="blog-card-footer">
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "12px",
                          }}
                        >
                          {post.published_date ? (
                            <span>
                              <i
                                aria-hidden="true"
                                className="fa-regular fa-calendar"
                              />{" "}
                              {post.published_date}
                            </span>
                          ) : null}
                          {post.reading_time ? (
                            <span>{post.reading_time}</span>
                          ) : null}
                        </div>
                        <Link className="blog-card-readmore" href={href}>
                          Read Full Guide →
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {totalPages > 1 ? (
            <nav
              aria-label="Blog pagination"
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                marginTop: "44px",
              }}
            >
              {query.trim() ? (
                <>
                  <button
                    className="blog-search-clear"
                    disabled={safePage <= 1}
                    type="button"
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                      window.scrollTo({ top: 240, behavior: "smooth" });
                    }}
                  >
                    ← Prev
                  </button>

                  {pageNumbers.map((num, idx) =>
                    num === "ellipsis" ? (
                      <span
                        key={`el-${idx}`}
                        style={{ padding: "0 6px", color: "#64748b" }}
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={num}
                        aria-current={num === safePage ? "page" : undefined}
                        className="blog-search-clear"
                        style={
                          num === safePage
                            ? {
                                background: "#0f766e",
                                color: "#ffffff",
                                borderColor: "#0f766e",
                              }
                            : undefined
                        }
                        type="button"
                        onClick={() => {
                          setPage(num);
                          window.scrollTo({ top: 240, behavior: "smooth" });
                        }}
                      >
                        {num}
                      </button>
                    )
                  )}

                  <button
                    className="blog-search-clear"
                    disabled={safePage >= totalPages}
                    type="button"
                    onClick={() => {
                      setPage((p) => Math.min(totalPages, p + 1));
                      window.scrollTo({ top: 240, behavior: "smooth" });
                    }}
                  >
                    Next →
                  </button>
                </>
              ) : (
                <>
                  {safePage > 1 ? (
                    <Link className="blog-search-clear" href={pageHref(safePage - 1)}>
                      ← Prev
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className="blog-search-clear"
                      style={{ opacity: 0.45, pointerEvents: "none" }}
                    >
                      ← Prev
                    </span>
                  )}

                  {pageNumbers.map((num, idx) =>
                    num === "ellipsis" ? (
                      <span
                        key={`el-${idx}`}
                        style={{ padding: "0 6px", color: "#64748b" }}
                      >
                        …
                      </span>
                    ) : (
                      <Link
                        key={num}
                        aria-current={num === safePage ? "page" : undefined}
                        className="blog-search-clear"
                        href={pageHref(num)}
                        style={
                          num === safePage
                            ? {
                                background: "#0f766e",
                                color: "#ffffff",
                                borderColor: "#0f766e",
                                textDecoration: "none",
                              }
                            : { textDecoration: "none" }
                        }
                      >
                        {num}
                      </Link>
                    )
                  )}

                  {safePage < totalPages ? (
                    <Link className="blog-search-clear" href={pageHref(safePage + 1)}>
                      Next →
                    </Link>
                  ) : (
                    <span
                      aria-disabled="true"
                      className="blog-search-clear"
                      style={{ opacity: 0.45, pointerEvents: "none" }}
                    >
                      Next →
                    </span>
                  )}
                </>
              )}
            </nav>
          ) : null}
        </div>
      </main>
    </>
  );
}
