import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  Briefcase,
  Plus,
  RotateCw,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  Edit2,
  Trash2,
  Eye,
  Check,
  LayoutGrid,
  List,
  ShieldCheck,
  Percent,
  DollarSign,
  Award
} from 'lucide-react'
import {
  createVendorBusinessPlan,
  getAllVendorBusinessPlans,
  updateVendorBusinessPlan,
  deleteVendorBusinessPlan,
  updateVendorBusinessPlanStatus
} from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './BusinessPlansManagement.css'

const QUICK_FEATURE_PRESETS = [
  'Unlimited listings',
  'Low 5% commission',
  'Advanced analytics dashboard',
  '5-day payout cycle',
  '24x7 vendor support',
  '45% off delivery charges',
  'Priority product placement',
  'Dedicated account manager',
  'Verified vendor badge',
  '₹500 Free Ads Credit'
]

const STORAGE_KEY = 'zyvora_vendor_business_plans'
const VENDOR_PANEL_CACHE_KEY = 'zyvora_vendor_business_plans_cache'
const BECOME_VENDOR_PLANS = []

const DEFAULT_FORM_STATE = {
  planKey: 'STARTER',
  name: '',
  billingCycle: 'MONTHLY',
  price: 299,
  currency: 'INR',
  durationDays: 30,
  registrationCharges: 0,
  commissionPercent: 10,
  payoutCycleDays: 7,
  deliveryDiscountPercent: 20,
  adsCredit: 0,
  premiumBadge: false,
  analyticsDashboard: true,
  unlimitedListings: false,
  priorityPlacement: false,
  dedicatedAccountManager: false,
  vendorSupport: '24x7 vendor support',
  description: '',
  features: [
    'Unlimited product listings',
    'Low commission rate',
    'Analytics dashboard',
    'Regular payout cycle',
    '24x7 vendor support'
  ],
  isActive: true
}

