"use client";

interface PaginationBarProps {
  total: number;
  limit: number;
  offset: number;
  onPageChange: (newOffset: number) => void;
  onLimitChange?: (newLimit: number) => void;
  itemLabel?: string;
}

export function PaginationBar({
  total,
  limit,
  offset,
  onPageChange,
  onLimitChange,
  itemLabel = "items",
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.min(totalPages, Math.floor(offset / limit) + 1);
  const start = total === 0 ? 0 : offset + 1;
  const end = Math.min(offset + limit, total);

  const pageNumbers: Array<number | "ellipsis"> = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || Math.abs(i - currentPage) <= 2) {
      pageNumbers.push(i);
    } else if (pageNumbers[pageNumbers.length - 1] !== "ellipsis") {
      pageNumbers.push("ellipsis");
    }
  }

  return (
    <div className="adm-pagination">
      <div className="adm-pagination-info">
        <span>
          Showing <strong>{start}</strong>–<strong>{end}</strong> of{" "}
          <strong>{total}</strong> {itemLabel} (Page {currentPage} of {totalPages})
        </span>
        {onLimitChange ? (
          <select
            aria-label={`Rows per page for ${itemLabel}`}
            className="adm-select"
            style={{ width: "auto", padding: "5px 10px", fontSize: "13px" }}
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
          >
            <option value={5}>5 / page</option>
            <option value={10}>10 / page</option>
            <option value={15}>15 / page</option>
            <option value={20}>20 / page</option>
            <option value={40}>40 / page</option>
            <option value={60}>60 / page</option>
            <option value={100}>100 / page</option>
          </select>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <nav aria-label={`${itemLabel} pagination`} className="adm-pagination-controls">
          <button
            className="adm-page-btn"
            disabled={currentPage <= 1}
            type="button"
            onClick={() => onPageChange(0)}
          >
            «
          </button>
          <button
            className="adm-page-btn"
            disabled={currentPage <= 1}
            type="button"
            onClick={() => onPageChange(Math.max(0, (currentPage - 2) * limit))}
          >
            Prev
          </button>

          {pageNumbers.map((num, idx) =>
            num === "ellipsis" ? (
              <span key={`el-${idx}`} style={{ padding: "0 4px", color: "#64748b" }}>
                …
              </span>
            ) : (
              <button
                key={num}
                aria-current={num === currentPage ? "page" : undefined}
                className={`adm-page-btn${num === currentPage ? " is-active" : ""}`}
                data-far={
                  num !== 1 &&
                  num !== totalPages &&
                  Math.abs(num - currentPage) > 1
                    ? "true"
                    : undefined
                }
                type="button"
                onClick={() => onPageChange((num - 1) * limit)}
              >
                {num}
              </button>
            )
          )}

          <button
            className="adm-page-btn"
            disabled={currentPage >= totalPages}
            type="button"
            onClick={() => onPageChange(currentPage * limit)}
          >
            Next
          </button>
          <button
            className="adm-page-btn"
            disabled={currentPage >= totalPages}
            type="button"
            onClick={() => onPageChange((totalPages - 1) * limit)}
          >
            »
          </button>
        </nav>
      ) : null}
    </div>
  );
}
