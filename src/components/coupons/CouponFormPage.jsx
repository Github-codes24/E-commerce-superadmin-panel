import React, { useState, useRef, useEffect } from 'react'
import {
  ArrowLeft,
  ChevronDown,
  Sparkles,
  Upload,
  Eye,
  Save,
  CheckCircle2,
  AlertCircle,
  Info,
  Percent,
  Tag,
  ShoppingCart,
  Store,
  Users,
  Shield,
  Calendar,
  Layout,
  Trash2,
  Loader2,
} from 'lucide-react'
import SearchableMultiSelect from './SearchableMultiSelect'
import { requestGeneratedCouponCode } from '../../services/couponService'
import {
  DEFAULT_COUPON_FORM,
  DISCOUNT_TYPES,
  DISCOUNT_METHODS,
  SHIPPING_METHODS,
  CUSTOMER_GROUPS,
  normalizeCustomerEligibility,
  resolveCouponUsageLimit,
  validateCouponForm,
  resolveCouponLifecycleStatus,
} from '../../utils/couponRules'

/**
 * Full-page structured Add / Edit Coupon Form (Sections A–I) with collapsible sections,
 * conditional discount fields, searchable multi-selects, and live lifecycle preview.
 */
function CouponFormPage({
  editingCoupon = null,
  existingCoupons = [],
  entityOptions = { vendors: [], products: [], categories: [], customers: [] },
  submitting = false,
  loadingDetail = false,
  onSave,
  onPreview,
  onCancel,
  showToast,
}) {
  const todayStr = new Date().toISOString().split('T')[0]
  const nextMonthStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]

  const [form, setForm] = useState(() => {
    if (editingCoupon) {
      return {
        ...DEFAULT_COUPON_FORM,
        ...editingCoupon,
        customerEligibility: normalizeCustomerEligibility(editingCoupon.customerEligibility),
        totalUsageLimit: String(resolveCouponUsageLimit(editingCoupon)),
        startDate: editingCoupon.startDate || todayStr,
        endDate: editingCoupon.endDate || nextMonthStr,
        imageFile: null,
      }
    }
    return {
      ...DEFAULT_COUPON_FORM,
      startDate: todayStr,
      endDate: nextMonthStr,
    }
  })

  const [openSections, setOpenSections] = useState({
    A: true,
    B: true,
    C: true,
    D: true,
    E: false,
    F: true,
    G: true,
    H: false,
  })
  const [errors, setErrors] = useState({})
  const [formBannerError, setFormBannerError] = useState('')
  const [generatingCode, setGeneratingCode] = useState(false)
  const fileInputRef = useRef(null)
  const isDirtyRef = useRef(false)
  const usageLimitTouchedRef = useRef(false)

  useEffect(() => {
    if (!editingCoupon) return
    if (isDirtyRef.current) {
      if (usageLimitTouchedRef.current) return
      const usageLimit = String(resolveCouponUsageLimit(editingCoupon))
      if (usageLimit !== '') {
        setForm((prev) => ({ ...prev, totalUsageLimit: usageLimit }))
      }
      return
    }
    setForm((prev) => ({
      ...DEFAULT_COUPON_FORM,
      ...editingCoupon,
      customerEligibility: normalizeCustomerEligibility(editingCoupon.customerEligibility),
      totalUsageLimit: String(resolveCouponUsageLimit(editingCoupon)),
      startDate: editingCoupon.startDate || prev.startDate || todayStr,
      endDate: editingCoupon.endDate || prev.endDate || nextMonthStr,
      imageFile: prev.imageFile || null,
    }))
  }, [editingCoupon, todayStr, nextMonthStr])

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const updateField = (field, value) => {
    isDirtyRef.current = true
    if (field === 'totalUsageLimit') usageLimitTouchedRef.current = true
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[field]
        return next
      })
    }
  }

  const handleGenerateCode = async () => {
    if (generatingCode) return
    setFormBannerError('')
    try {
      setGeneratingCode(true)
      const { code, message } = await requestGeneratedCouponCode({
        title: form.title,
      })
      updateField('code', code)
      showToast?.(message || `Generated code: ${code}`, 'success')
    } catch (err) {
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to generate coupon code.'
      setFormBannerError(errorMsg)
      showToast?.(errorMsg, 'error')
    } finally {
      setGeneratingCode(false)
    }
  }

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 4 * 1024 * 1024) {
      setFormBannerError('Coupon image must be under 4 MB.')
      return
    }
    const reader = new FileReader()
    reader.onloadend = () => {
      setForm((prev) => ({ ...prev, image: String(reader.result || ''), imageFile: file }))
    }
    reader.readAsDataURL(file)
  }

  const handleToggleShippingMethod = (methodId) => {
    setForm((prev) => {
      const list = Array.isArray(prev.applicableShippingMethods) ? prev.applicableShippingMethods : []
      const exists = list.includes(methodId)
      return {
        ...prev,
        applicableShippingMethods: exists ? list.filter((m) => m !== methodId) : [...list, methodId],
      }
    })
  }

  const submitWithStatus = async (overrideStatus = null) => {
    setFormBannerError('')
    const candidateForm = overrideStatus ? { ...form, status: overrideStatus } : form
    const editId = editingCoupon?._id || editingCoupon?.id || null
    const validationErrors = validateCouponForm(candidateForm, existingCoupons, editId)

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors)
      setFormBannerError('Please fix the highlighted fields before saving.')
      // Auto-expand any section containing validation errors
      setOpenSections((prev) => ({
        ...prev,
        ...(validationErrors.code || validationErrors.title ? { A: true } : {}),
        ...(validationErrors.discountValue || validationErrors.maxDiscountAmount || validationErrors.bxgyQualifyingQty || validationErrors.bxgyRewardQty || validationErrors.bxgyRewardDiscountPercent ? { B: true } : {}),
        ...(validationErrors.minCartValue ? { C: true } : {}),
        ...(validationErrors.selectedVendorIds || validationErrors.selectedProductIds || validationErrors.selectedCategoryIds ? { D: true } : {}),
        ...(validationErrors.selectedCustomerIds || validationErrors.selectedCustomerGroups ? { E: true } : {}),
        ...(validationErrors.customerEligibility ? { E: true } : {}),
        ...(validationErrors.totalUsageLimit || validationErrors.usageLimitPerCustomer ? { F: true } : {}),
        ...(validationErrors.startDate || validationErrors.endDate ? { G: true } : {}),
      }))
      return
    }

    try {
      await onSave(candidateForm)
    } catch (err) {
      const usageLimitError = err?.response?.data?.errors?.usageLimit || err?.response?.data?.errors?.totalUsageLimit
      if (usageLimitError) {
        const message = Array.isArray(usageLimitError)
          ? usageLimitError.filter(Boolean).join(', ')
          : (typeof usageLimitError === 'object'
              ? usageLimitError.message || JSON.stringify(usageLimitError)
              : String(usageLimitError))
        setErrors((prev) => ({ ...prev, totalUsageLimit: message || 'Usage limit must be at least 1.' }))
        setOpenSections((prev) => ({ ...prev, F: true }))
      }
      const eligibilityError = err?.response?.data?.errors?.customerEligibility
      if (eligibilityError) {
        const message = Array.isArray(eligibilityError)
          ? eligibilityError.filter(Boolean).join(', ')
          : (typeof eligibilityError === 'object'
              ? eligibilityError.message || JSON.stringify(eligibilityError)
              : String(eligibilityError))
        setErrors((prev) => ({ ...prev, customerEligibility: message || 'Invalid customer eligibility.' }))
        setOpenSections((prev) => ({ ...prev, E: true }))
      }
      const fieldError = err?.response?.data?.errors?.discountPercentage
      if (fieldError) {
        const message = Array.isArray(fieldError)
          ? fieldError.filter(Boolean).join(', ')
          : (typeof fieldError === 'object' ? fieldError.message || JSON.stringify(fieldError) : String(fieldError))
        setErrors((prev) => ({ ...prev, discountValue: message || 'Invalid discount percentage.' }))
        setOpenSections((prev) => ({ ...prev, B: true }))
      }
      setFormBannerError(err?.response?.data?.message || err?.message || 'Could not save coupon.')
    }
  }

  const lifecyclePreview = resolveCouponLifecycleStatus(form)
  const productOptions = entityOptions.products || []
  const vendorOptions = entityOptions.vendors || []
  const categoryOptions = entityOptions.categories || []
  const customerOptions = entityOptions.customers || []

  return (
    <div className="cm-form-page">
      {/* Page Header */}
      <div className="cm-page-header">
        <div className="cm-header-left">
          <button
            type="button"
            className="back-circle-btn"
            onClick={onCancel}
            aria-label="Back to Coupons"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <h1>{editingCoupon ? `Edit Coupon — ${editingCoupon.code}` : 'Create New Coupon'}</h1>
            <p>
              Configure multi-vendor applicability, discount mechanics, usage guardrails, and display rules.
            </p>
          </div>
        </div>
        <div className="cm-header-right-badges">
          {loadingDetail && (
            <span className="cm-sample-pill">
              <Loader2 size={12} className="btn-spinner" /> Syncing live details...
            </span>
          )}
          <span className={`cm-lifecycle-badge ${lifecyclePreview.toLowerCase()}`}>
            Live Status Preview: {lifecyclePreview}
          </span>
        </div>
      </div>

      {formBannerError && (
        <div className="cm-error-banner" role="alert">
          <AlertCircle size={17} />
          <span>{formBannerError}</span>
        </div>
      )}

      {/* Existing Usage Statistics Banner when Editing */}
      {editingCoupon && (
        <div className="cm-edit-usage-banner">
          <div>
            <span>Current Redemptions</span>
            <strong>
              {editingCoupon.usedCount || 0} / {editingCoupon.totalUsageLimit || 'Unlimited'}
            </strong>
          </div>
          <div>
            <span>Remaining Uses</span>
            <strong>
              {editingCoupon.totalUsageLimit
                ? Math.max(0, Number(editingCoupon.totalUsageLimit) - Number(editingCoupon.usedCount || 0))
                : 'Unlimited'}
            </strong>
          </div>
          <div>
            <span>Discount Given</span>
            <strong>₹{Number(editingCoupon.totalDiscountGiven || 0).toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span>Last Updated</span>
            <strong>
              {editingCoupon.updatedAt
                ? new Date(editingCoupon.updatedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                : 'Live API Record'}
            </strong>
          </div>
        </div>
      )}

      <div className="cm-sections-stack">
        {/* SECTION A: Basic Information */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('A')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Tag size={17} /></span>
              <div>
                <h3>Section A: Basic Information</h3>
                <p>Coupon code, title, description, visual banner, discount method, and activation status.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.A ? 'rotated' : ''}`} />
          </button>

          {openSections.A && (
            <div className="cm-section-body">
              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">
                    <span>
                      Coupon Code <span className="cm-req">*</span>
                    </span>
                    <span className="cm-tooltip-hint" title="Case-insensitive unique code across marketplace scope">
                      <Info size={13} /> Unique
                    </span>
                  </label>
                  <div className="cm-code-input-row">
                    <input
                      type="text"
                      className={`cm-input ${errors.code ? 'has-error' : ''}`}
                      placeholder="e.g. FESTIVE20"
                      value={form.code}
                      onChange={(e) => updateField('code', e.target.value.toUpperCase())}
                    />
                    <button
                      type="button"
                      className="cm-generate-btn"
                      onClick={handleGenerateCode}
                      disabled={generatingCode || submitting}
                    >
                      {generatingCode ? <Loader2 size={14} className="btn-spinner" /> : <Sparkles size={14} />}
                      <span>{generatingCode ? 'Generating...' : 'Generate Code'}</span>
                    </button>
                  </div>
                  {errors.code && <span className="cm-field-error">{errors.code}</span>}
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">
                    <span>
                      Coupon Title <span className="cm-req">*</span>
                    </span>
                  </label>
                  <input
                    type="text"
                    className={`cm-input ${errors.title ? 'has-error' : ''}`}
                    placeholder="e.g. Winter Marketplace Sale 20% Off"
                    value={form.title}
                    onChange={(e) => updateField('title', e.target.value)}
                  />
                  {errors.title && <span className="cm-field-error">{errors.title}</span>}
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Discount Method</label>
                  <select
                    className="cm-select"
                    value={form.discountMethod}
                    onChange={(e) => {
                      const val = e.target.value
                      updateField('discountMethod', val)
                      if (val === 'AUTOMATIC') updateField('enableAutoApply', true)
                    }}
                  >
                    {DISCOUNT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Initial Status</label>
                  <select
                    className="cm-select"
                    value={form.status}
                    onChange={(e) => updateField('status', e.target.value)}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
              </div>

              <div className="cm-grid-2" style={{ marginTop: '14px' }}>
                <div className="cm-field-group">
                  <label className="cm-field-label">Coupon Description</label>
                  <textarea
                    className="cm-textarea"
                    rows={3}
                    placeholder="Describe terms, eligible brands, or customer messaging shown in Coupon Wallet..."
                    value={form.description}
                    onChange={(e) => updateField('description', e.target.value)}
                  />
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Coupon Display Image (Optional)</label>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleImageSelect}
                  />
                  {form.image ? (
                    <div className="cm-image-preview-wrap">
                      <img src={form.image} alt="Coupon preview" />
                      <button
                        type="button"
                        className="cm-remove-img-btn"
                        onClick={() => setForm((prev) => ({ ...prev, image: '', imageFile: null }))}
                        title="Remove image"
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="cm-upload-dropzone"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Upload size={18} />
                      <span>Upload coupon thumbnail (JPG, PNG, WebP)</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SECTION B: Discount Configuration */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('B')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Percent size={17} /></span>
              <div>
                <h3>Section B: Discount Configuration</h3>
                <p>Select discount type and configure dynamic reward parameters.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.B ? 'rotated' : ''}`} />
          </button>

          {openSections.B && (
            <div className="cm-section-body">
              <div className="cm-grid-3">
                <div className="cm-field-group">
                  <label className="cm-field-label">Discount Type</label>
                  <select
                    className="cm-select"
                    value={form.discountType}
                    onChange={(e) => updateField('discountType', e.target.value)}
                  >
                    {DISCOUNT_TYPES.map((dt) => (
                      <option key={dt.value} value={dt.value}>{dt.label}</option>
                    ))}
                  </select>
                </div>

                {form.discountType === 'PERCENTAGE' && (
                  <>
                    <div className="cm-field-group">
                      <label className="cm-field-label">
                        <span>Discount Percentage (%) <span className="cm-req">*</span></span>
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        className={`cm-input ${errors.discountValue ? 'has-error' : ''}`}
                        placeholder="e.g. 20"
                        value={form.discountValue}
                        onChange={(e) => updateField('discountValue', e.target.value)}
                      />
                      {errors.discountValue && <span className="cm-field-error">{errors.discountValue}</span>}
                    </div>
                    <div className="cm-field-group">
                      <label className="cm-field-label">
                        <span>Maximum Discount Amount (₹)</span>
                        <span className="cm-tooltip-hint" title="Caps the maximum discount granted per order">
                          <Info size={13} /> Cap
                        </span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        className={`cm-input ${errors.maxDiscountAmount ? 'has-error' : ''}`}
                        placeholder="e.g. 500 (optional)"
                        value={form.maxDiscountAmount}
                        onChange={(e) => updateField('maxDiscountAmount', e.target.value)}
                      />
                      {errors.maxDiscountAmount && <span className="cm-field-error">{errors.maxDiscountAmount}</span>}
                    </div>
                  </>
                )}

                {form.discountType === 'FIXED_AMOUNT' && (
                  <>
                    <div className="cm-field-group">
                      <label className="cm-field-label">
                        <span>Discount Amount <span className="cm-req">*</span></span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        className={`cm-input ${errors.discountValue ? 'has-error' : ''}`}
                        placeholder="e.g. 250"
                        value={form.discountValue}
                        onChange={(e) => updateField('discountValue', e.target.value)}
                      />
                      {errors.discountValue && <span className="cm-field-error">{errors.discountValue}</span>}
                    </div>
                    <div className="cm-field-group">
                      <label className="cm-field-label">Currency</label>
                      <select
                        className="cm-select"
                        value={form.currency}
                        onChange={(e) => updateField('currency', e.target.value)}
                      >
                        <option value="INR">INR (₹)</option>
                        <option value="USD">USD ($)</option>
                        <option value="AED">AED (د.إ)</option>
                      </select>
                    </div>
                  </>
                )}

                {form.discountType === 'FREE_SHIPPING' && (
                  <>
                    <div className="cm-field-group">
                      <label className="cm-field-label">Free Shipping Eligibility</label>
                      <select
                        className="cm-select"
                        value={form.freeShippingEligibility}
                        onChange={(e) => updateField('freeShippingEligibility', e.target.value)}
                      >
                        <option value="ALL_ELIGIBLE">All Eligible Marketplace Orders</option>
                        <option value="DOMESTIC_ONLY">Domestic Standard Orders Only</option>
                        <option value="EXPRESS_INCLUDED">Include Express Delivery</option>
                      </select>
                    </div>
                    <div className="cm-field-group">
                      <label className="cm-field-label">Geographic Note (Optional)</label>
                      <input
                        type="text"
                        className="cm-input"
                        placeholder="e.g. Metro cities & Tier-1 zones"
                        value={form.freeShippingGeoNote}
                        onChange={(e) => updateField('freeShippingGeoNote', e.target.value)}
                      />
                    </div>
                  </>
                )}
              </div>

              {form.discountType === 'FREE_SHIPPING' && (
                <div className="cm-field-group" style={{ marginTop: '14px' }}>
                  <label className="cm-field-label">Applicable Shipping Methods</label>
                  <div className="cm-checkbox-grid">
                    {SHIPPING_METHODS.map((sm) => (
                      <label key={sm.id} className="cm-inline-check-card">
                        <input
                          type="checkbox"
                          className="table-bulk-checkbox"
                          checked={(form.applicableShippingMethods || []).includes(sm.id)}
                          onChange={() => handleToggleShippingMethod(sm.id)}
                        />
                        <span>{sm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {form.discountType === 'BUY_X_GET_Y' && (
                <div className="cm-grid-3" style={{ marginTop: '14px' }}>
                  <div className="cm-field-group">
                    <label className="cm-field-label">Qualifying Product</label>
                    <select
                      className="cm-select"
                      value={form.bxgyQualifyingProductId}
                      onChange={(e) => {
                        const found = productOptions.find((p) => p.id === e.target.value)
                        updateField('bxgyQualifyingProductId', e.target.value)
                        updateField('bxgyQualifyingProductName', found ? found.name : '')
                      }}
                    >
                      <option value="">Any Qualifying Product</option>
                      {productOptions.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="cm-field-group">
                    <label className="cm-field-label">
                      <span>Qualifying Quantity (X) <span className="cm-req">*</span></span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      className={`cm-input ${errors.bxgyQualifyingQty ? 'has-error' : ''}`}
                      value={form.bxgyQualifyingQty}
                      onChange={(e) => updateField('bxgyQualifyingQty', e.target.value)}
                    />
                    {errors.bxgyQualifyingQty && <span className="cm-field-error">{errors.bxgyQualifyingQty}</span>}
                  </div>

                  <div className="cm-field-group">
                    <label className="cm-field-label">Reward Product</label>
                    <select
                      className="cm-select"
                      value={form.bxgyRewardProductId}
                      onChange={(e) => {
                        const found = productOptions.find((p) => p.id === e.target.value)
                        updateField('bxgyRewardProductId', e.target.value)
                        updateField('bxgyRewardProductName', found ? found.name : '')
                      }}
                    >
                      <option value="">Lowest Priced Eligible Item</option>
                      {productOptions.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="cm-field-group">
                    <label className="cm-field-label">
                      <span>Reward Quantity (Y) <span className="cm-req">*</span></span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      className={`cm-input ${errors.bxgyRewardQty ? 'has-error' : ''}`}
                      value={form.bxgyRewardQty}
                      onChange={(e) => updateField('bxgyRewardQty', e.target.value)}
                    />
                    {errors.bxgyRewardQty && <span className="cm-field-error">{errors.bxgyRewardQty}</span>}
                  </div>

                  <div className="cm-field-group">
                    <label className="cm-field-label">
                      <span>Reward Discount (%) <span className="cm-req">*</span></span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      className={`cm-input ${errors.bxgyRewardDiscountPercent ? 'has-error' : ''}`}
                      value={form.bxgyRewardDiscountPercent}
                      onChange={(e) => updateField('bxgyRewardDiscountPercent', e.target.value)}
                    />
                    {errors.bxgyRewardDiscountPercent && <span className="cm-field-error">{errors.bxgyRewardDiscountPercent}</span>}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION C: Purchase Conditions */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('C')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><ShoppingCart size={17} /></span>
              <div>
                <h3>Section C: Purchase Conditions</h3>
                <p>Set the minimum cart subtotal threshold required to apply this coupon.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.C ? 'rotated' : ''}`} />
          </button>

          {openSections.C && (
            <div className="cm-section-body">
              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">Minimum Cart Value (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className={`cm-input ${errors.minCartValue ? 'has-error' : ''}`}
                    placeholder="0"
                    value={form.minCartValue}
                    onChange={(e) => updateField('minCartValue', e.target.value)}
                  />
                  {errors.minCartValue && <span className="cm-field-error">{errors.minCartValue}</span>}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SECTION D: Coupon Applicability (Multi-Vendor) */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('D')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Store size={17} /></span>
              <div>
                <h3>Section D: Multi-Vendor & Catalog Applicability</h3>
                <p>Target specific vendors, products, or categories and define vendor settlement allocation.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.D ? 'rotated' : ''}`} />
          </button>

          {openSections.D && (
            <div className="cm-section-body">
              <div className="cm-scope-indicator">
                <Store size={15} />
                <span>
                  Marketplace Scope:{' '}
                  <strong>
                    {form.vendorScope === 'ALL'
                      ? 'Multi-Vendor (Applies across eligible products from all marketplace vendors)'
                      : `Selected Vendors Only (${form.selectedVendorIds?.length || 0} selected)`}
                  </strong>
                </span>
              </div>

              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">Vendor Applicability</label>
                  <select
                    className="cm-select"
                    value={form.vendorScope}
                    onChange={(e) => updateField('vendorScope', e.target.value)}
                  >
                    <option value="ALL">All Vendors (Multi-Vendor Marketplace)</option>
                    <option value="SELECTED">Selected Vendors Only</option>
                  </select>
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">
                    <span>Vendor Settlement Allocation</span>
                    <span className="cm-tooltip-hint" title="Defines how discount cost is accounted in multi-vendor payouts">
                      <Info size={13} /> Payout Rule
                    </span>
                  </label>
                  <select
                    className="cm-select"
                    value={form.vendorSettlementMode}
                    onChange={(e) => updateField('vendorSettlementMode', e.target.value)}
                  >
                    <option value="PROPORTIONAL_ELIGIBLE">Allocate Discount Proportionally Across Eligible Vendors</option>
                    <option value="PLATFORM_ABSORBED">Platform Absorbs 100% of Coupon Discount</option>
                  </select>
                </div>
              </div>

              {form.vendorScope === 'SELECTED' && (
                <div style={{ marginTop: '14px' }}>
                  <SearchableMultiSelect
                    label="Select Vendors *"
                    options={vendorOptions}
                    value={form.selectedVendorIds}
                    onChange={(val) => updateField('selectedVendorIds', val)}
                    placeholder="Search vendors by store name or email..."
                    error={errors.selectedVendorIds}
                  />
                </div>
              )}

              <div className="cm-grid-2" style={{ marginTop: '14px' }}>
                <div className="cm-field-group">
                  <label className="cm-field-label">Product Applicability</label>
                  <select
                    className="cm-select"
                    value={form.productScope}
                    onChange={(e) => updateField('productScope', e.target.value)}
                  >
                    <option value="ALL">All Products</option>
                    <option value="SELECTED">Selected Products Only</option>
                    <option value="EXCLUDED">All Except Excluded Products</option>
                  </select>
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Category Applicability</label>
                  <select
                    className="cm-select"
                    value={form.categoryScope}
                    onChange={(e) => updateField('categoryScope', e.target.value)}
                  >
                    <option value="ALL">All Categories</option>
                    <option value="SELECTED">Selected Categories Only</option>
                    <option value="EXCLUDED">All Except Excluded Categories</option>
                  </select>
                </div>
              </div>

              {form.productScope === 'SELECTED' && (
                <div style={{ marginTop: '12px' }}>
                  <SearchableMultiSelect
                    label="Selected Products *"
                    options={productOptions}
                    value={form.selectedProductIds}
                    onChange={(val) => updateField('selectedProductIds', val)}
                    placeholder="Search products..."
                    error={errors.selectedProductIds}
                  />
                </div>
              )}

              {form.productScope === 'EXCLUDED' && (
                <div style={{ marginTop: '12px' }}>
                  <SearchableMultiSelect
                    label="Excluded Products"
                    options={productOptions}
                    value={form.excludedProductIds}
                    onChange={(val) => updateField('excludedProductIds', val)}
                    placeholder="Search products to exclude..."
                  />
                </div>
              )}

              {form.categoryScope === 'SELECTED' && (
                <div style={{ marginTop: '12px' }}>
                  <SearchableMultiSelect
                    label="Selected Categories *"
                    options={categoryOptions}
                    value={form.selectedCategoryIds}
                    onChange={(val) => updateField('selectedCategoryIds', val)}
                    placeholder="Search categories..."
                    error={errors.selectedCategoryIds}
                  />
                </div>
              )}

              {form.categoryScope === 'EXCLUDED' && (
                <div style={{ marginTop: '12px' }}>
                  <SearchableMultiSelect
                    label="Excluded Categories"
                    options={categoryOptions}
                    value={form.excludedCategoryIds}
                    onChange={(val) => updateField('excludedCategoryIds', val)}
                    placeholder="Search categories to exclude..."
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION E: Customer Eligibility */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('E')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Users size={17} /></span>
              <div>
                <h3>Section E: Customer Eligibility</h3>
                <p>Restrict coupon by customer lifecycle, cohort group, or individual customers.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.E ? 'rotated' : ''}`} />
          </button>

          {openSections.E && (
            <div className="cm-section-body">
              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">
                    Eligible Customer Segment <span className="cm-req">*</span>
                  </label>
                  <select
                    className={`cm-select ${errors.customerEligibility ? 'has-error' : ''}`}
                    value={form.customerEligibility}
                    required
                    aria-invalid={Boolean(errors.customerEligibility)}
                    aria-describedby={errors.customerEligibility ? 'coupon-customer-eligibility-error' : undefined}
                    onChange={(e) => {
                      const val = e.target.value
                      updateField('customerEligibility', val)
                      updateField('firstOrderOnly', val === 'NEW')
                    }}
                  >
                    <option value="ALL_CUSTOMERS">All Customers</option>
                    <option value="NEW">New Customers</option>
                    <option value="EXISTING">Existing Customers</option>
                    <option value="SELECTED_CUSTOMERS">Selected Customers</option>
                    <option value="SELECTED_GROUPS">Selected Customer Groups</option>
                  </select>
                  {errors.customerEligibility && (
                    <span id="coupon-customer-eligibility-error" className="cm-field-error" role="alert">
                      {errors.customerEligibility}
                    </span>
                  )}
                </div>
              </div>

              {form.customerEligibility === 'SELECTED_CUSTOMERS' && (
                <div style={{ marginTop: '14px' }}>
                  <SearchableMultiSelect
                    label="Select Eligible Customers *"
                    options={customerOptions}
                    value={form.selectedCustomerIds}
                    onChange={(val) => updateField('selectedCustomerIds', val)}
                    placeholder="Search customers by name or email..."
                    error={errors.selectedCustomerIds}
                  />
                </div>
              )}

              {form.customerEligibility === 'SELECTED_GROUPS' && (
                <div style={{ marginTop: '14px' }}>
                  <SearchableMultiSelect
                    label="Select Customer Groups *"
                    options={CUSTOMER_GROUPS.map((g) => ({
                      id: g.id,
                      name: g.name,
                      sublabel: `${g.count.toLocaleString('en-IN')} customers (segment cohort)`,
                    }))}
                    value={form.selectedCustomerGroups}
                    onChange={(val) => updateField('selectedCustomerGroups', val)}
                    placeholder="Select customer segments..."
                    error={errors.selectedCustomerGroups}
                  />
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION F: Usage Restrictions */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('F')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Shield size={17} /></span>
              <div>
                <h3>Section F: Usage Restrictions & Reservation Policy</h3>
                <p>Global caps, per-customer limits, discount budget, and refund restoration behavior.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.F ? 'rotated' : ''}`} />
          </button>

          {openSections.F && (
            <div className="cm-section-body">
              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">
                    Total Coupon Usage Limit <span className="cm-req">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    className={`cm-input ${errors.totalUsageLimit ? 'has-error' : ''}`}
                    placeholder="At least 1"
                    value={form.totalUsageLimit}
                    aria-invalid={Boolean(errors.totalUsageLimit)}
                    aria-describedby={errors.totalUsageLimit ? 'coupon-usage-limit-error' : undefined}
                    onChange={(e) => updateField('totalUsageLimit', e.target.value)}
                  />
                  {errors.totalUsageLimit && (
                    <span id="coupon-usage-limit-error" className="cm-field-error" role="alert">
                      {errors.totalUsageLimit}
                    </span>
                  )}
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Usage Limit Per Customer</label>
                  <input
                    type="number"
                    min="1"
                    className={`cm-input ${errors.usageLimitPerCustomer ? 'has-error' : ''}`}
                    placeholder="1"
                    value={form.usageLimitPerCustomer}
                    onChange={(e) => updateField('usageLimitPerCustomer', e.target.value)}
                  />
                  {errors.usageLimitPerCustomer && <span className="cm-field-error">{errors.usageLimitPerCustomer}</span>}
                </div>
              </div>

              <div className="cm-checkbox-grid" style={{ marginTop: '14px' }}>
                <label className="cm-inline-check-card">
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    checked={Boolean(form.allowWithAutomaticDiscounts)}
                    onChange={(e) => updateField('allowWithAutomaticDiscounts', e.target.checked)}
                  />
                  <span>Allow Stacking with Automatic Discounts</span>
                </label>

                <label className="cm-inline-check-card">
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    checked={Boolean(form.restoreOnCancelRefund)}
                    onChange={(e) => updateField('restoreOnCancelRefund', e.target.checked)}
                  />
                  <span>Restore Usage Count on Order Cancel / Refund</span>
                </label>
              </div>
            </div>
          )}
        </section>

        {/* SECTION G: Coupon Validity */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('G')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Calendar size={17} /></span>
              <div>
                <h3>Section G: Coupon Validity Schedule</h3>
                <p>Configure start/end dates and exact times with automatic lifecycle transitions.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.G ? 'rotated' : ''}`} />
          </button>

          {openSections.G && (
            <div className="cm-section-body">
              <div className="cm-grid-2">
                <div className="cm-field-group">
                  <label className="cm-field-label">Start Date <span className="cm-req">*</span></label>
                  <input
                    type="date"
                    className={`cm-input ${errors.startDate ? 'has-error' : ''}`}
                    value={form.startDate}
                    onChange={(e) => updateField('startDate', e.target.value)}
                  />
                  {errors.startDate && <span className="cm-field-error">{errors.startDate}</span>}
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">Start Time</label>
                  <input
                    type="time"
                    className="cm-input"
                    value={form.startTime}
                    onChange={(e) => updateField('startTime', e.target.value)}
                  />
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">End Date <span className="cm-req">*</span></label>
                  <input
                    type="date"
                    className={`cm-input ${errors.endDate ? 'has-error' : ''}`}
                    value={form.endDate}
                    onChange={(e) => updateField('endDate', e.target.value)}
                  />
                  {errors.endDate && <span className="cm-field-error">{errors.endDate}</span>}
                </div>

                <div className="cm-field-group">
                  <label className="cm-field-label">End Time</label>
                  <input
                    type="time"
                    className="cm-input"
                    value={form.endTime}
                    onChange={(e) => updateField('endTime', e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* SECTION H: Coupon Display Settings */}
        <section className="cm-section-card">
          <button type="button" className="cm-section-header" onClick={() => toggleSection('H')}>
            <div className="cm-section-title-wrap">
              <span className="cm-section-icon"><Layout size={17} /></span>
              <div>
                <h3>Section H: Coupon Display Settings</h3>
                <p>Control storefront visibility across Homepage, Product, Cart, and Customer Wallet.</p>
              </div>
            </div>
            <ChevronDown size={18} className={`cm-chevron ${openSections.H ? 'rotated' : ''}`} />
          </button>

          {openSections.H && (
            <div className="cm-section-body">
              <div className="cm-checkbox-grid">
                {[
                  { key: 'showOnHomepage', label: 'Show Coupon on Homepage' },
                  { key: 'showOnProductPage', label: 'Show Coupon on Product Page' },
                  { key: 'showOnCartPage', label: 'Show Coupon on Cart Page' },
                  { key: 'showInCustomerWallet', label: 'Show Coupon in Customer Coupon Wallet' },
                ].map((opt) => (
                  <label key={opt.key} className="cm-inline-check-card">
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      checked={Boolean(form[opt.key])}
                      onChange={(e) => updateField(opt.key, e.target.checked)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* SECTION I: Final Actions */}
      <div className="cm-form-footer-bar">
        <button type="button" className="cm-btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>

        <div className="cm-form-footer-right">
          <button
            type="button"
            className="cm-btn-outline"
            onClick={() => submitWithStatus('Draft')}
            disabled={submitting}
          >
            <Save size={15} /> Save as Draft
          </button>
          <button
            type="button"
            className="cm-btn-outline"
            onClick={() => onPreview(form)}
            disabled={submitting}
          >
            <Eye size={15} /> Preview Coupon
          </button>
          <button
            type="button"
            className="cm-btn-primary"
            onClick={() => submitWithStatus(form.status === 'Draft' ? 'Active' : null)}
            disabled={submitting}
          >
            <CheckCircle2 size={16} />
            <span>
              {submitting
                ? (editingCoupon ? 'Saving Changes...' : 'Creating Coupon...')
                : (editingCoupon ? 'Save Changes' : 'Create Coupon')}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default CouponFormPage
