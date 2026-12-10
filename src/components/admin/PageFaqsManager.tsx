"use client";

import { useCallback, useEffect, useState } from "react";

interface PageFaqRow {
  id: number;
  page_slug: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: number;
}

interface PageFaqsManagerProps {
  pageSlug: string;
  onToast: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

export function PageFaqsManager({
  pageSlug,
  onToast,
  onChanged,
}: PageFaqsManagerProps) {
  const [faqs, setFaqs] = useState<PageFaqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [editing, setEditing] = useState<{
    id?: number;
    question: string;
    answer: string;
    sort_order: number;
    is_active: boolean;
  } | null>(null);

  const loadPageFaqs = useCallback(async () => {
    if (!pageSlug) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page_slug: pageSlug,
        limit: "100",
        offset: "0",
      });
      const res = await fetch(`/api/admin/faqs/?${qs.toString()}`);
      if (res.ok) {
        const data = (await res.json()) as { faqs?: PageFaqRow[] };
        setFaqs(data.faqs || []);
      }
    } catch {
      onToast("error", "Failed to load FAQs for this page.");
    } finally {
      setLoading(false);
    }
  }, [pageSlug, onToast]);

  useEffect(() => {
    setEditing(null);
    setConfirmDeleteId(null);
    loadPageFaqs();
  }, [loadPageFaqs]);

  const openNew = () => {
    const maxOrder = faqs.reduce(
      (max, item) => Math.max(max, Number(item.sort_order || 0)),
      0
    );
    setEditing({
      question: "",
      answer: "",
      sort_order: maxOrder + 1,
      is_active: true,
    });
  };

  const handleSave = async () => {
    if (!editing) return;
    if (!editing.question.trim() || !editing.answer.trim()) {
      onToast("error", "Both FAQ question and answer are required.");
      return;
    }

    setSaving(true);
    try {
      const res = editing.id
        ? await fetch(`/api/admin/faqs/${editing.id}/`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              page_slug: pageSlug,
              question: editing.question,
              answer: editing.answer,
              sort_order: editing.sort_order,
              is_active: editing.is_active,
            }),
          })
        : await fetch("/api/admin/faqs/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              page_slug: pageSlug,
              question: editing.question,
              answer: editing.answer,
              sort_order: editing.sort_order,
              is_active: editing.is_active,
            }),
          });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onToast("error", data.error || "Failed to save FAQ.");
        return;
      }

      onToast(
        "success",
        `FAQ saved for '${pageSlug === "index" ? "/" : `/${pageSlug}/`}' (FAQPage JSON-LD synced).`
      );
      setEditing(null);
      await loadPageFaqs();
      onChanged?.();
    } catch {
      onToast("error", "Network error while saving FAQ.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (faq: PageFaqRow) => {
    try {
      const res = await fetch(`/api/admin/faqs/${faq.id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: faq.is_active ? 0 : 1 }),
      });
      if (res.ok) {
        onToast("success", `FAQ ${faq.is_active ? "hidden" : "activated"}.`);
        await loadPageFaqs();
        onChanged?.();
      } else {
        onToast("error", "Failed to update FAQ status.");
      }
    } catch {
      onToast("error", "Network error while updating FAQ.");
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await fetch(`/api/admin/faqs/${id}/`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDeleteId(null);
        onToast("success", "FAQ deleted.");
        await loadPageFaqs();
        onChanged?.();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onToast("error", data.error || "Failed to delete FAQ.");
      }
    } catch {
      onToast("error", "Network error while deleting FAQ.");
    }
  };

  const pagePathLabel = pageSlug === "index" ? "/" : `/${pageSlug}/`;

  return (
    <div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "12px",
          marginBottom: "14px",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>
            FAQs for <code>{pagePathLabel}</code> ({faqs.length})
          </h3>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#475569" }}>
            Manage the FAQ section for this specific page. Active FAQs render on{" "}
            <code>{pagePathLabel}</code> and automatically sync into{" "}
            <code>FAQPage</code> JSON-LD in <code>&lt;head&gt;</code>.
          </p>
        </div>
        <button
          className="adm-btn adm-btn-primary adm-btn-sm"
          type="button"
          onClick={openNew}
        >
          + Add FAQ to {pagePathLabel}
        </button>
      </div>

      {editing ? (
        <div
          style={{
            border: "1px solid #99f6e4",
            background: "#f0fdfa",
            borderRadius: "12px",
            padding: "16px",
            marginBottom: "16px",
          }}
        >
          <h4 style={{ margin: "0 0 12px", fontSize: "15px" }}>
            {editing.id ? "Edit Page FAQ" : `Add New FAQ for ${pagePathLabel}`}
          </h4>

          <div className="adm-grid-2">
            <div className="adm-field">
              <label htmlFor={`pfaq-q-${pageSlug}`}>Question *</label>
              <input
                className="adm-input"
                id={`pfaq-q-${pageSlug}`}
                placeholder="e.g. How long does recovery take?"
                value={editing.question}
                onChange={(e) =>
                  setEditing({ ...editing, question: e.target.value })
                }
              />
            </div>

            <div className="adm-field">
              <label htmlFor={`pfaq-order-${pageSlug}`}>Sort Order</label>
              <input
                className="adm-input"
                id={`pfaq-order-${pageSlug}`}
                type="number"
                value={editing.sort_order}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    sort_order: Number(e.target.value || 0),
                  })
                }
              />
            </div>
          </div>

          <div className="adm-field">
            <label htmlFor={`pfaq-a-${pageSlug}`}>Answer *</label>
            <textarea
              className="adm-textarea"
              id={`pfaq-a-${pageSlug}`}
              placeholder="Write a clear clinical answer..."
              style={{ minHeight: "96px", fontFamily: "inherit" }}
              value={editing.answer}
              onChange={(e) =>
                setEditing({ ...editing, answer: e.target.value })
              }
            />
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "14px",
            }}
          >
            <input
              checked={editing.is_active}
              id={`pfaq-active-${pageSlug}`}
              type="checkbox"
              onChange={(e) =>
                setEditing({ ...editing, is_active: e.target.checked })
              }
            />
            <label
              htmlFor={`pfaq-active-${pageSlug}`}
              style={{ fontSize: "13.5px", fontWeight: 600 }}
            >
              Active (visible on page &amp; included in FAQPage schema)
            </label>
          </div>

          <div className="adm-row-actions">
            <button
              className="adm-btn adm-btn-primary adm-btn-sm"
              disabled={saving}
              type="button"
              onClick={handleSave}
            >
              {saving ? "Saving..." : "Save FAQ"}
            </button>
            <button
              className="adm-btn adm-btn-secondary adm-btn-sm"
              type="button"
              onClick={() => setEditing(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <p style={{ color: "#64748b", margin: "8px 0" }}>
          Loading FAQs for {pagePathLabel}...
        </p>
      ) : faqs.length === 0 ? (
        <div
          style={{
            border: "1px dashed var(--adm-border-strong)",
            borderRadius: "10px",
            padding: "18px",
            color: "#64748b",
            fontSize: "13.5px",
            background: "var(--adm-surface-subtle)",
          }}
        >
          No page-specific FAQs added yet for <code>{pagePathLabel}</code>. Click{" "}
          <strong>+ Add FAQ to {pagePathLabel}</strong> above to add one.
        </div>
      ) : (
        <div
          aria-label={`FAQs for ${pagePathLabel}`}
          className="adm-table-wrapper"
          role="region"
          tabIndex={0}
        >
          <table className="adm-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Question &amp; Answer</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {faqs.map((faq) => (
                <tr key={faq.id}>
                  <th data-label="Order">{faq.sort_order}</th>
                  <td data-label="Question & Answer">
                    <div style={{ fontWeight: 700, marginBottom: "4px" }}>
                      {faq.question}
                    </div>
                    <div style={{ fontSize: "12.5px", color: "#475569" }}>
                      {faq.answer}
                    </div>
                  </td>
                  <td data-label="Status">
                    <button
                      className={`adm-status-pill ${
                        faq.is_active ? "adm-pill-scheduled" : "adm-pill-closed"
                      }`}
                      style={{ border: 0, cursor: "pointer" }}
                      type="button"
                      onClick={() => toggleActive(faq)}
                    >
                      {faq.is_active ? "Active" : "Hidden"}
                    </button>
                  </td>
                  <td data-label="Actions">
                    <div className="adm-row-actions">
                      <button
                        className="adm-btn adm-btn-secondary adm-btn-sm"
                        type="button"
                        onClick={() =>
                          setEditing({
                            id: faq.id,
                            question: faq.question,
                            answer: faq.answer,
                            sort_order: faq.sort_order,
                            is_active: Boolean(faq.is_active),
                          })
                        }
                      >
                        Edit
                      </button>
                      {confirmDeleteId === faq.id ? (
                        <>
                          <button
                            className="adm-btn adm-btn-danger adm-btn-sm"
                            type="button"
                            onClick={() => handleDelete(faq.id)}
                          >
                            Confirm
                          </button>
                          <button
                            className="adm-btn adm-btn-secondary adm-btn-sm"
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          className="adm-btn adm-btn-danger adm-btn-sm"
                          type="button"
                          onClick={() => setConfirmDeleteId(faq.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
