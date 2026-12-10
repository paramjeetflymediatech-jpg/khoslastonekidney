"use client";

import { useEffect, useState } from "react";

interface BlogSearchEnhancerProps {
  totalCount: number;
}

export function BlogSearchEnhancer({ totalCount }: BlogSearchEnhancerProps) {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(totalCount);

  useEffect(() => {
    const q = query.trim().toLowerCase();
    const cards = Array.from(document.querySelectorAll<HTMLElement>(".blog-posts-grid .blog-card"));
    if (cards.length === 0) return;

    let count = 0;
    cards.forEach((card) => {
      const text = (card.textContent || "").toLowerCase();
      const matches = !q || text.includes(q);
      card.style.display = matches ? "" : "none";
      if (matches) count++;
    });
    setVisibleCount(count);
  }, [query]);

  return (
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
          placeholder="Search 240+ urology, kidney stone, prostate & gallbladder articles..."
          spellCheck={false}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query ? (
          <button
            aria-label="Clear search"
            className="blog-search-clear"
            type="button"
            onClick={() => setQuery("")}
          >
            Clear
          </button>
        ) : null}
      </search>
      <p aria-live="polite" className="blog-search-count">
        Showing {visibleCount} of {totalCount} articles
      </p>
    </div>
  );
}