export default function BusinessPlansManagement({ onNavigate }) {
  const [plans, setPlans] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(VENDOR_PANEL_CACHE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Remove old mock plan like 'Standard Growth Plan'
          const cleaned = parsed.filter(p => p.name !== 'Standard Growth Plan' && p._id !== '6adf717761a7bc89ec6ade41')
          if (cleaned.length > 0) {
            const map = new Map()
            BECOME_VENDOR_PLANS.forEach(p => map.set(p._id || p.name, p))
            cleaned.forEach(p => map.set(p._id || p.name, p))
            const merged = Array.from(map.values())
            localStorage.setItem(STORAGE_KEY, JSON.stringify(merged))
            localStorage.setItem(VENDOR_PANEL_CACHE_KEY, JSON.stringify(merged))
            return merged
          }
        }
      }
    } catch (e) {
      console.warn('Could not read cached business plans:', e)
    }
    return BECOME_VENDOR_PLANS
  })
  const [summary, setSummary] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const fetchRequestRef = useRef(0)
  const [searchQuery, setSearchQuery] = useState('')
  const [cycleFilter, setCycleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'table'

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [editingPlan, setEditingPlan] = useState(null)
  const [viewingPlan, setViewingPlan] = useState(null)
  const [deletingPlan, setDeletingPlan] = useState(null)
  const [quickEditPlan, setQuickEditPlan] = useState(null)
  const [quickPrice, setQuickPrice] = useState('')
  const [quickRegCharges, setQuickRegCharges] = useState('')
  const [quickSubmitting, setQuickSubmitting] = useState(false)

  // Form State
  const [formData, setFormData] = useState(DEFAULT_FORM_STATE)
  const [newFeatureInput, setNewFeatureInput] = useState('')
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  // Toast Banner
  const [alertBanner, setAlertBanner] = useState(null)

  const showAlert = useCallback((message, type = 'success') => {
    setAlertBanner({ message, type })
    setTimeout(() => {
      setAlertBanner(prev => (prev?.message === message ? null : prev))
    }, 4500)
  }, [])

  const fetchPlans = useCallback(async (isManualRefresh = false, requestedPage = currentPage) => {
    const requestId = ++fetchRequestRef.current
    setLoading(true)
    if (isManualRefresh) setRefreshing(true)
    setFetchError('')
    try {
      const response = await getAllVendorBusinessPlans({
        page: requestedPage,
        limit: Math.min(itemsPerPage, 100),
        search: searchQuery,
        billingCycle: cycleFilter === 'ALL' ? '' : cycleFilter,
        status: statusFilter === 'ALL' ? '' : statusFilter
      })

      const plansList = Array.isArray(response?.data)
        ? response.data
        : (Array.isArray(response?.data?.plans)
            ? response.data.plans
            : (Array.isArray(response?.plans) ? response.plans : null))
      const summaryObj = (response?.summary && typeof response.summary === 'object')
        ? response.summary
        : (response?.data?.summary && typeof response.data.summary === 'object' ? response.data.summary : null)
      const paginationObj = (response?.pagination && typeof response.pagination === 'object')
        ? response.pagination
        : (response?.data?.pagination && typeof response.data.pagination === 'object' ? response.data.pagination : null)

      if (!Array.isArray(plansList)) {
        throw new Error('The Vendor Business Plans API returned an unexpected response.')
      }

      if (!searchQuery && cycleFilter === 'ALL' && statusFilter === 'ALL') {
        setSummary(response.summary)
      }

      if (requestId !== fetchRequestRef.current) return

      setSummary(summaryObj)
      setPlans(plansList)
      setPagination(paginationObj || { page: requestedPage, limit: itemsPerPage, total: plansList.length, totalPages: 1 })
      if (isManualRefresh) showAlert('Business plans reloaded from live server.', 'success')
    } catch (err) {
      if (requestId !== fetchRequestRef.current) return
      console.error('Failed to fetch vendor business plans:', err)
      setPlans([])
      setPagination({ page: requestedPage, limit: itemsPerPage, total: 0, totalPages: 0 })
      setFetchError(err?.response?.data?.message || err?.message || 'Failed to load vendor business plans.')
    } finally {
      if (requestId === fetchRequestRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [currentPage, cycleFilter, itemsPerPage, searchQuery, showAlert, statusFilter])

  useEffect(() => {
    fetchPlans()
  }, [fetchPlans])

  // Clear selection when navigating pages
  useEffect(() => {
    setSelectedPlanIds(new Set())
  }, [currentPage])

  const filteredPlans = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return plans.filter(plan => {
      const featureText = Array.isArray(plan.features) ? plan.features.join(' ') : ''
      const matchesSearch = !query || [plan.name, plan.planKey, featureText]
        .some(value => String(value || '').toLowerCase().includes(query))
      const matchesCycle = cycleFilter === 'ALL' ||
        String(plan.billingCycle || '').toUpperCase() === cycleFilter
      const planIsActive = typeof plan.isActive === 'boolean'
        ? plan.isActive
        : String(plan.status || '').toUpperCase() === 'ACTIVE'
      const matchesStatus = statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' ? planIsActive : !planIsActive)
      return matchesSearch && matchesCycle && matchesStatus
    })
  }, [plans, searchQuery, cycleFilter, statusFilter])

  const avgCommissionRate = summary?.avgCommissionRate
  const avgCommissionDisplay = avgCommissionRate == null
    ? '—'
    : `${avgCommissionRate}${String(avgCommissionRate).includes('%') ? '' : '%'}`
  const topTierPlan = summary?.topTierPlan
  const topTierDisplay = topTierPlan
    ? `${topTierPlan.name} · ₹${topTierPlan.price} / ${String(topTierPlan.billingCycle || '').toLowerCase()}`
    : '—'

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingPlan(null)
    setFormData({
      ...DEFAULT_FORM_STATE,
      planKey: 'STARTER',
      name: '',
      billingCycle: 'MONTHLY',
      price: 299,
      durationDays: 30,
      features: [...DEFAULT_FORM_STATE.features]
    })
    setNewFeatureInput('')
    setFormError('')
    setIsCreateModalOpen(true)
  }

  // Open Edit Modal
  const handleOpenEditModal = (plan) => {
    setEditingPlan(plan)
    setFormData({
      planKey: plan.planKey || 'STARTER',
      name: plan.name || '',
      billingCycle: plan.billingCycle || 'MONTHLY',
      price: plan.price ?? '',
      currency: plan.currency || 'INR',
      durationDays: plan.durationDays ?? '',
      registrationCharges: plan.registrationCharges ?? '',
      commissionPercent: plan.commissionPercent ?? '',
      payoutCycleDays: plan.payoutCycleDays ?? '',
      deliveryDiscountPercent: plan.deliveryDiscountPercent ?? '',
      adsCredit: plan.adsCredit ?? 0,
      premiumBadge: Boolean(plan.premiumBadge),
      analyticsDashboard: Boolean(plan.analyticsDashboard),
      unlimitedListings: Boolean(plan.unlimitedListings),
      priorityPlacement: Boolean(plan.priorityPlacement),
      dedicatedAccountManager: Boolean(plan.dedicatedAccountManager),
      vendorSupport: plan.vendorSupport ?? '',
      description: plan.description || '',
      features: Array.isArray(plan.features) ? [...plan.features] : [],
      isActive: plan.isActive !== undefined ? Boolean(plan.isActive) : true
    })
    setNewFeatureInput('')
    setFormError('')
    setIsCreateModalOpen(true)
  }

  // Open Quick Price Update Modal (PUT /api/super-admin/vendor-business-plans/:id)
  const handleOpenQuickPriceModal = (plan) => {
    setQuickEditPlan(plan)
    setQuickPrice(plan.price ?? '')
    setQuickRegCharges(plan.registrationCharges ?? '')
  }

  // Handle Quick Price & Registration Charges PUT update
  const handleQuickPriceUpdate = async (e) => {
    e.preventDefault()
    if (!quickEditPlan) return
    setQuickSubmitting(true)

    const id = quickEditPlan._id || quickEditPlan.id
    const payload = {
      price: Number(quickPrice),
      registrationCharges: Number(quickRegCharges)
    }

    try {
      await updateVendorBusinessPlan(id, payload)
      showAlert('Vendor business plan updated successfully.', 'success')
      setQuickEditPlan(null)
      await fetchPlans()
    } catch (err) {
      showAlert('Failed to update plan: ' + (err?.response?.data?.message || err?.message), 'error')
    } finally {
      setQuickSubmitting(false)
    }
  }

  // Add Feature Tag
  const handleAddFeature = (textToAdd) => {
    const text = (typeof textToAdd === 'string' ? textToAdd : newFeatureInput).trim()
    if (!text) return
    if (!formData.features.includes(text)) {
      setFormData(prev => ({
        ...prev,
        features: [...prev.features, text]
      }))
    }
    setNewFeatureInput('')
  }

  // Remove Feature Tag
  const handleRemoveFeature = (indexToRemove) => {
    setFormData(prev => ({
      ...prev,
      features: prev.features.filter((_, idx) => idx !== indexToRemove)
    }))
  }

  // Toggle boolean fields
  const handleToggleSwitch = (field) => {
    setFormData(prev => ({
      ...prev,
      [field]: !prev[field]
    }))
  }

  // Submit Create or Edit Form
  const handleSubmitForm = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!formData.name.trim()) {
      setFormError('Plan Name is required.')
      return
    }
    if (formData.price < 0) {
      setFormError('Price cannot be negative.')
      return
    }

    setFormSubmitting(true)

    // Ensure planKey is strictly one of STARTER, PREMIUM, ENTERPRISE
    let validPlanKey = (formData.planKey || 'STARTER').trim().toUpperCase()
    if (!['STARTER', 'PREMIUM', 'ENTERPRISE'].includes(validPlanKey)) {
      if (validPlanKey.includes('START') || validPlanKey.includes('BASIC') || validPlanKey.includes('FREE')) validPlanKey = 'STARTER'
      else if (validPlanKey.includes('ENTERPRISE') || validPlanKey.includes('PRO') || validPlanKey.includes('BUSINESS')) validPlanKey = 'ENTERPRISE'
      else validPlanKey = 'PREMIUM'
    }

    // Ensure billingCycle is strictly MONTHLY or YEARLY
    let validBillingCycle = (formData.billingCycle || 'MONTHLY').trim().toUpperCase()
    if (!['MONTHLY', 'YEARLY'].includes(validBillingCycle)) {
      validBillingCycle = validBillingCycle.includes('YEAR') ? 'YEARLY' : 'MONTHLY'
    }

    const payload = {
      planKey: validPlanKey,
      name: formData.name.trim(),
      billingCycle: validBillingCycle,
      price: Number(formData.price) || 0,
      currency: formData.currency || 'INR',
      durationDays: Number(formData.durationDays) || (validBillingCycle === 'YEARLY' ? 365 : 30),
      registrationCharges: Number(formData.registrationCharges) || 0,
      commissionPercent: formData.commissionPercent !== '' && formData.commissionPercent !== null && formData.commissionPercent !== undefined && !isNaN(Number(formData.commissionPercent)) ? Number(formData.commissionPercent) : 5,
      payoutCycleDays: formData.payoutCycleDays !== '' && formData.payoutCycleDays !== null && formData.payoutCycleDays !== undefined && !isNaN(Number(formData.payoutCycleDays)) ? Number(formData.payoutCycleDays) : 5,
      deliveryDiscountPercent: Number(formData.deliveryDiscountPercent) || 0,
      adsCredit: Number(formData.adsCredit) || 0,
      premiumBadge: Boolean(formData.premiumBadge),
      analyticsDashboard: Boolean(formData.analyticsDashboard),
      unlimitedListings: Boolean(formData.unlimitedListings),
      priorityPlacement: Boolean(formData.priorityPlacement),
      dedicatedAccountManager: Boolean(formData.dedicatedAccountManager),
      vendorSupport: formData.vendorSupport.trim() || '24x7 vendor support',
      description: formData.description.trim(),
      features: formData.features,
      isActive: Boolean(formData.isActive)
    }

    let optimisticPlanId = null
    let editingPlanIndex = -1
    try {
      if (editingPlan) {
        // UPDATE Existing Plan
        const planId = editingPlan._id || editingPlan.id
        editingPlanIndex = plans.findIndex(plan => String(plan._id || plan.id) === String(planId))
        const optimisticPlan = { ...editingPlan, ...payload, updatedAt: new Date().toISOString() }
        setPlans(prev => prev.map(plan => String(plan._id || plan.id) === String(planId) ? optimisticPlan : plan))

        const res = await updateVendorBusinessPlan(planId, payload)
        const updatedRecord = res?.data && typeof res.data === 'object'
          ? (Array.isArray(res.data) ? res.data[0] : res.data)
          : (res?.plan && typeof res.plan === 'object' ? res.plan : null)
        const finalPlan = { ...optimisticPlan, ...(updatedRecord || {}) }
        setPlans(prev => prev.map(plan => String(plan._id || plan.id) === String(planId) ? finalPlan : plan))
        showAlert('Vendor business plan updated successfully and synced with live database.', 'success')
      } else {
        optimisticPlanId = `pending_plan_${Date.now()}`
        const optimisticPlan = { _id: optimisticPlanId, ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
        setPlans(prev => [optimisticPlan, ...prev])
        const res = await createVendorBusinessPlan(payload)
        let createdRecord = null
        if (res?.data && typeof res.data === 'object') {
          createdRecord = Array.isArray(res.data) ? res.data[0] : res.data
        } else if (res?.plan && typeof res.plan === 'object') {
          createdRecord = res.plan
        }

        const newPlan = {
          _id: createdRecord?._id || createdRecord?.id || `plan_${Date.now()}`,
          ...payload,
          ...(createdRecord || {}),
          createdAt: createdRecord?.createdAt || new Date().toISOString(),
          updatedAt: createdRecord?.updatedAt || new Date().toISOString()
        }

        setPlans(prev => [newPlan, ...prev.filter(p => (p._id || p.id) !== optimisticPlanId && (p._id || p.id) !== (newPlan._id || newPlan.id))])
        showAlert(`Business Plan "${newPlan.name}" created successfully and live on customer website.`, 'success')
      }

      setIsCreateModalOpen(false)
      await fetchPlans()
    } catch (err) {
      if (optimisticPlanId) {
        setPlans(prev => prev.filter(p => (p._id || p.id) !== optimisticPlanId))
      } else if (editingPlan) {
        setPlans(prev => prev.map((p, index) => (index === editingPlanIndex ? editingPlan : p)))
      }
      console.error('Plan save error:', err)
      const errorMsg = err.response?.data?.message || err.message || 'Failed to save business plan.'
      setFormError(errorMsg)
      showAlert(errorMsg, 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  // Toggle Active/Inactive (PATCH /api/super-admin/vendor-business-plans/:id/status)
  const handleToggleStatus = async (plan) => {
    const newStatus = !plan.isActive
    const id = plan._id || plan.id
    if (!id) return
    try {
      await updateVendorBusinessPlanStatus(id, newStatus)
      await fetchPlans()
      showAlert(
        newStatus ? 'Vendor business plan activated successfully.' : 'Vendor business plan deactivated successfully.',
        'success'
      )
    } catch (err) {
      showAlert('Could not update status: ' + (err?.response?.data?.message || err?.message), 'error')
    }
  }

  const [selectedPlanIds, setSelectedPlanIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  // Delete Plan
  const handleDeletePlanConfirm = async () => {
    if (!deletingPlan) return
    const idToDelete = deletingPlan._id || deletingPlan.id
    if (!idToDelete) return
    try {
      await deleteVendorBusinessPlan(idToDelete)
      setSelectedPlanIds(prev => {
        const next = new Set(prev)
        next.delete(String(idToDelete))
        return next
      })
      await fetchPlans()
      showAlert(`Business Plan "${deletingPlan.name}" deleted.`, 'success')
      setDeletingPlan(null)
    } catch (err) {
      showAlert('Could not delete plan: ' + (err?.response?.data?.message || err?.message), 'error')
    }
  }

  const handleBulkDeletePlans = async () => {
    const ids = Array.from(selectedPlanIds)
    if (!ids.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      for (const id of ids) {
        try {
          await deleteVendorBusinessPlan(id)
          successCount++
        } catch {
          failCount++
        }
      }
      if (successCount > 0) {
        setSelectedPlanIds(new Set())
        await fetchPlans()
        showAlert(`${successCount} business plan${successCount === 1 ? '' : 's'} deleted.`, 'success')
      }
      if (failCount > 0) {
        showAlert(`${failCount} business plan${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  return (
    <div className="business-plans-view">
      {/* Top Header */}
      <div className="business-plans-header">
        <div>
          <h1>Vendor Business Plans</h1>
          <p>Configure subscription plans, commission rates, and feature benefits for platform vendors.</p>
        </div>
        <div className="header-action-buttons">
          <button
            className={`btn-refresh ${refreshing ? 'spinning' : ''}`}
            onClick={() => fetchPlans(true)}
            title="Refresh from server"
            disabled={refreshing}
          >
            <RotateCw size={17} />
          </button>
          <button className="btn-primary-create" onClick={handleOpenCreateModal}>
            <Plus size={18} />
            Create Business Plan
          </button>
        </div>
      </div>

      {/* Alert Banner */}
      {alertBanner && (
        <div className={`plan-alert-banner ${alertBanner.type}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {alertBanner.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            <span>{alertBanner.message}</span>
          </div>
          <button
            onClick={() => setAlertBanner(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {fetchError && (
        <div className="plan-alert-banner error">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={18} />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchPlans(true)}
            disabled={loading}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: loading ? 'wait' : 'pointer', fontWeight: 700 }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="plans-stats-grid" style={{ display: loading ? 'none' : undefined }}>
        <div className="plans-stat-card">
          <div className="stat-icon-box">
            <Briefcase size={22} />
          </div>
          <div className="stat-info-box">
            <div className="stat-number">{summary?.totalPlans ?? '—'}</div>
            <div className="stat-text">Total Business Plans</div>
          </div>
        </div>

        <div className="plans-stat-card">
          <div className="stat-icon-box">
            <ShieldCheck size={22} />
          </div>
          <div className="stat-info-box">
            <div className="stat-number">{summary?.activePlans ?? '—'}</div>
            <div className="stat-text">Active Plans</div>
          </div>
        </div>

        <div className="plans-stat-card">
          <div className="stat-icon-box">
            <Percent size={22} />
          </div>
          <div className="stat-info-box">
            <div className="stat-number">{avgCommissionDisplay}</div>
            <div className="stat-text">Avg Commission Rate</div>
          </div>
        </div>

        <div className="plans-stat-card">
          <div className="stat-icon-box">
            <Award size={22} />
          </div>
          <div className="stat-info-box">
            <div className="stat-number" style={{ fontSize: '15px', fontWeight: '700' }}>
              {topTierDisplay}
            </div>
            <div className="stat-text">Top Tier Offering</div>
          </div>
        </div>
      </div>

      {/* Filter and Control Bar */}
      <div className="plans-filter-card" style={{ display: loading ? 'none' : undefined }}>
        <div className="filter-left-group">
          <div className="plans-search-wrapper">
            <Search className="plans-search-icon" size={17} />
            <input
              type="text"
              placeholder="Search plan name, key, or features..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>

          <select
            className="plans-select-filter"
            value={cycleFilter}
            onChange={(e) => {
              setCycleFilter(e.target.value)
              setCurrentPage(1)
            }}
          >
            <option value="ALL">All Billing Cycles</option>
            <option value="YEARLY">Yearly</option>
            <option value="MONTHLY">Monthly</option>
           
          </select>

          <select
            className="plans-select-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setCurrentPage(1)
            }}
          >
            <option value="ALL">All Status</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>

        <div className="filter-right-group">
          <button
            className={`view-mode-btn ${viewMode === 'grid' ? 'active' : ''}`}
            onClick={() => setViewMode('grid')}
            title="Card Grid View"
          >
            <LayoutGrid size={18} />
          </button>
          <button
            className={`view-mode-btn ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => setViewMode('table')}
            title="Data Table View"
          >
            <List size={18} />
          </button>
        </div>
      </div>

      {/* Content Rendering */}
      {loading ? (
        <div className="plans-loading-state" role="status">
          <RotateCw size={20} className="plans-loading-icon" />
          <span>Loading vendor business plans...</span>
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="plans-empty-state">
          <Briefcase size={44} />
          <h3>{fetchError ? 'Business Plans Unavailable' : 'No Business Plans Found'}</h3>
          <p>
            {fetchError
              ? 'The business plans could not be loaded. Retry the request to try again.'
              : searchQuery || cycleFilter !== 'ALL' || statusFilter !== 'ALL'
              ? 'No plans matched your filter criteria. Try resetting search filters.'
              : 'You have not configured any vendor business plans yet. Create your first subscription package now.'}
          </p>
          {!fetchError && (
            <button className="btn-primary-create" onClick={handleOpenCreateModal}>
              <Plus size={16} />
              Create First Business Plan
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid Pricing Cards View */
        <div className="plans-grid-container">
          {filteredPlans.map((plan, planIndex) => {
            const planKey = (plan.planKey || 'CUSTOM').toUpperCase()
            const keyClass =
              planKey === 'PREMIUM'
                ? 'premium'
                : planKey === 'ENTERPRISE'
                ? 'enterprise'
                : planKey === 'STARTER'
                ? 'starter'
                : planKey === 'STANDARD'
                ? 'standard'
                : planKey === 'BASIC'
                ? 'basic'
                : 'custom'

            return (
              <div
                key={`plan-card-${planIndex}-${plan._id || plan.id || "missing"}`}
                className={`business-plan-card ${!plan.isActive ? 'inactive-card' : ''}`}
              >
                <div className="plan-card-header">
                  <span className={`plan-key-tag ${keyClass}`}>{plan.planKey}</span>
                  <span className={`plan-card-status-pill ${plan.isActive ? 'active' : 'inactive'}`}>
                    {plan.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <h3 className="plan-card-title">{plan.name}</h3>
                <p className="plan-card-desc">
                  {plan.description}
                </p>

                <div 
                  className="plan-price-block"
                  style={{ cursor: 'pointer' }}
                  onClick={() => handleOpenQuickPriceModal(plan)}
                  title="Click to quick update price & registration charges (PUT)"
                >
                  <span className="plan-price-currency">₹</span>
                  <span className="plan-price-amount">{Number(plan.price || 0).toLocaleString('en-IN')}</span>
                  <span className="plan-price-cycle">/ {plan.billingCycle?.toLowerCase()}</span>
                </div>

                <div className="plan-card-metrics">
                  <div className="metric-pill">
                    <span className="metric-label">Commission</span>
                    <span className="metric-val">{plan.commissionPercent}%</span>
                  </div>
                  <div className="metric-pill">
                    <span className="metric-label">Payout Cycle</span>
                    <span className="metric-val">{plan.payoutCycleDays} Days</span>
                  </div>
                  <div className="metric-pill">
                    <span className="metric-label">Delivery Discount</span>
                    <span className="metric-val">{plan.deliveryDiscountPercent}%</span>
                  </div>
                  <div className="metric-pill">
                    <span className="metric-label">Reg Charges</span>
                    <span className="metric-val">₹{plan.registrationCharges || 0}</span>
                  </div>
                </div>

                <ul className="plan-features-list">
                  {Array.isArray(plan.features) &&
                    plan.features.map((feat, idx) => (
                      <li key={idx}>
                        <Check size={16} className="feature-check-icon" />
                        <span>{feat}</span>
                      </li>
                    ))}
                </ul>

                <div className="plan-card-actions">
                  <button
                    className="card-action-btn view"
                    onClick={() => setViewingPlan(plan)}
                    title="View Full Plan Details"
                  >
                    <Eye size={15} />
                    View Details
                  </button>
                  <button
                    className="card-action-btn edit"
                    onClick={() => handleOpenEditModal(plan)}
                    title="Edit Plan"
                  >
                    <Edit2 size={15} />
                    Edit
                  </button>
                  <button
                    className="card-action-btn"
                    style={{ backgroundColor: '#fff8e1', borderColor: '#ffe082', color: '#b78103' }}
                    onClick={() => handleOpenQuickPriceModal(plan)}
                    title="Quick Price & Registration Charges (PUT)"
                  >
                    <DollarSign size={15} />
                    Price
                  </button>
                  <button
                    className="card-action-btn toggle"
                    onClick={() => handleToggleStatus(plan)}
                    title={plan.isActive ? 'Deactivate Plan' : 'Activate Plan'}
                  >
                    <CheckCircle2 size={16} color={plan.isActive ? 'var(--primary-color, #8b5cf6)' : '#94a3b8'} />
                  </button>
                  <button
                    className="card-action-btn delete"
                    onClick={() => setDeletingPlan(plan)}
                    title="Delete Plan"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* Data Table View */
        <div>
          <BulkDeleteBar
            selectedCount={selectedPlanIds.size}
            itemLabel="plan"
            pluralLabel="plans"
            loading={bulkDeleteLoading}
            onDeleteConfirm={handleBulkDeletePlans}
            onClear={() => setSelectedPlanIds(new Set())}
          />
          <div className="plans-table-container">
            <table className="plans-table">
              <thead>
                <tr>
                  <th style={{ width: '48px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label="Select all plans on this page"
                      checked={filteredPlans.length > 0 && filteredPlans.every(p => selectedPlanIds.has(String(p._id || p.id)))}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setSelectedPlanIds(prev => {
                          const next = new Set(prev)
                          filteredPlans.forEach(p => {
                            const key = String(p._id || p.id || '')
                            if (!key) return
                            if (checked) next.add(key)
                            else next.delete(key)
                          })
                          return next
                        })
                      }}
                    />
                  </th>
                  <th>Plan Name & Key</th>
                <th>Billing Cycle</th>
                <th>Price</th>
                <th>Commission</th>
                <th>Payout</th>
                <th>Delivery Disc.</th>
                <th>Support</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlans.map((plan, planIndex) => {
                const planRowKey = String(plan._id || plan.id || '')
                return (
                <tr key={`plan-row-${planIndex}-${plan._id || plan.id || ''}`}>
                  <td style={{ textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label={`Select ${plan.name || 'plan'}`}
                      checked={selectedPlanIds.has(planRowKey)}
                      onChange={() => {
                        if (!planRowKey) return
                        setSelectedPlanIds(prev => {
                          const next = new Set(prev)
                          if (next.has(planRowKey)) next.delete(planRowKey)
                          else next.add(planRowKey)
                          return next
                        })
                      }}
                    />
                  </td>
                  <td>
                    <div className="table-plan-title">{plan.name}</div>
                    <span className="table-plan-key">{plan.planKey} • {plan.durationDays} Days</span>
                  </td>
                  <td>
                    <span style={{ fontWeight: '600', textTransform: 'capitalize' }}>
                      {plan.billingCycle?.toLowerCase()}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontWeight: '700' }}>₹{Number(plan.price || 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td>
                    <span style={{ fontWeight: '700', color: 'var(--primary-dark, #6d28d9)' }}>{plan.commissionPercent}%</span>
                  </td>
                  <td>{plan.payoutCycleDays} Days</td>
                  <td>{plan.deliveryDiscountPercent}%</td>
                  <td style={{ fontSize: '12px', color: '#64748b' }}>{plan.vendorSupport || 'Standard'}</td>
                  <td>
                    <span className={`plan-card-status-pill ${plan.isActive ? 'active' : 'inactive'}`}>
                      {plan.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions-cell">
                      <button
                        className="table-btn"
                        onClick={() => setViewingPlan(plan)}
                        title="View Details"
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        className="table-btn"
                        onClick={() => handleOpenEditModal(plan)}
                        title="Edit Plan"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        className="table-btn"
                        style={{ backgroundColor: '#fff8e1', borderColor: '#ffe082', color: '#b78103' }}
                        onClick={() => handleOpenQuickPriceModal(plan)}
                        title="Quick Price & Charges Update (PUT)"
                      >
                        <DollarSign size={15} />
                      </button>
                      <button
                        className="table-btn delete"
                        onClick={() => setDeletingPlan(plan)}
                        title="Delete Plan"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {!loading && !fetchError && (
        <div className="dashboard-card-panel" style={{ padding: '12px 24px', borderRadius: '14px' }}>
          <TablePagination
            currentPage={pagination.page || currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.total}
            itemsPerPage={pagination.limit || itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(nextLimit) => {
              setItemsPerPage(nextLimit)
              setCurrentPage(1)
            }}
            loading={loading}
            extraText={selectedPlanIds.size > 0 ? `${selectedPlanIds.size} selected` : ''}
            style={{ borderTop: 'none', paddingTop: 0 }}
          />
        </div>
      )}

      {/* CREATE / EDIT PLAN MODAL */}
      {isCreateModalOpen && (
        <div className="plan-modal-backdrop" onClick={() => setIsCreateModalOpen(false)}>
          <div className="plan-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="plan-modal-header">
              <h2>{editingPlan ? 'Edit Business Plan' : 'Create New Business Plan'}</h2>
              <button className="plan-modal-close-btn" onClick={() => setIsCreateModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
              <div className="plan-modal-body">
                {formError && (
                  <div className="plan-alert-banner error" style={{ margin: '0 0 16px 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <AlertCircle size={17} />
                      <span>{formError}</span>
                    </div>
                  </div>
                )}

                {/* Section 1: General Plan Info */}
                <div className="form-section-heading">1. General Plan Details</div>
                <div className="form-grid-2">
                  <div className="form-field">
                    <label>Plan Key / Tier <span style={{ color: '#ef4444' }}>*</span></label>
                    <select
                      value={formData.planKey}
                      onChange={(e) => setFormData({ ...formData, planKey: e.target.value })}
                      required
                    >
                      <option value="STARTER">STARTER</option>
                      <option value="PREMIUM">PREMIUM</option>
                      <option value="ENTERPRISE">ENTERPRISE</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>Plan Name <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="text"
                      placeholder="e.g. Starter Growth Plan, Premium Annual Plan"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-grid-3">
                  <div className="form-field">
                    <label>Billing Cycle <span style={{ color: '#ef4444' }}>*</span></label>
                    <select
                      value={formData.billingCycle}
                      onChange={(e) => {
                        const cycle = e.target.value
                        setFormData({
                          ...formData,
                          billingCycle: cycle,
                          durationDays: cycle === 'YEARLY' ? 365 : 30
                        })
                      }}
                      required
                    >
                      <option value="MONTHLY">MONTHLY (30 Days)</option>
                      <option value="YEARLY">YEARLY (365 Days)</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>Duration (Days)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.durationDays}
                      onChange={(e) => setFormData({ ...formData, durationDays: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label>Currency</label>
                    <input
                      type="text"
                      value={formData.currency}
                      onChange={(e) => setFormData({ ...formData, currency: e.target.value.toUpperCase() })}
                    />
                  </div>
                </div>

                {/* Section 2: Pricing & Charges */}
                <div className="form-section-heading">2. Pricing & Financials</div>
                <div className="form-grid-3">
                  <div className="form-field">
                    <label>Price (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="number"
                      min="0"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label>Registration Charges (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.registrationCharges}
                      onChange={(e) => setFormData({ ...formData, registrationCharges: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Commission Rate (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      value={formData.commissionPercent}
                      onChange={(e) => setFormData({ ...formData, commissionPercent: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-grid-3">
                  <div className="form-field">
                    <label>Payout Cycle (Days)</label>
                    <input
                      type="number"
                      min="1"
                      value={formData.payoutCycleDays}
                      onChange={(e) => setFormData({ ...formData, payoutCycleDays: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Delivery Discount (%)</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={formData.deliveryDiscountPercent}
                      onChange={(e) => setFormData({ ...formData, deliveryDiscountPercent: e.target.value })}
                    />
                  </div>
                  <div className="form-field">
                    <label>Free Ads Credit (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formData.adsCredit}
                      onChange={(e) => setFormData({ ...formData, adsCredit: e.target.value })}
                    />
                  </div>
                </div>

                {/* Section 3: Support & Description */}
                <div className="form-section-heading">3. Support & Description</div>
                <div className="form-field">
                  <label>Vendor Support Channel</label>
                  <input
                    type="text"
                    placeholder="e.g. 24x7 vendor support, Dedicated Account Specialist"
                    value={formData.vendorSupport}
                    onChange={(e) => setFormData({ ...formData, vendorSupport: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>Plan Description (Optional)</label>
                  <textarea
                    rows={2}
                    placeholder="Brief description of who this plan is tailored for..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                {/* Section 4: Feature Toggles */}
                <div className="form-section-heading">4. Feature Benefits & Permissions</div>
                <div className="toggle-switches-grid">
                  <div
                    className={`toggle-switch-card ${formData.unlimitedListings ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('unlimitedListings')}
                  >
                    <span className="toggle-label">Unlimited Listings</span>
                    <div className={`switch-pill ${formData.unlimitedListings ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>

                  <div
                    className={`toggle-switch-card ${formData.priorityPlacement ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('priorityPlacement')}
                  >
                    <span className="toggle-label">Priority Placement</span>
                    <div className={`switch-pill ${formData.priorityPlacement ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>

                  <div
                    className={`toggle-switch-card ${formData.analyticsDashboard ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('analyticsDashboard')}
                  >
                    <span className="toggle-label">Analytics Dashboard</span>
                    <div className={`switch-pill ${formData.analyticsDashboard ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>

                  <div
                    className={`toggle-switch-card ${formData.premiumBadge ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('premiumBadge')}
                  >
                    <span className="toggle-label">Premium Badge</span>
                    <div className={`switch-pill ${formData.premiumBadge ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>

                  <div
                    className={`toggle-switch-card ${formData.dedicatedAccountManager ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('dedicatedAccountManager')}
                  >
                    <span className="toggle-label">Dedicated Account Mgr</span>
                    <div className={`switch-pill ${formData.dedicatedAccountManager ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>

                  <div
                    className={`toggle-switch-card ${formData.isActive ? 'active' : ''}`}
                    onClick={() => handleToggleSwitch('isActive')}
                  >
                    <span className="toggle-label">Plan Active Status</span>
                    <div className={`switch-pill ${formData.isActive ? 'checked' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                  </div>
                </div>

                {/* Section 5: Dynamic Features Bullets */}
                <div className="form-section-heading">5. Plan Feature Bullet Points</div>
                <div className="features-input-row">
                  <input
                    type="text"
                    placeholder="Type a feature bullet point (e.g. Free warehouse audits)..."
                    value={newFeatureInput}
                    onChange={(e) => setNewFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddFeature(newFeatureInput)
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn-add-feature"
                    onClick={() => handleAddFeature(newFeatureInput)}
                  >
                    + Add
                  </button>
                </div>

                {/* Quick Presets */}
                <div className="quick-presets-row">
                  <span style={{ fontSize: '12px', color: '#64748b', fontWeight: '600' }}>Quick Presets:</span>
                  {QUICK_FEATURE_PRESETS.map((preset, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="preset-chip-btn"
                      onClick={() => handleAddFeature(preset)}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {/* Features Chip Cloud */}
                <div className="features-tag-cloud">
                  {formData.features.map((feat, idx) => (
                    <span key={idx} className="feature-tag-chip">
                      {feat}
                      <button type="button" onClick={() => handleRemoveFeature(idx)}>
                        <X size={14} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="plan-modal-footer">
                <button
                  type="button"
                  className="card-action-btn view"
                  style={{ maxWidth: '120px' }}
                  onClick={() => setIsCreateModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-create"
                  disabled={formSubmitting}
                >
                  {formSubmitting
                    ? 'Saving...'
                    : editingPlan
                    ? 'Update Business Plan'
                    : 'Create Business Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW PLAN DETAILS MODAL */}
      {viewingPlan && (
        <div className="plan-modal-backdrop" onClick={() => setViewingPlan(null)}>
          <div className="plan-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="plan-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="plan-key-tag premium">{viewingPlan.planKey}</span>
                <h2>{viewingPlan.name}</h2>
              </div>
              <button className="plan-modal-close-btn" onClick={() => setViewingPlan(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="plan-modal-body">
              <div style={{ marginBottom: '20px' }}>
                <div style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-dark)' }}>
                  ₹{Number(viewingPlan.price || 0).toLocaleString('en-IN')}{' '}
                  <span style={{ fontSize: '14px', fontWeight: '600', color: '#64748b' }}>
                    / {viewingPlan.billingCycle?.toLowerCase()} ({viewingPlan.durationDays} days)
                  </span>
                </div>
                <p style={{ color: '#64748b', fontSize: '13px', marginTop: '6px' }}>
                  {viewingPlan.description || 'Configured vendor tier with complete commercial and support terms.'}
                </p>
              </div>

              <div className="form-section-heading">Plan Specifications</div>
              <div className="plans-stat-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', padding: '16px' }}>
                <div>
                  <span className="metric-label">Commission</span>
                  <span className="metric-val">{viewingPlan.commissionPercent}%</span>
                </div>
                <div>
                  <span className="metric-label">Payout Cycle</span>
                  <span className="metric-val">{viewingPlan.payoutCycleDays} Days</span>
                </div>
                <div>
                  <span className="metric-label">Delivery Disc.</span>
                  <span className="metric-val">{viewingPlan.deliveryDiscountPercent}%</span>
                </div>
                <div>
                  <span className="metric-label">Reg Charges</span>
                  <span className="metric-val">₹{viewingPlan.registrationCharges || 0}</span>
                </div>
              </div>

              <div className="form-section-heading" style={{ marginTop: '20px' }}>Included Benefits & Features</div>
              <div className="features-tag-cloud" style={{ marginTop: '10px' }}>
                {Array.isArray(viewingPlan.features) &&
                  viewingPlan.features.map((feat, idx) => (
                    <span key={idx} className="feature-tag-chip" style={{ fontSize: '13px' }}>
                      <Check size={14} style={{ color: 'var(--primary-color, #8b5cf6)', marginRight: '4px' }} />
                      {feat}
                    </span>
                  ))}
              </div>

              <div className="form-section-heading" style={{ marginTop: '20px' }}>Support & Service Level</div>
              <div style={{ fontSize: '13px', color: 'var(--text-dark)', padding: '10px 14px', background: 'var(--bg-stripe)', borderRadius: '10px' }}>
                <strong>Vendor Support:</strong> {viewingPlan.vendorSupport || '24x7 vendor support'}
              </div>

              {viewingPlan.createdAt && (
                <div style={{ marginTop: '20px', fontSize: '12px', color: '#94a3b8' }}>
                  Created on: {new Date(viewingPlan.createdAt).toLocaleString()} | ID: {viewingPlan._id}
                </div>
              )}
            </div>

            <div className="plan-modal-footer">
              <button className="card-action-btn view" onClick={() => setViewingPlan(null)}>
                Close
              </button>
              <button
                className="btn-primary-create"
                onClick={() => {
                  const plan = viewingPlan
                  setViewingPlan(null)
                  handleOpenEditModal(plan)
                }}
              >
                <Edit2 size={16} />
                Edit This Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK PRICE & REGISTRATION CHARGES UPDATE MODAL (PUT /api/super-admin/vendor-business-plans/:id) */}
      {quickEditPlan && (
        <div className="plan-modal-backdrop" onClick={() => setQuickEditPlan(null)}>
          <div className="plan-modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="plan-modal-header">
              <div>
                <h2>Update Price & Charges</h2>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  {quickEditPlan.name} ({quickEditPlan.planKey})
                </span>
              </div>
              <button className="plan-modal-close-btn" onClick={() => setQuickEditPlan(null)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleQuickPriceUpdate}>
              <div className="plan-modal-body">
                <div style={{ fontSize: '12px', color: '#0369a1', backgroundColor: '#e0f2fe', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px' }}>
                  <strong>Endpoint:</strong> PUT <code>/api/super-admin/vendor-business-plans/{quickEditPlan._id}</code>
                </div>

                <div className="form-field">
                  <label>Price (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 599"
                    value={quickPrice}
                    onChange={(e) => setQuickPrice(e.target.value)}
                    required
                    autoFocus
                  />
                </div>

                <div className="form-field">
                  <label>Registration Charges (₹) <span style={{ color: '#ef4444' }}>*</span></label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 50"
                    value={quickRegCharges}
                    onChange={(e) => setQuickRegCharges(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="plan-modal-footer">
                <button
                  type="button"
                  className="card-action-btn view"
                  style={{ maxWidth: '100px' }}
                  onClick={() => setQuickEditPlan(null)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary-create"
                  disabled={quickSubmitting}
                >
                  {quickSubmitting ? 'Updating...' : 'Save & Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deletingPlan && (
        <div className="plan-modal-backdrop" onClick={() => setDeletingPlan(null)}>
          <div className="plan-modal-card" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="plan-modal-header">
              <h2>Confirm Plan Deletion</h2>
              <button className="plan-modal-close-btn" onClick={() => setDeletingPlan(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="plan-modal-body">
              <p style={{ fontSize: '14px', color: 'var(--text-dark)', lineHeight: '1.5' }}>
                Are you sure you want to delete the business plan <strong>"{deletingPlan.name}"</strong>?
              </p>
              <p style={{ fontSize: '12px', color: '#c62828', marginTop: '8px' }}>
                Vendors currently registered on this plan will not be automatically unlinked, but new registrations will no longer see this tier.
              </p>
            </div>
            <div className="plan-modal-footer">
              <button className="card-action-btn view" onClick={() => setDeletingPlan(null)}>
                Cancel
              </button>
              <button
                className="card-action-btn delete"
                style={{ width: 'auto', padding: '0 18px', height: '38px' }}
                onClick={handleDeletePlanConfirm}
              >
                Delete Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

