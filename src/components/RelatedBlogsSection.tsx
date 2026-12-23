import Link from "next/link";
import type { BlogSummaryItem } from "@/types/site";

export function RelatedBlogsSection({ blogs }: { blogs: BlogSummaryItem[] }) {
  if (!blogs || blogs.length === 0) return null;

  return (
    <section
      aria-labelledby="related-articles-heading"
      style={{
        background: "#ffffff",
        borderTop: "1px solid #e2e8f0",
        padding: "48px 0 56px",
      }}
    >
      <div
        className="container"
        style={{ maxWidth: "1200px", margin: "0 auto", padding: "0 20px" }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            marginBottom: "24px",
          }}
        >
          <h2
            id="related-articles-heading"
            style={{
              fontFamily: "var(--font-lora), Georgia, serif",
              fontSize: "26px",
              color: "#0a2540",
              margin: 0,
            }}
          >
            Related Clinical Guides
          </h2>
          <Link
            href="/blog/"
            style={{
              color: "#0f766e",
              fontWeight: 700,
              fontSize: "14.5px",
              textDecoration: "none",
            }}
          >
            Browse All Articles →
          </Link>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
            gap: "18px",
          }}
        >
          {blogs.map((post) => (
            <article
              key={post.slug}
              style={{
                border: "1px solid #e2e8f0",
                borderRadius: "12px",
                overflow: "hidden",
                background: "#f8fafc",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <Link
                aria-label={post.title}
                href={`/${post.slug}/`}
                style={{ display: "block", background: "#e2e8f0" }}
              >
                <img
                  alt={post.title}
                  loading="lazy"
                  src={
                    post.featured_image_local ||
                    "/assets/images/og-share-preview.webp"
                  }
                  style={{
                    width: "100%",
                    height: "156px",
                    objectFit: "cover",
                    display: "block",
                  }}
                />
              </Link>
              <div
                style={{
                  padding: "14px 16px 16px",
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  justifyContent: "space-between",
                  gap: "10px",
                }}
              >
                <div>
                  <span
                    style={{
                      display: "inline-block",
                      fontSize: "11px",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      color: "#0f766e",
                      marginBottom: "6px",
                    }}
                  >
                    {post.category_badge || "Urology Care"}
                  </span>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: "15.5px",
                      lineHeight: 1.4,
                      fontWeight: 700,
                    }}
                  >
                    <Link
                      href={`/${post.slug}/`}
                      style={{ color: "#0f172a", textDecoration: "none" }}
                    >
                      {post.title}
                    </Link>
                  </h3>
                </div>
                <Link
                  href={`/${post.slug}/`}
                  style={{
                    color: "#0f766e",
                    fontSize: "13px",
                    fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  Read Guide →
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
