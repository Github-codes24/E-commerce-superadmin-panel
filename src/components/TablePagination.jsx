import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 20, 30, 40, 50]

/**
 * Builds a compact page-number sequence with ellipsis ('...') for skipped ranges,
 * matching the Vendor Management table pagination style.
 */
const getVisiblePageNumbers = (activePage, totalPages) => {
  const safeTotal = Math.max(1, Number(totalPages) || 1)
  const safeCurrent = Math.min(Math.max(1, Number(activePage) || 1), safeTotal)

  if (safeTotal <= 4) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1)
  }

  const pages = new Set([1, safeTotal, safeCurrent])
  if (safeCurrent > 1) pages.add(safeCurrent - 1)
  if (safeCurrent < safeTotal) pages.add(safeCurrent + 1)

  const sorted = Array.from(pages).sort((a, b) => a - b)
  const result = []
  sorted.forEach((page, index) => {
    if (index > 0) {
      const prev = sorted[index - 1]
      const gap = page - prev
      if (gap === 2) result.push(prev + 1)
      else if (gap > 2) result.push('...')
    }
    result.push(page)
  })
  return result
}

/**
 * Shared table footer pagination matching Vendor Management:
 * entry range summary, rows-per-page selector, Previous/Next buttons,
 * and compact page numbers with '...' and ending page.
 */
function TablePagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  itemsPerPage = 10,
  onPageChange,
  onItemsPerPageChange,
  loading = false,
  itemLabel = 'Entries',
  extraText = '',
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  style,
  compact = false,
  arrowsOnly = false,
}) {
  const safeTotalItems = Math.max(0, Number(totalItems) || 0)
  const safeLimit = Math.max(1, Number(itemsPerPage) || 10)
  const safeTotalPages = Math.max(1, Number(totalPages) || Math.ceil(safeTotalItems / safeLimit) || 1)
  const safeCurrentPage = Math.min(Math.max(1, Number(currentPage) || 1), safeTotalPages)
  const startIndex = (safeCurrentPage - 1) * safeLimit
  const endEntry = Math.min(startIndex + safeLimit, safeTotalItems)

  const visiblePages = getVisiblePageNumbers(safeCurrentPage, safeTotalPages)
  const isPrevDisabled = safeCurrentPage <= 1 || loading
  const isNextDisabled = safeCurrentPage >= safeTotalPages || loading

  const navBtnStyle = (disabled) => ({
    width: arrowsOnly ? (compact ? '28px' : undefined) : 'auto',
    padding: arrowsOnly ? 0 : (compact ? '0 8px' : '0 10px'),
    fontSize: compact ? '11px' : undefined,
    height: compact ? '28px' : undefined,
    opacity: disabled ? 0.5 : 1,
    cursor: disabled ? 'not-allowed' : 'pointer',
  })

  const pageBtnStyle = compact
    ? { width: '28px', height: '28px', fontSize: '11px' }
    : undefined

  return (
    <div className="offers-table-footer" style={style}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div className="footer-entries-text" style={compact ? { fontSize: '11px' } : undefined}>
          Showing {safeTotalItems === 0 ? 0 : startIndex + 1} to {endEntry} of {safeTotalItems} {itemLabel}
          {extraText ? ` • ${extraText}` : ''}
        </div>
        {onItemsPerPageChange && (
          <select
            className="status-select"
            aria-label="Rows per page"
            value={safeLimit}
            onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
            disabled={loading}
            style={{
              width: '78px',
              minWidth: '78px',
              ...(compact ? { padding: '4px 10px', fontSize: '11px', height: '28px' } : {}),
            }}
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="offers-pagination">
        <button
          type="button"
          className="pag-btn"
          onClick={() => !isPrevDisabled && onPageChange(safeCurrentPage - 1)}
          disabled={isPrevDisabled}
          style={navBtnStyle(isPrevDisabled)}
          aria-label="Previous page"
          title="Previous page"
        >
          {arrowsOnly ? <ChevronLeft size={compact ? 14 : 16} /> : 'Previous'}
        </button>

        {!arrowsOnly && visiblePages.map((pageNum, index) =>
          pageNum === '...' ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden="true"
              style={{ padding: '0 4px', color: '#64748b', fontWeight: 600, fontSize: compact ? '11px' : '13px' }}
            >
              ...
            </span>
          ) : (
            <button
              type="button"
              key={pageNum}
              className={`pag-btn ${safeCurrentPage === pageNum ? 'active' : ''}`}
              onClick={() => onPageChange(pageNum)}
              disabled={loading}
              style={pageBtnStyle}
            >
              {pageNum}
            </button>
          )
        )}

        <button
          type="button"
          className="pag-btn"
          onClick={() => !isNextDisabled && onPageChange(safeCurrentPage + 1)}
          disabled={isNextDisabled}
          style={navBtnStyle(isNextDisabled)}
          aria-label="Next page"
          title="Next page"
        >
          {arrowsOnly ? <ChevronRight size={compact ? 14 : 16} /> : 'Next'}
        </button>
      </div>
    </div>
  )
}

export default TablePagination
