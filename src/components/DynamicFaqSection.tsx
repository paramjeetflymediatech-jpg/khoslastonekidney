"use client";

import { useState } from "react";
import type { FaqItem } from "@/types/site";

export function DynamicFaqSection({ faqs }: { faqs: FaqItem[] }) {
  const [openId, setOpenId] = useState<number | null>(faqs[0]?.id ?? null);

  if (!faqs || faqs.length === 0) return null;

  return (
    <section
      aria-labelledby="dynamic-faq-heading"
      style={{
        background: "#f8fafc",
        padding: "56px 0",
        borderTop: "1px solid #e2e8f0",
      }}
    >
      <div className="container" style={{ maxWidth: "1080px", margin: "0 auto", padding: "0 20px" }}>
        <div style={{ textAlign: "center", marginBottom: "32px" }}>
          <span
            style={{
              display: "inline-block",
              padding: "4px 12px",
              borderRadius: "999px",
              background: "rgba(15, 118, 110, 0.1)",
              color: "#0f766e",
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: "8px",
            }}
          >
            Patient Questions
          </span>
          <h2
            id="dynamic-faq-heading"
            style={{
              fontFamily: "var(--font-lora), Georgia, serif",
              fontSize: "30px",
              color: "#0f172a",
              margin: 0,
            }}
          >
            Frequently Asked Questions
          </h2>
        </div>

        <div style={{ display: "grid", gap: "14px" }}>
          {faqs.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div
                key={faq.id}
                style={{
                  background: "#ffffff",
                  border: `1px solid ${isOpen ? "#0d9488" : "#e2e8f0"}`,
                  borderRadius: "12px",
                  overflow: "hidden",
                }}
              >
                <button
                  aria-expanded={isOpen}
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "16px",
                    padding: "18px 20px",
                    border: 0,
                    background: "transparent",
                    textAlign: "left",
                    fontSize: "16px",
                    fontWeight: 600,
                    color: "#0f172a",
                    cursor: "pointer",
                  }}
                  type="button"
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                >
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    style={{
                      fontSize: "20px",
                      fontWeight: 700,
                      color: "#0f766e",
                      flexShrink: 0,
                    }}
                  >
                    {isOpen ? "−" : "+"}
                  </span>
                </button>
                {isOpen ? (
                  <div
                    style={{
                      padding: "0 20px 18px",
                      color: "#475569",
                      lineHeight: 1.65,
                      fontSize: "15px",
                    }}
                  >
                    {faq.answer}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
