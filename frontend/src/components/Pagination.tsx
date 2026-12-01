import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

/** Page numbers to show: always first/last, the current page ±1, and ellipses for gaps. */
function pageList(page: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i)
  const keep = new Set([0, count - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < count))
  const out: (number | 'gap')[] = []
  ;[...keep].sort((a, b) => a - b).forEach((p, i, arr) => {
    if (i > 0 && p - arr[i - 1] > 1) out.push('gap')
    out.push(p)
  })
  return out
}

/**
 * Table footer: summary on the left, optional rows-per-page, then numbered pages.
 * Pages are zero-based (matching the API).
 */
export function Pagination({ summary, page, pageCount, onPage, pageSize, pageSizes, onPageSize, disabled }: {
  summary: ReactNode
  page: number
  pageCount: number
  onPage: (page: number) => void
  pageSize?: number
  pageSizes?: number[]
  onPageSize?: (size: number) => void
  disabled?: boolean
}) {
  return (
    <nav className="pagination table-footer" aria-label="Pagination">
      <span className="table-footer-summary num">{summary}</span>
      <div className="table-footer-controls">
        {pageSize !== undefined && pageSizes && onPageSize && (
          <label className="rows-per-page">
            <span>Rows per page</span>
            <select className="select" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} disabled={disabled}>
              {pageSizes.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        )}
        {pageCount > 1 && (
          <div className="pages">
            <button className="btn btn-sm page-step" disabled={disabled || page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">
              <ChevronLeft size={14} /> <span className="page-step-label">Previous</span>
            </button>
            {pageList(page, pageCount).map((p, i) => p === 'gap'
              ? <span key={`gap-${i}`} className="page-gap" aria-hidden>…</span>
              : (
                <button key={p} className={`btn btn-sm page-num${p === page ? ' on' : ''}`} disabled={disabled}
                  aria-current={p === page ? 'page' : undefined} aria-label={`Page ${p + 1}`} onClick={() => onPage(p)}>
                  {p + 1}
                </button>
              ))}
            <button className="btn btn-sm page-step" disabled={disabled || page + 1 >= pageCount} onClick={() => onPage(page + 1)} aria-label="Next page">
              <span className="page-step-label">Next</span> <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </nav>
  )
}
