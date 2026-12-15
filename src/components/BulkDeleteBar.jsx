import React, { useState } from 'react'
import { Trash2 } from 'lucide-react'

/**
 * Shared bulk-selection action toolbar + confirmation modal used above data tables,
 * matching the Vendor Management deletion checkbox pattern.
 */
function BulkDeleteBar({
  selectedCount = 0,
  itemLabel = 'item',
  pluralLabel = 'items',
  loading = false,
  onDeleteConfirm,
  onClear,
  extraActions = null,
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  if (selectedCount <= 0) return null

  const label = selectedCount === 1 ? itemLabel : pluralLabel
  const titlePlural = pluralLabel.charAt(0).toUpperCase() + pluralLabel.slice(1)

  const handleConfirm = async () => {
    if (!onDeleteConfirm || loading) return
    await onDeleteConfirm()
    setConfirmOpen(false)
  }

  return (
    <>
      <div className="table-bulk-toolbar">
        <span className="table-bulk-count">
          {selectedCount} {label} selected
        </span>
        <div className="table-bulk-actions">
          {extraActions}
          <button
            type="button"
            className="table-bulk-btn danger"
            disabled={loading}
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 size={14} />
            <span>Delete Selected</span>
          </button>
          <button
            type="button"
            className="table-bulk-btn clear"
            disabled={loading}
            onClick={onClear}
          >
            Clear Selection
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div
          className="bulk-delete-modal-overlay"
          onClick={() => !loading && setConfirmOpen(false)}
        >
          <div
            className="bulk-delete-modal-box"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bulk-delete-modal-title">Delete Selected {titlePlural}</div>
            <div className="bulk-delete-modal-question">
              Are you sure you want to delete {selectedCount} selected {label}? This action cannot be undone.
            </div>
            <div className="bulk-delete-modal-actions">
              <button
                type="button"
                className="bulk-delete-btn-cancel"
                disabled={loading}
                onClick={() => setConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="bulk-delete-btn-confirm"
                disabled={loading}
                onClick={handleConfirm}
              >
                {loading ? 'Deleting...' : 'Delete Selected'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default BulkDeleteBar
