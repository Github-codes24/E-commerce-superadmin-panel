import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, Megaphone, Pencil, Save, X } from 'lucide-react'
import './CouponBannerManagement.css'

const STORAGE_KEY = 'zyvora_coupon_banner_promotions'

const EMPTY_PROMOTIONS = {
  promotion1: '',
  promotion2: '',
  promotion3: '',
}

const PROMOTION_FIELDS = [
  {
    key: 'promotion1',
    label: 'Promotion 1',
    placeholder: 'e.g. GET 15% OFF ON YOUR FIRST ORDER • USE CODE: SHOPNOW15',
  },
  {
    key: 'promotion2',
    label: 'Promotion 2',
    placeholder: 'e.g. FREE DELIVERY ON ORDERS ABOVE ₹999',
  },
  {
    key: 'promotion3',
    label: 'Promotion 3',
    placeholder: 'e.g. EXTRA ₹200 OFF ON ORDERS ABOVE ₹1,999 • T&C APPLY',
  },
]

const loadSavedPromotions = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === 'object' &&
      String(parsed.promotion1 || '').trim() &&
      String(parsed.promotion2 || '').trim() &&
      String(parsed.promotion3 || '').trim()
    ) {
      return {
        promotion1: String(parsed.promotion1).trim(),
        promotion2: String(parsed.promotion2).trim(),
        promotion3: String(parsed.promotion3).trim(),
      }
    }
  } catch {
    // Ignore invalid storage payload and start with empty editable state
  }
  return null
}

/**
 * Super Admin page for managing the three customer announcement bar messages.
 */
