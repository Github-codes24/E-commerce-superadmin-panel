import React, { useCallback, useMemo } from 'react'
import { CheckSquare, Square, Trash2, UserCheck, UserMinus, Download, AlertCircle, RotateCw, X } from 'lucide-react'

const PAGE_SIZE_OPTIONS = [5, 10, 20, 30, 40, 50]

// Compute page numbers to display with ellipsis.
// Always shows first page, nearby pages around current, and last page.
export function getPageNumbers(currentPage, totalPages) {
  const page = Math.max(1, Math.min(currentPage, totalPages || 1))
  const total = Math.max(1, totalPages || 1)
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages = [1]
  const start = Math.max(2, page - 2)
  const end = Math.min(total - 1, page + 2)
  if (start > 2) pages.push('ellipsis')
  for (let i = start; i <= end; i++) pages.push(i)
  if (end < total - 1) pages.push('ellipsis')
  pages.push(total)
  return pages
}

// Select All checkbox rendered inside a table header cell.
export function CheckboxColumnHeader({
  items,
  getId,
  selectedIds,
  onSelectAll,
  selectAllLabel = 'Select All',
}) {
  const total = items.length
  const selectedCount = items.reduce((n, item) => (selectedIds.has(String(getId(item))) ? n + 1 : n), 0)
  const isIndeterminate = selectedCount > 0 && selectedCount < total
  const isAll = total > 0 && selectedCount === total

  const handleChange = useCallback(
    (e) => {
      const checked = e.target.checked
      if (checked) {
        const next = new Set(selectedIds)
        items.forEach((item) => {
          const id = String(getId(item))
          if (id) next.add(id)
        })
        onSelectAll(next)
      } else {
        onSelectAll(new Set())
      }
    },
    [items, getId, selectedIds, onSelectAll]
  )

  return (
    <th style={{ width: '44px', textAlign: 'center', paddingTop: '12px', paddingBottom: '12px' }}>
      <label
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          cursor: 'pointer',
          fontSize: '12px',
          fontWeight: '600',
          color: '#37474f',
          userSelect: 'none',
          margin: 0,
        }}
        title={selectAllLabel}
      >
        <input
          type="checkbox"
          checked={isAll}
          onChange={handleChange}
          style={{ width: '16px', height: '16px', cursor: 'pointer', margin: 0 }}
        />
        {isIndeterminate ? (
          <span style={{ fontSize: '10px', color: '#64748b' }}>—</span>
        ) : null}
      </label>
    </th>
  )
}

// Individual row checkbox rendered inside a table body cell.
export function CheckboxColumnCell({
  item,
  getId,
  selectedIds,
  onRowChange,
}) {
  const id = String(getId(item))
  const checked = selectedIds.has(id)

  const handleChange = useCallback(
    (e) => {
      if (!id) return
      const next = new Set(selectedIds)
      if (e.target.checked) next.add(id)
      else next.delete(id)
      onRowChange(next)
    },
    [id, selectedIds, onRowChange]
  )

  return (
    <td style={{ textAlign: 'center', paddingTop: '10px', paddingBottom: '10px' }}>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer', margin: 0 }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={handleChange}
          style={{ width: '16px', height: '16px', cursor: 'pointer', margin: 0 }}
        />
      </label>
    </td>
  )
}

