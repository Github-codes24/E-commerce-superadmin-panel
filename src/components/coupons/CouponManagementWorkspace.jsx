import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  LayoutDashboard,
  List,
  History,
  BarChart3,
  Plus,
  Search,
  Download,
  RotateCw,
  Eye,
  Edit,
  Copy,
  Power,
  Trash2,
  ArrowUpDown,
  X,
  Loader2,
  CheckCircle2,
  PowerOff,
} from 'lucide-react'
import TablePagination from '../TablePagination'
import BulkDeleteBar from '../BulkDeleteBar'
import CouponDashboardAnalytics from './CouponDashboardAnalytics'
import CouponRedemptionHistory from './CouponRedemptionHistory'
import CouponFormPage from './CouponFormPage'
import CouponDetailsPage from './CouponDetailsPage'
import CouponPreviewModal from './CouponPreviewModal'
import {
  fetchAllCoupons,
  fetchCouponDetailById,
  saveCouponRecord,
  toggleCouponActiveStatus,
  deleteCouponById,
  fetchCouponAnalytics,
  fetchCouponRedemptions,
  fetchCouponEntityOptions,
  getStoredCouponActivityLogs,
  appendCouponActivityLog,
} from '../../services/couponService'
import {
  DISCOUNT_TYPES,
  formatDiscountSummary,
  getDiscountTypeLabel,
  resolveCouponLifecycleStatus,
  buildSampleRedemptionsForCoupons,
  buildSampleActivitiesForCoupons,
  exportRowsToCsv,
  generateUniqueCouponCode,
} from '../../utils/couponRules'
import './CouponManagement.css'

/**
 * Complete enterprise Coupon Management Module workspace:
 * Dashboard, Coupon Listing, Full Add/Edit Coupon Page, Coupon Details,
 * Redemption History, Analytics, Preview Modal, and Delete Confirmation.
 */
