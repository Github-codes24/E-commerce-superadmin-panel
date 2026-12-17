import React, { useState, useRef, useEffect, useMemo } from 'react'
import { Search, ChevronDown, Check, X } from 'lucide-react'

/**
 * Reusable searchable multi-select dropdown with selected chips.
 * Supports string arrays or { id, name, sublabel } option objects.
 */
function SearchableMultiSelect({
  label,
  options = [],
  value = [],
  onChange,
  placeholder = 'Search and select...',
  error = '',
  disabled = false,
  tooltip = '',
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapperRef = useRef(null)

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { id: opt, name: opt, sublabel: '' }
          : { id: String(opt.id), name: opt.name || String(opt.id), sublabel: opt.sublabel || '' }
      ),
    [options]
  )

  const selectedSet = useMemo(() => new Set((value || []).map(String)), [value])

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return normalizedOptions
    return normalizedOptions.filter(
      (o) => o.name.toLowerCase().includes(q) || o.sublabel.toLowerCase().includes(q)
    )
  }, [normalizedOptions, query])

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const toggleItem = (id) => {
    const key = String(id)
    const next = new Set(selectedSet)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    onChange(Array.from(next))
  }

  const selectedObjects = normalizedOptions.filter((o) => selectedSet.has(o.id))

  return (
    <div className="cm-field-group" ref={wrapperRef}>
      {label && (
        <label className="cm-field-label" title={tooltip || undefined}>
          <span>
            {typeof label === 'string' && label.endsWith(' *')
              ? (
                <>
                  {label.slice(0, -2)} <span style={{ color: '#ef4444' }}>*</span>
                </>
              )
              : label}
          </span>
          {selectedSet.size > 0 && (
            <span className="cm-count-pill">{selectedSet.size} selected</span>
          )}
        </label>
      )}

      <div className="cm-multiselect-anchor">
        <button
          type="button"
          className={`cm-multiselect-trigger ${open ? 'open' : ''} ${error ? 'has-error' : ''}`}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          disabled={disabled}
        >
          <span className="cm-multiselect-trigger-text">
            {selectedObjects.length > 0
              ? `${selectedObjects.length} item${selectedObjects.length === 1 ? '' : 's'} selected`
              : placeholder}
          </span>
          <ChevronDown size={16} className={`cm-chevron ${open ? 'rotated' : ''}`} />
        </button>

        {open && (
          <div className="cm-multiselect-dropdown">
            <div className="cm-multiselect-search-row">
              <Search size={14} className="cm-search-ico" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type to filter..."
                autoFocus
              />
              {query && (
                <button type="button" className="cm-clear-mini" onClick={() => setQuery('')}>
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="cm-multiselect-toolbar">
              <button
                type="button"
                onClick={() => onChange(filteredOptions.map((o) => o.id))}
                disabled={filteredOptions.length === 0}
              >
                Select All ({filteredOptions.length})
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                disabled={selectedSet.size === 0}
              >
                Clear
              </button>
            </div>

            <div className="cm-multiselect-list">
              {filteredOptions.length === 0 ? (
                <div className="cm-multiselect-empty">No matching options found.</div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = selectedSet.has(opt.id)
                  return (
                    <button
                      type="button"
                      key={opt.id}
                      className={`cm-multiselect-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => toggleItem(opt.id)}
                    >
                      <span className={`cm-option-check ${isSelected ? 'checked' : ''}`}>
                        {isSelected && <Check size={12} />}
                      </span>
                      <span className="cm-option-labels">
                        <strong>{opt.name}</strong>
                        {opt.sublabel && <small>{opt.sublabel}</small>}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        )}
      </div>

      {selectedObjects.length > 0 && (
        <div className="cm-chips-row">
          {selectedObjects.slice(0, 8).map((item) => (
            <span key={item.id} className="cm-chip">
              <span>{item.name}</span>
              <button
                type="button"
                onClick={() => toggleItem(item.id)}
                aria-label={`Remove ${item.name}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          {selectedObjects.length > 8 && (
            <span className="cm-chip more">+{selectedObjects.length - 8} more</span>
          )}
        </div>
      )}

      {error && <span className="cm-field-error">{error}</span>}
    </div>
  )
}

export default SearchableMultiSelect
