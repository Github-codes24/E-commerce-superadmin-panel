import React, { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, LoaderCircle, Megaphone, Pencil, RefreshCw, Save, X } from 'lucide-react'
import { getCouponBanner, saveCouponBanner } from '../services/superAdminService'
import './CouponBannerManagement.css'

const STORAGE_KEY = 'zyvora_coupon_banner_promotions'
const MAX_PROMOTION_LENGTH = 200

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

const extractErrorMessage = (error, fallback) =>
  error?.response?.data?.message ||
  error?.response?.data?.error ||
  error?.message ||
  fallback

const normalizePromotionsPayload = (payload = {}) => ({
  promotion1: String(payload?.promotion1 || '').trim(),
  promotion2: String(payload?.promotion2 || '').trim(),
  promotion3: String(payload?.promotion3 || '').trim(),
})

const hasAllPromotions = (data) =>
  Boolean(data?.promotion1 && data?.promotion2 && data?.promotion3)

/**
 * Super Admin page for managing the three customer announcement bar messages.
 */
export default function CouponBannerManagement() {
  const [promotions, setPromotions] = useState(EMPTY_PROMOTIONS)
  const [isEditing, setIsEditing] = useState(true)
  const [hasSaved, setHasSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const hasTypedRef = useRef(false)
  const firstInputRef = useRef(null)

  const loadCouponBanner = useCallback(async (forceReset = false) => {
    if (forceReset) {
      hasTypedRef.current = false
    }
    setLoading(true)
    setLoadFailed(false)
    setErrorMessage('')
    try {
      const response = await getCouponBanner()
      if (response?.success === false) {
        throw new Error(response?.message || 'Failed to load coupon banner messages.')
      }

      const rawData = response?.data?.data ?? response?.data ?? response ?? {}
      const normalized = normalizePromotionsPayload(rawData)
      const configured = hasAllPromotions(normalized)

      if (!hasTypedRef.current) {
        setPromotions(normalized)
        setHasSaved(configured)
        setIsEditing(!configured)
      }

      try {
        if (configured) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
        } else {
          localStorage.removeItem(STORAGE_KEY)
        }
      } catch {
        // Ignore storage access errors
      }
    } catch (err) {
      setLoadFailed(true)
      setErrorMessage(extractErrorMessage(err, 'Could not fetch saved coupon banner messages.'))
      setIsEditing(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCouponBanner()
  }, [loadCouponBanner])

  useEffect(() => {
    if (!successMessage) return undefined
    const timer = setTimeout(() => setSuccessMessage(''), 4000)
    return () => clearTimeout(timer)
  }, [successMessage])

  const handleFieldChange = (key, value) => {
    if (!isEditing || saving) return
    hasTypedRef.current = true
    setPromotions((prev) => ({ ...prev, [key]: value }))
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }))
    }
    if (errorMessage) setErrorMessage('')
  }

  const handleSave = async (event) => {
    event.preventDefault()
    if (saving || !isEditing) return

    const trimmed = normalizePromotionsPayload(promotions)

    const nextErrors = {}
    PROMOTION_FIELDS.forEach(({ key, label }) => {
      if (!trimmed[key]) {
        nextErrors[key] = `${label} is required.`
      } else if (trimmed[key].length > MAX_PROMOTION_LENGTH) {
        nextErrors[key] = `${label} must be ${MAX_PROMOTION_LENGTH} characters or fewer.`
      }
    })

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      setErrorMessage('Please enter all three promotional messages before saving.')
      setSuccessMessage('')
      return
    }

    setSaving(true)
    setErrorMessage('')
    setSuccessMessage('')
    try {
      const response = await saveCouponBanner(trimmed)
      if (response?.success === false) {
        throw new Error(response?.message || 'Failed to save promotional messages.')
      }

      const savedData = normalizePromotionsPayload(
        response?.data?.data ?? response?.data ?? trimmed
      )
      const finalSaved = hasAllPromotions(savedData) ? savedData : trimmed

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(finalSaved))
      } catch {
        // Ignore storage access errors
      }

      setPromotions(finalSaved)
      setFieldErrors({})
      setIsEditing(false)
      setHasSaved(true)

      const notice =
        response?.message ||
        (hasSaved
          ? 'Promotional messages updated successfully.'
          : 'Promotional messages saved successfully.')
      setSuccessMessage(notice)
      window.dispatchEvent(new CustomEvent('app:toast', { detail: { text: notice, type: 'success' } }))
    } catch (err) {
      setErrorMessage(extractErrorMessage(err, 'Failed to save promotional messages.'))
    } finally {
      setSaving(false)
    }
  }

  const handleEnableEdit = () => {
    if (saving || loading) return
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
          {loading ? 'Loading…' : isEditing ? 'Editable Mode' : 'Read-Only Mode'}
        </span>
      </header>

      {errorMessage && (
        <div className="coupon-banner-alert error" role="alert">
          <div className="coupon-banner-alert-body">
            <AlertCircle size={17} />
            <span>{errorMessage}</span>
          </div>
          <div className="coupon-banner-alert-actions">
            {loadFailed && (
              <button
                type="button"
                className="coupon-banner-retry-btn"
                onClick={() => loadCouponBanner(true)}
                disabled={loading}
              >
                <RefreshCw size={13} />
                <span>Retry</span>
              </button>
            )}
            <button type="button" onClick={() => setErrorMessage('')} aria-label="Dismiss error">
              <X size={15} />
            </button>
          </div>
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
                {loading
                  ? 'Fetching saved promotional messages…'
                  : isEditing
                    ? 'Enter all three promotional messages below and click Save.'
                    : 'Saved messages are currently locked in read-only mode. Click Edit to make changes.'}
              </p>
            </div>
          </div>
          {loading && (
            <span className="coupon-banner-sync-pill" role="status">
              <LoaderCircle size={14} className="coupon-banner-spinner" />
              <span>Loading…</span>
            </span>
          )}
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
                    readOnly={!isEditing || saving}
                    aria-readonly={!isEditing}
                    aria-invalid={hasError}
                    className={`coupon-banner-input${!isEditing ? ' is-readonly' : ''}${hasError ? ' has-error' : ''}`}
                    maxLength={MAX_PROMOTION_LENGTH}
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
            {!isEditing && (
              <button
                type="button"
                className="coupon-banner-edit-btn"
                onClick={handleEnableEdit}
                disabled={saving}
              >
                <Pencil size={16} />
                <span>Edit</span>
              </button>
            )}
            <button
              type="submit"
              className="coupon-banner-primary-btn"
              disabled={!isEditing || saving}
              title={!isEditing ? 'Click Edit to modify and save changes' : 'Save promotional messages'}
            >
              {saving ? (
                <>
                  <LoaderCircle size={16} className="coupon-banner-spinner" />
                  <span>Saving…</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save</span>
                </>
              )}
            </button>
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