export default function CouponBannerManagement() {
  const initialSaved = loadSavedPromotions()
  const [promotions, setPromotions] = useState(() => initialSaved || EMPTY_PROMOTIONS)
  const [isEditing, setIsEditing] = useState(() => !initialSaved)
  const [hasSaved, setHasSaved] = useState(() => Boolean(initialSaved))
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const firstInputRef = useRef(null)

  useEffect(() => {
    if (!successMessage) return undefined
    const timer = setTimeout(() => setSuccessMessage(''), 4000)
    return () => clearTimeout(timer)
  }, [successMessage])

  const handleFieldChange = (key, value) => {
    if (!isEditing) return
    setPromotions((prev) => ({ ...prev, [key]: value }))
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }))
    }
    if (errorMessage) setErrorMessage('')
  }

  const handleSave = (event) => {
    event.preventDefault()

    const trimmed = {
      promotion1: promotions.promotion1.trim(),
      promotion2: promotions.promotion2.trim(),
      promotion3: promotions.promotion3.trim(),
    }

    const nextErrors = {}
    PROMOTION_FIELDS.forEach(({ key, label }) => {
      if (!trimmed[key]) {
        nextErrors[key] = `${label} is required.`
      }
    })

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setErrorMessage('Please enter all three promotional messages before saving.')
      setSuccessMessage('')
      return
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed))
    } catch {
      // Storage unavailable; keep saved state in component memory
    }

    setPromotions(trimmed)
    setFieldErrors({})
    setErrorMessage('')
    setIsEditing(false)
    setHasSaved(true)

    const notice = hasSaved
      ? 'Promotional messages updated successfully.'
      : 'Promotional messages saved successfully.'
    setSuccessMessage(notice)
    window.dispatchEvent(new CustomEvent('app:toast', { detail: { text: notice, type: 'success' } }))
  }

  const handleEnableEdit = () => {
    setIsEditing(true)
    setErrorMessage('')
    setSuccessMessage('')
    setFieldErrors({})
    requestAnimationFrame(() => {
      firstInputRef.current?.focus()
    })
  }

  const previewItems = [
    promotions.promotion1.trim(),
    promotions.promotion2.trim(),
    promotions.promotion3.trim(),
  ].filter(Boolean)

  return (
    <main className="coupon-banner-page">
      <header className="coupon-banner-heading">
        <div>
          <span className="coupon-banner-eyebrow">STORE CONTENT</span>
          <h1>Coupon Banner Management</h1>
          <p>Configure the three promotional announcement messages displayed in the customer header marquee.</p>
        </div>

        <span className={`coupon-banner-mode-badge ${isEditing ? 'editing' : 'readonly'}`}>
          {isEditing ? 'Editable Mode' : 'Read-Only Mode'}
        </span>
      </header>

      {errorMessage && (
        <div className="coupon-banner-alert error" role="alert">
          <div className="coupon-banner-alert-body">
            <AlertCircle size={17} />
            <span>{errorMessage}</span>
          </div>
          <button type="button" onClick={() => setErrorMessage('')} aria-label="Dismiss error">
            <X size={15} />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="coupon-banner-alert success" role="status">
          <div className="coupon-banner-alert-body">
            <CheckCircle2 size={17} />
            <span>{successMessage}</span>
          </div>
          <button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss message">
            <X size={15} />
          </button>
        </div>
      )}

      <section className="coupon-banner-panel">
        <div className="coupon-banner-panel-header">
          <div className="coupon-banner-panel-title">
            <span className="coupon-banner-icon-badge" aria-hidden="true">
              <Megaphone size={18} />
            </span>
            <div>
              <h2>Promotional Announcement Messages</h2>
              <p>
                {isEditing
                  ? 'Enter all three promotional messages below and click Save.'
                  : 'Saved messages are currently locked in read-only mode. Click Edit to make changes.'}
              </p>
            </div>
          </div>
        </div>

        <form className="coupon-banner-form" onSubmit={handleSave} noValidate>
          <div className="coupon-banner-fields">
            {PROMOTION_FIELDS.map((field, index) => {
              const hasError = Boolean(fieldErrors[field.key])
              return (
                <div className="coupon-banner-field" key={field.key}>
                  <label htmlFor={field.key}>
                    <span>{field.label}</span>
                    <span className="coupon-banner-required">*</span>
                  </label>
                  <input
                    ref={index === 0 ? firstInputRef : undefined}
                    id={field.key}
                    name={field.key}
                    type="text"
                    value={promotions[field.key]}
                    onChange={(e) => handleFieldChange(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    readOnly={!isEditing}
                    aria-readonly={!isEditing}
                    aria-invalid={hasError}
                    className={`coupon-banner-input${!isEditing ? ' is-readonly' : ''}${hasError ? ' has-error' : ''}`}
                    maxLength={180}
                  />
                  {hasError && (
                    <span className="coupon-banner-field-error" role="alert">
                      {fieldErrors[field.key]}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          <div className="coupon-banner-actions">
            {isEditing ? (
              <button type="submit" className="coupon-banner-primary-btn">
                <Save size={16} />
                <span>Save</span>
              </button>
            ) : (
              <button
                type="button"
                className="coupon-banner-edit-btn"
                onClick={handleEnableEdit}
              >
                <Pencil size={16} />
                <span>Edit</span>
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="coupon-banner-preview-card" aria-label="Customer announcement bar preview">
        <div className="coupon-banner-preview-head">
          <h3>Customer Panel Marquee Preview</h3>
          <span>{previewItems.length === 3 ? 'Ready for storefront' : 'Enter all 3 promotions to preview'}</span>
        </div>
        <div className="coupon-banner-preview-strip">
          {previewItems.length > 0 ? (
            <div className="coupon-banner-preview-track">
              {[false, true].map((isDup) => (
                <div
                  className="coupon-banner-preview-group"
                  key={isDup ? 'dup' : 'main'}
                  aria-hidden={isDup || undefined}
                >
                  {previewItems.map((msg, idx) => (
                    <React.Fragment key={`${isDup ? 'd' : 'm'}-${idx}`}>
                      <span className="coupon-banner-preview-item">{msg}</span>
                      <span className="coupon-banner-preview-sep" aria-hidden="true">|</span>
                    </React.Fragment>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <span className="coupon-banner-preview-empty">
              No promotional messages entered yet.
            </span>
          )}
        </div>
      </section>
    </main>
  )
}