function CouponManagementWorkspace({ showToast, onSubViewChange }) {
  const [subView, setSubView] = useState('list') // 'list' | 'dashboard' | 'redemptions' | 'analytics' | 'create' | 'edit' | 'details'
  const [coupons, setCoupons] = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [togglingId, setTogglingId] = useState(null)

  const [entityOptions, setEntityOptions] = useState({
    vendors: [],
    products: [],
    categories: [],
    customers: [],
    orders: [],
  })

  // Active coupon targets
  const [editingCoupon, setEditingCoupon] = useState(null)
  const [editLoading, setEditLoading] = useState(false)
  const [viewedCoupon, setViewedCoupon] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const detailRequestSeqRef = useRef(0)
  const [previewCoupon, setPreviewCoupon] = useState(null)
  const [deletingCoupon, setDeletingCoupon] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Listing filters, sort, & pagination
  const [search, setSearch] = useState('')
  const [discountTypeFilter, setDiscountTypeFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')
  const [sortBy, setSortBy] = useState('newest')
  const [sortDir, setSortDir] = useState('desc')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(20)
  const [paginationMeta, setPaginationMeta] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasServerPagination: false,
  })

  // Selection & bulk operations
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const [activityLogs, setActivityLogs] = useState(() => getStoredCouponActivityLogs())

  // Live Coupon Analytics state
  const [analyticsData, setAnalyticsData] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')
  const [analyticsFilters, setAnalyticsFilters] = useState({
    datePreset: '30d',
    startDate: '',
    endDate: '',
  })
  const analyticsSeqRef = useRef(0)

  // Live Coupon Redemptions state
  const [liveRedemptions, setLiveRedemptions] = useState([])
  const [redemptionsLoaded, setRedemptionsLoaded] = useState(false)
  const [redemptionsLoading, setRedemptionsLoading] = useState(false)
  const [redemptionsError, setRedemptionsError] = useState('')
  const [redemptionsPage, setRedemptionsPage] = useState(1)
  const [redemptionsLimit, setRedemptionsLimit] = useState(20)
  const [redemptionsPagination, setRedemptionsPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
    hasServerPagination: false,
  })
  const redemptionsSeqRef = useRef(0)

  useEffect(() => {
    if (onSubViewChange) {
      onSubViewChange(subView === 'create' || subView === 'edit' || subView === 'details')
    }
  }, [subView, onSubViewChange])

  const loadCoupons = useCallback(async (showNotice = false) => {
    setLoading(true)
    setFetchError('')
    try {
      const { coupons: list, pagination } = await fetchAllCoupons({
        page: currentPage,
        limit: itemsPerPage,
      })
      setCoupons(list)
      if (pagination) setPaginationMeta(pagination)
      if (showNotice) showToast?.('Coupons refreshed from server.', 'success')
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to load coupons.'
      setFetchError(msg)
      if (showNotice) showToast?.(msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [currentPage, itemsPerPage, showToast])

  const loadAnalytics = useCallback(async (filters = analyticsFilters) => {
    const seq = ++analyticsSeqRef.current
    setAnalyticsLoading(true)
    setAnalyticsError('')
    try {
      const data = await fetchCouponAnalytics(filters)
      if (seq !== analyticsSeqRef.current) return
      setAnalyticsData(data)
    } catch (err) {
      if (seq !== analyticsSeqRef.current) return
      const msg = err?.response?.data?.message || err?.message || 'Failed to load coupon analytics.'
      setAnalyticsError(msg)
    } finally {
      if (seq === analyticsSeqRef.current) {
        setAnalyticsLoading(false)
      }
    }
  }, [analyticsFilters])

  const loadRedemptions = useCallback(async (showNotice = false) => {
    const seq = ++redemptionsSeqRef.current
    setRedemptionsLoading(true)
    setRedemptionsError('')
    try {
      const { redemptions: list, pagination } = await fetchCouponRedemptions({
        page: redemptionsPage,
        limit: redemptionsLimit,
      })
      if (seq !== redemptionsSeqRef.current) return
      setLiveRedemptions(list)
      if (pagination) setRedemptionsPagination(pagination)
      setRedemptionsLoaded(true)
      if (showNotice) showToast?.('Redemption history refreshed from server.', 'success')
    } catch (err) {
      if (seq !== redemptionsSeqRef.current) return
      const msg = err?.response?.data?.message || err?.message || 'Failed to load coupon redemptions.'
      setRedemptionsError(msg)
      setRedemptionsLoaded(false)
      if (showNotice) showToast?.(msg, 'error')
    } finally {
      if (seq === redemptionsSeqRef.current) {
        setRedemptionsLoading(false)
      }
    }
  }, [redemptionsPage, redemptionsLimit, showToast])

  useEffect(() => {
    loadCoupons(false)
  }, [loadCoupons])

  useEffect(() => {
    loadRedemptions(false)
  }, [loadRedemptions])

  useEffect(() => {
    fetchCouponEntityOptions().then(setEntityOptions).catch(() => {})
  }, [])

  useEffect(() => {
    loadAnalytics(analyticsFilters)
  }, [loadAnalytics, analyticsFilters])

  const redemptions = useMemo(
    () => (redemptionsLoaded ? liveRedemptions : buildSampleRedemptionsForCoupons(coupons)),
    [redemptionsLoaded, liveRedemptions, coupons]
  )

  const mergedActivities = useMemo(() => {
    const sampleActs = buildSampleActivitiesForCoupons(coupons)
    return [...activityLogs, ...sampleActs]
  }, [activityLogs, coupons])

  const refreshLogs = () => setActivityLogs(getStoredCouponActivityLogs())

  // Filtering & sorting coupons
  const filteredCoupons = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = coupons.filter((c) => {
      if (q) {
        const hit =
          String(c.code || '').toLowerCase().includes(q) ||
          String(c.title || '').toLowerCase().includes(q)
        if (!hit) return false
      }
      if (discountTypeFilter && String(c.discountType || 'PERCENTAGE').toUpperCase() !== discountTypeFilter) {
        return false
      }
      const lifecycle = resolveCouponLifecycleStatus(c)
      if (statusFilter && lifecycle.toLowerCase() !== statusFilter.toLowerCase()) {
        return false
      }
      if (categoryFilter) {
        if (c.categoryScope === 'SELECTED' && Array.isArray(c.selectedCategoryIds)) {
          if (!c.selectedCategoryIds.map(String).includes(String(categoryFilter))) return false
        } else if (c.categoryScope === 'EXCLUDED' && Array.isArray(c.excludedCategoryIds)) {
          if (c.excludedCategoryIds.map(String).includes(String(categoryFilter))) return false
        }
      }
      if (dateStart && c.endDate && c.endDate < dateStart) return false
      if (dateEnd && c.startDate && c.startDate > dateEnd) return false
      return true
    })

    const sorted = [...list].sort((a, b) => {
      let cmp = 0
      if (sortBy === 'code') cmp = String(a.code).localeCompare(String(b.code))
      else if (sortBy === 'title') cmp = String(a.title).localeCompare(String(b.title))
      else if (sortBy === 'discount') cmp = (Number(a.discountValue) || 0) - (Number(b.discountValue) || 0)
      else if (sortBy === 'startDate') cmp = String(a.startDate || '').localeCompare(String(b.startDate || ''))
      else if (sortBy === 'endDate') cmp = String(a.endDate || '').localeCompare(String(b.endDate || ''))
      else if (sortBy === 'usage') cmp = (Number(a.usedCount) || 0) - (Number(b.usedCount) || 0)
      else cmp = (Number(b.srNo) || 0) - (Number(a.srNo) || 0)
      return sortDir === 'asc' ? cmp : -cmp
    })

    return sorted
  }, [coupons, search, discountTypeFilter, statusFilter, categoryFilter, dateStart, dateEnd, sortBy, sortDir])

  const hasLocalFilter = Boolean(
    search.trim() ||
    discountTypeFilter ||
    statusFilter ||
    categoryFilter ||
    dateStart ||
    dateEnd
  )
  const useServerPaging = paginationMeta.hasServerPagination && !hasLocalFilter
  const totalItems = useServerPaging ? paginationMeta.total : filteredCoupons.length
  const totalPages = useServerPaging ? paginationMeta.totalPages : Math.max(1, Math.ceil(totalItems / itemsPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedCoupons = useServerPaging && filteredCoupons.length <= itemsPerPage
    ? filteredCoupons
    : filteredCoupons.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage)

  const handleSortCol = (col) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(col)
      setSortDir('asc')
    }
  }

  const getApplicabilitySummary = (coupon) => {
    const vText =
      coupon.vendorScope === 'SELECTED'
        ? `${coupon.selectedVendorIds?.length || 0} Vendor(s)`
        : 'All Vendors'
    const cText =
      coupon.categoryScope === 'SELECTED'
        ? `${coupon.selectedCategoryIds?.length || 0} Category(s)`
        : coupon.productScope === 'SELECTED'
          ? `${coupon.selectedProductIds?.length || 0} Product(s)`
          : 'All Categories'
    return `${vText} • ${cText}`
  }

  // CRUD handlers
  const handleSaveCoupon = async (form) => {
    setSubmitting(true)
    try {
      const { coupon: savedCoupon, message } = await saveCouponRecord(form, editingCoupon)
      if (savedCoupon) {
        const savedId = String(savedCoupon._id || savedCoupon.id || savedCoupon.code)
        setCoupons((prev) => {
          const exists = prev.some((c) => String(c._id || c.id || c.code) === savedId)
          if (exists) {
            return prev.map((c) => (String(c._id || c.id || c.code) === savedId ? savedCoupon : c))
          }
          return [savedCoupon, ...prev]
        })
        if (viewedCoupon && String(viewedCoupon._id || viewedCoupon.id || viewedCoupon.code) === savedId) {
          setViewedCoupon(savedCoupon)
        }
      }
      showToast?.(message, 'success')
      refreshLogs()
      setEditingCoupon(null)
      setSubView('list')
      await loadCoupons(false)
      loadAnalytics(analyticsFilters)
    } finally {
      setSubmitting(false)
    }
  }

  const handleOpenView = async (coupon) => {
    const reqSeq = ++detailRequestSeqRef.current
    setViewedCoupon(coupon)
    setSubView('details')
    const id = coupon._id || coupon.id
    if (!id || /^coupon-\d+$/i.test(String(id))) return
    setDetailLoading(true)
    try {
      const detail = await fetchCouponDetailById(id)
      if (reqSeq !== detailRequestSeqRef.current) return
      if (detail) setViewedCoupon(detail)
    } catch (err) {
      if (reqSeq === detailRequestSeqRef.current) {
        console.warn('Could not fetch coupon details by ID:', err?.message || err)
      }
    } finally {
      if (reqSeq === detailRequestSeqRef.current) {
        setDetailLoading(false)
      }
    }
  }

  const handleOpenEdit = async (coupon) => {
    const reqSeq = ++detailRequestSeqRef.current
    setEditingCoupon(coupon)
    setSubView('edit')
    const id = coupon._id || coupon.id
    if (!id || /^coupon-\d+$/i.test(String(id))) return
    setEditLoading(true)
    try {
      const detail = await fetchCouponDetailById(id)
      if (reqSeq !== detailRequestSeqRef.current) return
      if (detail) setEditingCoupon(detail)
    } catch (err) {
      if (reqSeq === detailRequestSeqRef.current) {
        console.warn('Could not fetch coupon details for edit:', err?.message || err)
      }
    } finally {
      if (reqSeq === detailRequestSeqRef.current) {
        setEditLoading(false)
      }
    }
  }

  const handleDuplicateCoupon = async (coupon) => {
    const newCode = generateUniqueCouponCode(coupons.map((c) => c.code), 'COPY')
    const cloneForm = {
      ...coupon,
      code: newCode,
      title: `${coupon.title || coupon.code} (Copy)`,
      status: 'Inactive',
      usedCount: 0,
    }
    delete cloneForm._id
    delete cloneForm.id
    delete cloneForm.raw
    try {
      await saveCouponRecord(cloneForm, null)
      refreshLogs()
      showToast?.(`Duplicated as ${newCode}`, 'success')
      await loadCoupons(false)
    } catch (err) {
      showToast?.(err?.response?.data?.message || err?.message || 'Could not duplicate coupon.', 'error')
    }
  }

  const handleToggleStatus = async (coupon) => {
    const id = coupon._id || coupon.id
    if (!id) return
    setTogglingId(id)
    try {
      const res = await toggleCouponActiveStatus(coupon)
      refreshLogs()
      setCoupons((prev) =>
        prev.map((c) =>
          (c._id === id || c.id === id)
            ? { ...c, status: res.status, lifecycleStatus: res.lifecycleStatus }
            : c
        )
      )
      if (viewedCoupon && (viewedCoupon._id === id || viewedCoupon.id === id)) {
        setViewedCoupon((prev) => ({ ...prev, status: res.status, lifecycleStatus: res.lifecycleStatus }))
      }
      showToast?.(res.message, 'success')
    } catch (err) {
      showToast?.(err?.response?.data?.message || err?.message || 'Could not update coupon status.', 'error')
    } finally {
      setTogglingId(null)
    }
  }

  const handleConfirmSingleDelete = async () => {
    if (!deletingCoupon) return
    const id = deletingCoupon._id || deletingCoupon.id
    setIsDeleting(true)
    try {
      const res = await deleteCouponById(id, deletingCoupon.code)
      refreshLogs()
      setCoupons((prev) => prev.filter((c) => String(c._id || c.id) !== String(id)))
      setSelectedIds((prev) => {
        const next = new Set(prev)
        next.delete(String(id))
        return next
      })
      if (viewedCoupon && String(viewedCoupon._id || viewedCoupon.id) === String(id)) {
        setViewedCoupon(null)
        setSubView('list')
      }
      setDeletingCoupon(null)
      showToast?.(res?.message || `Coupon "${deletingCoupon.code}" deleted successfully.`, 'success')
      await loadCoupons(false)
      loadAnalytics(analyticsFilters)
    } catch (err) {
      showToast?.(err?.response?.data?.message || err?.message || 'Failed to delete coupon.', 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleBulkStatus = async (active) => {
    const keys = Array.from(selectedIds)
    if (!keys.length) return
    setBulkBusy(true)
    let ok = 0
    try {
      for (const key of keys) {
        const target = coupons.find((c) => String(c._id || c.id) === key)
        if (!target) continue
        const currentlyActive =
          resolveCouponLifecycleStatus(target) === 'Active' ||
          String(target.status || '').trim().toLowerCase() === 'active'
        if (currentlyActive === active) {
          ok++
          continue
        }
        try {
          await toggleCouponActiveStatus(target, active)
          ok++
        } catch {
          // Continue remaining items
        }
      }
      appendCouponActivityLog({
        action: active ? 'Bulk Activated' : 'Bulk Deactivated',
        couponCode: `${ok} coupons`,
        detail: `${active ? 'Activated' : 'Deactivated'} ${ok} selected coupons.`,
        tone: active ? 'success' : 'warning',
      })
      refreshLogs()
      await loadCoupons(false)
      showToast?.(`${ok} coupon${ok === 1 ? '' : 's'} ${active ? 'activated' : 'deactivated'}.`, 'success')
    } finally {
      setBulkBusy(false)
    }
  }

  const handleBulkDelete = async () => {
    const keys = Array.from(selectedIds)
    if (!keys.length) return
    setBulkBusy(true)
    let ok = 0
    let failed = 0
    const removed = new Set()
    try {
      for (const key of keys) {
        const target = coupons.find((c) => String(c._id || c.id) === key)
        try {
          await deleteCouponById(target?._id || target?.id || key, target?.code)
          removed.add(key)
          ok++
        } catch {
          failed++
        }
      }
      if (removed.size > 0) {
        setCoupons((prev) => prev.filter((c) => !removed.has(String(c._id || c.id))))
        setSelectedIds(new Set())
        refreshLogs()
        showToast?.(`${ok} coupon${ok === 1 ? '' : 's'} deleted.`, 'success')
        await loadCoupons(false)
      }
      if (failed > 0) {
        showToast?.(`${failed} coupon${failed === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkBusy(false)
    }
  }

  const handleExportCoupons = () => {
    exportRowsToCsv(
      'marketplace-coupons.csv',
      ['Sr.No.', 'Code', 'Title', 'Discount Type', 'Discount Value', 'Applicability', 'Start Date', 'End Date', 'Usage', 'Status'],
      filteredCoupons.map((c, idx) => [
        idx + 1,
        c.code,
        c.title,
        getDiscountTypeLabel(c.discountType),
        formatDiscountSummary(c),
        getApplicabilitySummary(c),
        c.startDate || '',
        c.endDate || '',
        `${c.usedCount || 0}/${c.totalUsageLimit || 'Unlimited'}`,
        resolveCouponLifecycleStatus(c),
      ])
    )
    showToast?.('Coupons exported to CSV.', 'success')
  }

  // Full-page Create / Edit Coupon Page
  if (subView === 'create' || subView === 'edit') {
    return (
      <>
        <CouponFormPage
          key={subView === 'edit' ? String(editingCoupon?._id || editingCoupon?.id || 'edit') : 'create'}
          editingCoupon={subView === 'edit' ? editingCoupon : null}
          existingCoupons={coupons}
          entityOptions={entityOptions}
          submitting={submitting}
          loadingDetail={subView === 'edit' && editLoading}
          onSave={handleSaveCoupon}
          onPreview={(previewDraft) => setPreviewCoupon(previewDraft)}
          onCancel={() => {
            setEditingCoupon(null)
            setSubView('list')
          }}
          showToast={showToast}
        />
        {previewCoupon && (
          <CouponPreviewModal coupon={previewCoupon} onClose={() => setPreviewCoupon(null)} />
        )}
      </>
    )
  }

  // Full-page Coupon Details (7 Tabs)
  if (subView === 'details' && viewedCoupon) {
    return (
      <>
        <CouponDetailsPage
          coupon={viewedCoupon}
          loading={detailLoading}
          entityOptions={entityOptions}
          redemptions={redemptions}
          activityLogs={mergedActivities}
          toggling={togglingId === (viewedCoupon._id || viewedCoupon.id)}
          onBack={() => {
            setViewedCoupon(null)
            setSubView('list')
          }}
          onEdit={(c) => handleOpenEdit(c)}
          onDuplicate={(c) => handleDuplicateCoupon(c)}
          onPreview={(c) => setPreviewCoupon(c)}
          onToggleStatus={(c) => handleToggleStatus(c)}
          onDelete={(c) => setDeletingCoupon(c)}
        />
        {previewCoupon && (
          <CouponPreviewModal coupon={previewCoupon} onClose={() => setPreviewCoupon(null)} />
        )}
        {deletingCoupon && (
          <div className="modal-overlay" onClick={() => !isDeleting && setDeletingCoupon(null)}>
            <div className="offer-delete-modal-box" onClick={(e) => e.stopPropagation()}>
              <div className="offer-modal-header-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span className="offer-delete-header-icon"><Trash2 size={17} /></span>
                  <h2>Delete Coupon</h2>
                </div>
                <button
                  type="button"
                  className="offer-modal-circle-close"
                  onClick={() => !isDeleting && setDeletingCoupon(null)}
                >
                  <X size={18} />
                </button>
              </div>
              <div className="offer-delete-modal-body">
                <p className="delete-modal-question">
                  Are you sure you want to delete{' '}
                  <strong style={{ color: 'var(--primary-dark)' }}>&ldquo;{deletingCoupon.code}&rdquo;</strong>?
                </p>
                <p className="offer-delete-modal-subtext">This action cannot be undone.</p>
                <div className="delete-modal-actions">
                  <button type="button" className="delete-btn-cancel" disabled={isDeleting} onClick={() => setDeletingCoupon(null)}>Cancel</button>
                  <button type="button" className="delete-btn-confirm" disabled={isDeleting} onClick={handleConfirmSingleDelete}>
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    )
  }

  return (
    <div className="cm-workspace">
      {/* Coupon Sub-Navigation Bar */}
      <div className="cm-nav-bar">
        <div className="cm-nav-tabs">
          {[
            { id: 'list', label: 'All Coupons', icon: List },
            { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'redemptions', label: 'Redemption History', icon: History },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                type="button"
                className={`cm-nav-tab ${subView === tab.id ? 'active' : ''}`}
                onClick={() => setSubView(tab.id)}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          className="cm-btn-primary"
          onClick={() => {
            setEditingCoupon(null)
            setSubView('create')
          }}
        >
          <Plus size={16} />
          <span>Create Coupon</span>
        </button>
      </div>

      {/* Sub-view: Dashboard or Analytics */}
      {(subView === 'dashboard' || subView === 'analytics') && (
        <CouponDashboardAnalytics
          mode={subView}
          coupons={coupons}
          redemptions={redemptions}
          activities={mergedActivities}
          analyticsData={analyticsData}
          analyticsLoading={analyticsLoading}
          analyticsError={analyticsError}
          datePreset={analyticsFilters.datePreset}
          customStart={analyticsFilters.startDate}
          customEnd={analyticsFilters.endDate}
          onDateFilterChange={(next) => setAnalyticsFilters((prev) => ({ ...prev, ...next }))}
          onRefreshAnalytics={() => loadAnalytics(analyticsFilters)}
          onViewCoupon={(c) => handleOpenView(c)}
          onCreateCoupon={() => {
            setEditingCoupon(null)
            setSubView('create')
          }}
        />
      )}

      {/* Sub-view: Redemption History */}
      {subView === 'redemptions' && (
        <CouponRedemptionHistory
          redemptions={redemptions}
          coupons={coupons}
          loading={redemptionsLoading}
          error={redemptionsError}
          hasLiveRedemptions={redemptionsLoaded}
          pagination={redemptionsPagination}
          currentPage={redemptionsPage}
          itemsPerPage={redemptionsLimit}
          onPageChange={setRedemptionsPage}
          onItemsPerPageChange={(next) => {
            setRedemptionsLimit(next)
            setRedemptionsPage(1)
          }}
          onRefresh={() => loadRedemptions(true)}
        />
      )}

      {/* Sub-view: Coupon Listing Table */}
      {subView === 'list' && (
        <div className="cm-info-card">
          {/* Filters & Actions Toolbar */}
          <div className="cm-filters-toolbar">
            <div className="table-search-wrapper" style={{ width: '250px' }}>
              <Search />
              <input
                type="text"
                placeholder="Search by code or title..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1) }}
              />
            </div>

            <div className="cm-filter-controls-row">
              <select
                className="status-select"
                value={discountTypeFilter}
                onChange={(e) => { setDiscountTypeFilter(e.target.value); setCurrentPage(1) }}
              >
                <option value="">All Discount Types</option>
                {DISCOUNT_TYPES.map((dt) => (
                  <option key={dt.value} value={dt.value}>{dt.label}</option>
                ))}
              </select>

              <select
                className="status-select"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1) }}
              >
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Expired">Expired</option>
                <option value="Inactive">Inactive</option>
                <option value="Draft">Draft</option>
              </select>

              <select
                className="status-select"
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1) }}
              >
                <option value="">All Categories</option>
                {entityOptions.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>

              <input
                type="date"
                className="cm-date-mini"
                aria-label="Filter start date"
                value={dateStart}
                onChange={(e) => { setDateStart(e.target.value); setCurrentPage(1) }}
              />
              <input
                type="date"
                className="cm-date-mini"
                aria-label="Filter end date"
                value={dateEnd}
                onChange={(e) => { setDateEnd(e.target.value); setCurrentPage(1) }}
              />

              <button type="button" className="cm-btn-outline" onClick={handleExportCoupons}>
                <Download size={14} /> Export CSV
              </button>

              <button
                type="button"
                className="cm-btn-outline"
                disabled={loading}
                onClick={() => loadCoupons(true)}
                title="Refresh coupon list"
              >
                <RotateCw size={14} className={loading ? 'btn-spinner' : ''} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {fetchError && (
            <div className="cm-error-banner" style={{ marginBottom: '12px' }}>
              <span>{fetchError}</span>
            </div>
          )}

          {/* Bulk Actions Bar */}
          <BulkDeleteBar
            selectedCount={selectedIds.size}
            itemLabel="coupon"
            pluralLabel="coupons"
            loading={bulkBusy}
            onDeleteConfirm={handleBulkDelete}
            onClear={() => setSelectedIds(new Set())}
            extraActions={
              <>
                <button
                  type="button"
                  className="table-bulk-btn"
                  disabled={bulkBusy}
                  onClick={() => handleBulkStatus(true)}
                >
                  <CheckCircle2 size={14} /> Activate
                </button>
                <button
                  type="button"
                  className="table-bulk-btn"
                  disabled={bulkBusy}
                  onClick={() => handleBulkStatus(false)}
                >
                  <PowerOff size={14} /> Deactivate
                </button>
              </>
            }
          />

          {/* 12-Column Coupon Listing Table */}
          <div className="admins-table-wrapper">
            <table className="admins-table cm-coupons-table">
              <thead>
                <tr>
                  <th style={{ width: '44px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label="Select all coupons on this page"
                      checked={paginatedCoupons.length > 0 && paginatedCoupons.every((c) => selectedIds.has(String(c._id || c.id)))}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setSelectedIds((prev) => {
                          const next = new Set(prev)
                          paginatedCoupons.forEach((c) => {
                            const key = String(c._id || c.id || '')
                            if (!key) return
                            if (checked) next.add(key)
                            else next.delete(key)
                          })
                          return next
                        })
                      }}
                    />
                  </th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Sr.No.</th>
                  <th className="cm-sortable" onClick={() => handleSortCol('code')}>
                    Coupon Code <ArrowUpDown size={12} />
                  </th>
                  <th className="cm-sortable" onClick={() => handleSortCol('title')}>
                    Coupon Title <ArrowUpDown size={12} />
                  </th>
                  <th>Discount Type</th>
                  <th className="cm-sortable" onClick={() => handleSortCol('discount')}>
                    Discount Value <ArrowUpDown size={12} />
                  </th>
                  <th>Applicable Scope</th>
                  <th className="cm-sortable" onClick={() => handleSortCol('startDate')}>
                    Start Date <ArrowUpDown size={12} />
                  </th>
                  <th className="cm-sortable" onClick={() => handleSortCol('endDate')}>
                    End Date <ArrowUpDown size={12} />
                  </th>
                  <th className="cm-sortable" onClick={() => handleSortCol('usage')}>
                    Usage <ArrowUpDown size={12} />
                  </th>
                  <th>Status</th>
                  <th style={{ width: '175px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="12" style={{ textAlign: 'center', padding: '44px', color: 'var(--text-muted)' }}>
                      <Loader2 className="btn-spinner" size={20} style={{ color: 'var(--primary-color)', marginRight: '8px', verticalAlign: 'middle' }} />
                      Loading coupons...
                    </td>
                  </tr>
                ) : paginatedCoupons.length === 0 ? (
                  <tr>
                    <td colSpan="12" style={{ textAlign: 'center', padding: '44px', color: 'var(--text-muted)' }}>
                      No coupons found matching your criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedCoupons.map((c, idx) => {
                    const rowKey = String(c._id || c.id || '')
                    const lifecycle = resolveCouponLifecycleStatus(c)
                    const totalCap = c.totalUsageLimit ? Number(c.totalUsageLimit) : '∞'
                    return (
                      <tr key={rowKey || idx}>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            className="table-bulk-checkbox"
                            aria-label={`Select coupon ${c.code}`}
                            checked={selectedIds.has(rowKey)}
                            onChange={() => {
                              setSelectedIds((prev) => {
                                const next = new Set(prev)
                                if (next.has(rowKey)) next.delete(rowKey)
                                else next.add(rowKey)
                                return next
                              })
                            }}
                          />
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: 500 }}>
                          {(safePage - 1) * itemsPerPage + idx + 1}
                        </td>
                        <td>
                          <button type="button" className="cm-code-chip-btn" onClick={() => handleOpenView(c)}>
                            {c.code}
                          </button>
                        </td>
                        <td style={{ fontWeight: 600 }}>{c.title}</td>
                        <td>{getDiscountTypeLabel(c.discountType)}</td>
                        <td style={{ fontWeight: 700, color: 'var(--primary-dark)' }}>
                          {formatDiscountSummary(c)}
                        </td>
                        <td style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {getApplicabilitySummary(c)}
                        </td>
                        <td>{c.startDate || '—'}</td>
                        <td>{c.endDate || '—'}</td>
                        <td style={{ fontWeight: 600 }}>
                          {c.usedCount || 0} / {totalCap}
                        </td>
                        <td>
                          <span className={`cm-lifecycle-badge ${lifecycle.toLowerCase()}`}>
                            {lifecycle}
                          </span>
                        </td>
                        <td>
                          <div className="offers-actions-row">
                            <button
                              type="button"
                              className="offer-action-btn view"
                              title="View Details"
                              aria-label={`View ${c.code}`}
                              onClick={() => handleOpenView(c)}
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              className="offer-action-btn edit"
                              title="Edit Coupon"
                              aria-label={`Edit ${c.code}`}
                              onClick={() => handleOpenEdit(c)}
                            >
                              <Edit size={15} />
                            </button>
                            <button
                              type="button"
                              className="offer-action-btn"
                              title="Duplicate Coupon"
                              aria-label={`Duplicate ${c.code}`}
                              onClick={() => handleDuplicateCoupon(c)}
                            >
                              <Copy size={15} />
                            </button>
                            <button
                              type="button"
                              className="offer-action-btn"
                              title={lifecycle === 'Active' ? 'Deactivate' : 'Activate'}
                              aria-label={`Toggle status for ${c.code}`}
                              disabled={togglingId === rowKey}
                              onClick={() => handleToggleStatus(c)}
                            >
                              <Power size={15} color={lifecycle === 'Active' ? 'var(--primary-color)' : '#94a3b8'} />
                            </button>
                            <button
                              type="button"
                              className="offer-action-btn delete"
                              title="Delete Coupon"
                              aria-label={`Delete ${c.code}`}
                              onClick={() => setDeletingCoupon(c)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={totalItems}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(nextLimit) => {
              setItemsPerPage(nextLimit)
              setCurrentPage(1)
            }}
            loading={loading}
            itemLabel="Coupons"
            extraText={selectedIds.size > 0 ? `${selectedIds.size} selected` : ''}
          />
        </div>
      )}

      {previewCoupon && (
        <CouponPreviewModal coupon={previewCoupon} onClose={() => setPreviewCoupon(null)} />
      )}

      {/* Delete Confirmation Modal */}
      {deletingCoupon && (
        <div className="modal-overlay" onClick={() => !isDeleting && setDeletingCoupon(null)}>
          <div className="offer-delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="offer-modal-header-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="offer-delete-header-icon"><Trash2 size={17} /></span>
                <h2>Delete Coupon</h2>
              </div>
              <button
                type="button"
                className="offer-modal-circle-close"
                disabled={isDeleting}
                onClick={() => setDeletingCoupon(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="offer-delete-modal-body">
              <p className="delete-modal-question">
                Are you sure you want to delete{' '}
                <strong style={{ color: 'var(--primary-dark)' }}>&ldquo;{deletingCoupon.code}&rdquo;</strong>?
              </p>
              <p className="offer-delete-modal-subtext">This action cannot be undone.</p>
              <div className="delete-modal-actions">
                <button type="button" className="delete-btn-cancel" disabled={isDeleting} onClick={() => setDeletingCoupon(null)}>
                  Cancel
                </button>
                <button type="button" className="delete-btn-confirm" disabled={isDeleting} onClick={handleConfirmSingleDelete}>
                  {isDeleting ? 'Deleting...' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CouponManagementWorkspace