// Shared controls rendered below each list table:
// - Records info ("Showing 1 to 10 of 95 entries")
// - Records per page dropdown
// - Pagination controls with ellipsis
// - Floating bulk actions toolbar + delete confirmation modal
export function RecordListControls({
  items,
  getId,
  selectedIds,
  page,
  totalPages,
  totalItems,
  limit,
  onPageChange,
  onLimitChange,
  onDeleteSelected,
  onActivate,
  onDeactivate,
  onExport,
  showActivate = false,
  showDeactivate = false,
  showDelete = true,
  showExport = false,
  loading = false,
  labelPlural = 'records',
  deleteConfirmTitle = 'Delete Selected Records',
  deleteConfirmSubtitle,
}) {
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false)
  const [deleteLoading, setDeleteLoading] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState('')

  const selectedCount = items.reduce((n, item) => (selectedIds.has(String(getId(item))) ? n + 1 : n), 0)
  const hasSelection = selectedCount > 0

  const totalPagesSafe = Math.max(1, totalPages || 1)
  const currentPage = Math.max(1, Math.min(page || 1, totalPagesSafe))
  const pageLimit = limit || 10
  const startIndex = (currentPage - 1) * pageLimit + 1
  const endIndex = Math.min(currentPage * pageLimit, totalItems)
  const displayStart = totalItems === 0 ? 0 : startIndex
  const pageNumbers = useMemo(() => getPageNumbers(currentPage, totalPagesSafe), [currentPage, totalPagesSafe])

  const handlePageChange = useCallback(
    (nextPage) => {
      if (nextPage < 1 || nextPage > totalPagesSafe) return
      onPageChange(nextPage)
    },
    [totalPagesSafe, onPageChange]
  )

  const handleLimitChange = useCallback(
    (e) => {
      const val = Number(e.target.value)
      if (Number.isFinite(val) && val > 0) {
        onPageChange(1)
        onLimitChange(val)
      }
    },
    [onPageChange, onLimitChange]
  )

  const handleDelete = async () => {
    const ids = items
      .filter((item) => selectedIds.has(String(getId(item))))
      .map((item) => getId(item))
    if (!ids.length) return
    setDeleteError('')
    setDeleteLoading(true)
    try {
      await onDeleteSelected(ids)
      setDeleteConfirmOpen(false)
    } catch (err) {
      setDeleteError(err?.response?.data?.message || err?.message || 'Failed to delete selected records.')
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleBulkActivate = async () => {
    const ids = items
      .filter((item) => selectedIds.has(String(getId(item))))
      .map((item) => getId(item))
    if (!ids.length || !onActivate) return
    try {
      await onActivate(ids)
      // Clearing is handled by parent via onSelectionChange after success
    } catch (err) {
      console.error('Bulk activate failed:', err)
    }
  }

  const handleBulkDeactivate = async () => {
    const ids = items
      .filter((item) => selectedIds.has(String(getId(item))))
      .map((item) => getId(item))
    if (!ids.length || !onDeactivate) return
    try {
      await onDeactivate(ids)
    } catch (err) {
      console.error('Bulk deactivate failed:', err)
    }
  }

  const handleExport = () => {
    if (!onExport) return
    onExport()
  }

  return (
    <>
      {/* Records info + per-page dropdown + pagination footer */}
      <div className="offers-table-footer bulk-list-footer" style={{ marginTop: '8px' }}>
        <div className="footer-entries-text">
          Showing {displayStart} to {endIndex} of {totalItems} {labelPlural}
        </div>
        <div className="records-per-page" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '500' }}>Records per page:</span>
          <select
            className="records-per-page-select"
            value={pageLimit}
            onChange={handleLimitChange}
            disabled={loading}
            style={{
              padding: '6px 10px',
              fontSize: '13px',
              borderRadius: '6px',
              border: '1px solid #cfd8dc',
              backgroundColor: '#ffffff',
              color: '#37474f',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
        <div className="offers-pagination bulk-list-pagination">
          <button
            type="button"
            className="pag-btn prev"
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage <= 1 || loading}
            aria-label="Previous page"
            style={{
              opacity: currentPage <= 1 || loading ? 0.5 : 1,
              cursor: currentPage <= 1 || loading ? 'not-allowed' : 'pointer',
            }}
          >
            <span style={{ fontWeight: '700' }}>&lt;</span>
          </button>
          {pageNumbers.map((token, i) => {
            if (token === 'ellipsis') {
              return (
                <span key={`ell-${i}`} style={{ padding: '0 6px', fontSize: '13px', color: '#64748b' }}>
                  ...
                </span>
              )
            }
            const isActive = token === currentPage
            return (
              <button
                key={`page-${token}`}
                type="button"
                className={`pag-btn ${isActive ? 'active' : ''}`}
                onClick={() => handlePageChange(token)}
                disabled={loading}
                aria-label={`Page ${token}`}
                style={{
                  opacity: loading ? 0.5 : 1,
                  cursor: loading ? 'not-allowed' : 'pointer',
                }}
              >
                {token}
              </button>
            )
          })}
          <button
            type="button"
            className="pag-btn next"
            onClick={() => handlePageChange(currentPage + 1)}
            disabled={currentPage >= totalPagesSafe || loading}
            aria-label="Next page"
            style={{
              opacity: currentPage >= totalPagesSafe || loading ? 0.5 : 1,
              cursor: currentPage >= totalPagesSafe || loading ? 'not-allowed' : 'pointer',
            }}
          >
            <span style={{ fontWeight: '700' }}>&gt;</span>
          </button>
        </div>
      </div>

      {/* Floating bulk actions toolbar */}
      {hasSelection && (
        <div className="bulk-actions-bar bulk-list-toolbar show">
          <span className="bulk-actions-count">{selectedCount} {selectedCount === 1 ? 'record' : 'records'} selected</span>
          {showActivate && onActivate && (
            <button
              type="button"
              className="bulk-action-btn activate"
              onClick={handleBulkActivate}
              disabled={loading}
            >
              <UserCheck style={{ width: '16px', height: '16px' }} />
              Activate
            </button>
          )}
          {showDeactivate && onDeactivate && (
            <button
              type="button"
              className="bulk-action-btn deactivate"
              onClick={handleBulkDeactivate}
              disabled={loading}
            >
              <UserMinus style={{ width: '16px', height: '16px' }} />
              Deactivate
            </button>
          )}
          {showExport && onExport && (
            <button
              type="button"
              className="bulk-action-btn"
              onClick={handleExport}
              disabled={loading}
              style={{ color: '#166534' }}
            >
              <Download style={{ width: '16px', height: '16px' }} />
              Export
            </button>
          )}
          {showDelete && (
            <button
              type="button"
              className="bulk-action-btn delete"
              onClick={() => setDeleteConfirmOpen(true)}
              disabled={loading}
            >
              <Trash2 style={{ width: '16px', height: '16px' }} />
              Delete
            </button>
          )}
        </div>
      )}

      {/* Bulk delete confirmation modal */}
      {deleteConfirmOpen && (
        <div className="modal-overlay bulk-list-delete-modal" onClick={() => !deleteLoading && setDeleteConfirmOpen(false)}>
          <div className="delete-modal-box bulk-list-delete-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">{deleteConfirmTitle}</div>
            <div className="delete-modal-subtitle">
              {typeof deleteConfirmSubtitle === 'function'
                ? deleteConfirmSubtitle(selectedCount, labelPlural)
                : deleteConfirmSubtitle}
            </div>
            {deleteError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '8px 12px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                <AlertCircle style={{ width: '14px', height: '14px', flexShrink: 0, marginRight: '6px' }} />
                {deleteError}
              </div>
            )}
            <div className="delete-modal-buttons">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => {
                  setDeleteError('')
                  setDeleteConfirmOpen(false)
                }}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleDelete}
                disabled={deleteLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  opacity: deleteLoading ? 0.7 : 1,
                  cursor: deleteLoading ? 'not-allowed' : 'pointer'
                }}
              >
                {deleteLoading && <RotateCw style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                {deleteLoading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .bulk-list-footer { display:flex; align-items:center; justify-content:space-between; padding:14px 20px; border-top:1px solid var(--border-light,#cfd8dc); flex-wrap:wrap; gap:12px; background:#fff; }
        .records-per-page-select { outline:none; }
        .bulk-list-pagination { display:flex; align-items:center; gap:8px; }
        .bulk-list-delete-modal .modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.45); display:flex; align-items:center; justify-content:center; z-index:2000; }
        .bulk-list-delete-modal .delete-modal-box { background:#fff; border-radius:12px; padding:24px; min-width:360px; max-width:90vw; box-shadow:0 20px 40px rgba(0,0,0,0.2); border:1px solid var(--border-light,#cfd8dc); }
        .bulk-list-delete-modal .delete-modal-title { font-size:17px; font-weight:700; margin:0 0 6px 0; }
        .bulk-list-delete-modal .delete-modal-subtitle { font-size:14px; color:#64748b; margin:0 0 18px 0; }
        .bulk-list-delete-modal .delete-modal-buttons { display:flex; gap:10px; justify-content:flex-end; }
        .bulk-list-delete-modal .btn-delete-cancel { background:none; border:1px solid #cfd8dc; color:#37474f; padding:8px 16px; border-radius:6px; cursor:pointer; font-weight:600; }
        .bulk-list-delete-modal .btn-delete-confirm { background:#dc2626; color:#fff; border:none; padding:8px 18px; border-radius:6px; cursor:pointer; font-weight:600; }
        .bulk-list-delete-modal .btn-delete-confirm:hover:not([disabled]) { background:#b91c1c; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </>
  )
}

export { PAGE_SIZE_OPTIONS }
