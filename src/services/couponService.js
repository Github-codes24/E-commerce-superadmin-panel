import {
  createOfferCoupon,
  getAllOffersCoupons,
  getOfferCouponById,
  updateOfferCoupon,
  updateOfferCouponStatus,
  deleteOfferCoupon,
  generateCouponCode,
  getCouponAnalytics,
  getCouponRedemptions,
  getAllVendors,
  getAllProducts,
  getAllCategories,
  getAllCustomers,
  getAllOrders,
} from './superAdminService'
import {
  buildCouponUsageLimitPayload,
  buildCouponCustomerPayload,
  DEFAULT_COUPON_FORM,
  isValidCouponUsageLimit,
  normalizeCustomerEligibility,
  resolveCouponUsageLimit,
  resolveCouponLifecycleStatus,
} from '../utils/couponRules'

const EXTENDED_COUPON_CONFIG_KEY = 'zyvora_coupon_extended_config_v1'
const COUPON_ACTIVITY_LOG_KEY = 'zyvora_coupon_activity_logs_v1'

export const getExtendedCouponStore = () => {
  try {
    const raw = localStorage.getItem(EXTENDED_COUPON_CONFIG_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export const saveExtendedCouponConfig = (couponKey, config) => {
  if (!couponKey || !config) return
  try {
    const store = getExtendedCouponStore()
    const clean = { ...config }
    delete clean.imageFile
    store[String(couponKey)] = clean
    localStorage.setItem(EXTENDED_COUPON_CONFIG_KEY, JSON.stringify(store))
  } catch (err) {
    console.warn('Could not persist extended coupon metadata locally:', err)
  }
}

export const removeExtendedCouponConfig = (...keys) => {
  const cleanKeys = keys.map((k) => String(k || '').trim()).filter(Boolean)
  if (!cleanKeys.length) return
  try {
    const store = getExtendedCouponStore()
    let changed = false
    cleanKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(store, k)) {
        delete store[k]
        changed = true
      }
      const upper = k.toUpperCase()
      if (Object.prototype.hasOwnProperty.call(store, upper)) {
        delete store[upper]
        changed = true
      }
    })
    if (changed) {
      localStorage.setItem(EXTENDED_COUPON_CONFIG_KEY, JSON.stringify(store))
    }
  } catch (err) {
    console.warn('Could not remove local coupon metadata:', err)
  }
}

export const appendCouponActivityLog = (entry) => {
  try {
    const raw = JSON.parse(localStorage.getItem(COUPON_ACTIVITY_LOG_KEY) || '[]')
    const list = Array.isArray(raw) ? raw : []
    const next = [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        actor: 'Super Admin',
        ...entry,
      },
      ...list,
    ].slice(0, 120)
    localStorage.setItem(COUPON_ACTIVITY_LOG_KEY, JSON.stringify(next))
    return next
  } catch {
    return []
  }
}

export const getStoredCouponActivityLogs = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(COUPON_ACTIVITY_LOG_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

const normalizeBackendStatus = (statusVal, fallback = 'Active') => {
  if (statusVal === true) return 'Active'
  if (statusVal === false) return 'Inactive'
  const str = String(statusVal || '').trim().toLowerCase()
  if (!str) return fallback
  if (str === 'draft') return 'Draft'
  if (str === 'active') return 'Active'
  if (str === 'inactive' || str === 'disabled') return 'Inactive'
  if (str === 'scheduled' || str === 'sheduled') return 'Scheduled'
  if (str === 'expired') return 'Expired'
  return statusVal.charAt(0).toUpperCase() + statusVal.slice(1)
}

export const mergeCouponWithExtendedConfig = (item = {}, index = 0) => {
  const store = getExtendedCouponStore()
  const idKey = String(item._id || item.id || '')
  const codeKey = String(item.code || item.couponCode || item.title || '').trim().toUpperCase()
  const ext = store[idKey] || store[codeKey] || {}

  const definedBackendFields = Object.fromEntries(
    Object.entries(item || {}).filter(([, val]) => val !== undefined && val !== null)
  )

  const parsedNum = typeof item.discountPercentage === 'number'
    ? item.discountPercentage
    : (typeof item.discount === 'number'
        ? item.discount
        : parseFloat(String(item.discountPercentage ?? item.discount ?? ext.discountValue ?? '').replace(/[^0-9.]/g, '')))
  const numericDiscount = Number.isNaN(parsedNum) ? Number(ext.discountValue || 0) : parsedNum

  const resolvedCode = String(item.code || item.couponCode || ext.code || item.title || 'COUPON').trim().toUpperCase()
  const resolvedTitle =
    (item.couponTitle && item.couponTitle.trim()) ||
    (item.name && item.name.trim() && item.name.trim().toUpperCase() !== resolvedCode ? item.name.trim() : '') ||
    (item.title && item.title.trim() && item.title.trim().toUpperCase() !== resolvedCode ? item.title.trim() : '') ||
    ext.title ||
    resolvedCode

  const merged = {
    ...DEFAULT_COUPON_FORM,
    ...ext,
    ...definedBackendFields,
    id: item._id || item.id || `coupon-${index + 1}`,
    _id: item._id,
    srNo: index + 1,
    code: resolvedCode,
    title: resolvedTitle,
    description: item.description || ext.description || '',
    image: item.image || item.offerImage || ext.image || '',
    discountType: String(item.discountType || ext.discountType || 'PERCENTAGE').trim().toUpperCase(),
    discountValue: String(item.discountPercentage ?? item.discountValue ?? (numericDiscount || ext.discountValue || '0')),
    customerEligibility: normalizeCustomerEligibility(item.customerEligibility ?? ext.customerEligibility),
    selectedCustomerIds: Array.isArray(item.customerIds)
      ? item.customerIds
      : (Array.isArray(item.selectedCustomerIds) ? item.selectedCustomerIds : (ext.selectedCustomerIds || [])),
    discount: `${numericDiscount || ext.discountValue || 0}%`,
    startDate: item.startDate && item.startDate !== '-' ? String(item.startDate).slice(0, 10) : (ext.startDate || ''),
    endDate: item.endDate && item.endDate !== '-' ? String(item.endDate).slice(0, 10) : (ext.endDate || ''),
    startTime: item.startTime || ext.startTime || '00:00',
    endTime: item.endTime || ext.endTime || '23:59',
    status: normalizeBackendStatus(item.status ?? ext.status, 'Inactive'),
    usedCount: Number(item.usedCount ?? item.usageCount ?? ext.usedCount ?? 0),
    totalUsageLimit: String(resolveCouponUsageLimit(item, ext)),
    usageLimitPerCustomer: String(item.usageLimitPerCustomer ?? ext.usageLimitPerCustomer ?? '1'),
    totalDiscountGiven: Number(item.totalDiscountGiven ?? ext.totalDiscountGiven ?? 0),
    location: item.location || ext.location || 'Home',
    createdAt: item.createdAt || ext.createdAt || null,
    updatedAt: item.updatedAt || ext.updatedAt || null,
    hasExtendedLocalConfig: Boolean(Object.keys(ext).length > 0),
    raw: item,
  }

  merged.lifecycleStatus = resolveCouponLifecycleStatus(merged)
  return merged
}

export const fetchAllCoupons = async ({
  page = 1,
  limit = 20,
  search = '',
  discountType = '',
  status = '',
} = {}) => {
  const cleanPage = Math.max(1, Number(page) || 1)
  const cleanLimit = Math.max(1, Number(limit) || 20)
  const params = {
    type: 'COUPON',
    page: cleanPage,
    limit: cleanLimit,
    ...(String(search || '').trim() ? { search: String(search).trim() } : {}),
    ...(discountType ? { discountType } : {}),
    ...(status ? { status } : {}),
  }

  const response = await getAllOffersCoupons(params)
  const data = response?.data?.data || response?.data || response
  let rawCoupons = []
  if (Array.isArray(response?.data?.coupons)) {
    rawCoupons = response.data.coupons
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.coupons)) rawCoupons = data.coupons
    else if (Array.isArray(data.items)) rawCoupons = data.items
    else if (Array.isArray(data.docs)) rawCoupons = data.docs
    else if (Array.isArray(data.records)) rawCoupons = data.records
    else if (Array.isArray(data)) {
      rawCoupons = data.filter((i) => !i?.type || String(i.type).toUpperCase() === 'COUPON' || Boolean(i.couponCode))
    }
  } else if (Array.isArray(response?.coupons)) {
    rawCoupons = response.coupons
  }

  const rawPagination =
    response?.data?.pagination ||
    response?.data?.data?.pagination ||
    response?.pagination ||
    response?.meta ||
    (data && typeof data === 'object' && !Array.isArray(data) ? data.pagination : null) ||
    null

  const resolvedLimit = Number(rawPagination?.limit ?? rawPagination?.perPage ?? cleanLimit) || cleanLimit
  const resolvedPage = Number(rawPagination?.page ?? rawPagination?.currentPage ?? cleanPage) || cleanPage
  const totalItems = Number(
    rawPagination?.total ??
    rawPagination?.totalItems ??
    rawPagination?.totalCoupons ??
    rawPagination?.totalCount ??
    rawPagination?.count ??
    rawCoupons.length
  )
  const resolvedTotalPages = Math.max(
    1,
    Number(rawPagination?.totalPages ?? rawPagination?.pages ?? Math.ceil((totalItems || 0) / resolvedLimit)) || 1
  )

  const srOffset = (resolvedPage - 1) * resolvedLimit
  return {
    coupons: rawCoupons.map((item, idx) => mergeCouponWithExtendedConfig(item, srOffset + idx)),
    pagination: {
      page: resolvedPage,
      limit: resolvedLimit,
      total: Number.isFinite(totalItems) ? totalItems : rawCoupons.length,
      totalPages: resolvedTotalPages,
      hasServerPagination: Boolean(rawPagination),
    },
    summary: response?.summary || response?.data?.summary || response?.data?.data?.summary || null,
    message: response?.message || '',
  }
}

export const fetchCouponDetailById = async (id) => {
  if (!id) return null
  const res = await getOfferCouponById(id, 'COUPON')
  const detail =
    res?.data?.coupon ||
    res?.data?.offer ||
    res?.data?.data ||
    res?.coupon ||
    res?.offer ||
    res?.data ||
    res
  return detail && typeof detail === 'object' ? mergeCouponWithExtendedConfig(detail, 0) : null
}

/**
 * Generates a unique coupon code via POST /api/super-admin/offers-coupons/coupons/generate-code.
 */
export const requestGeneratedCouponCode = async ({ prefix, title, length } = {}) => {
  const payload = {
    ...(prefix ? { prefix: String(prefix).trim().toUpperCase() } : {}),
    ...(title ? { title: String(title).trim() } : {}),
    ...(length ? { length: Number(length) } : {}),
  }
  const res = await generateCouponCode(payload)
  const rawCode =
    res?.data?.code ??
    res?.data?.couponCode ??
    res?.data?.generatedCode ??
    res?.data?.coupon?.code ??
    res?.data?.data?.code ??
    res?.data?.data?.couponCode ??
    res?.data?.data?.generatedCode ??
    res?.result?.code ??
    res?.coupon?.code ??
    res?.code ??
    res?.couponCode ??
    res?.generatedCode ??
    (typeof res?.data === 'string' ? res.data : '')

  const normalizedCode = String(rawCode || '').trim().toUpperCase()
  if (!normalizedCode) {
    throw new Error(res?.message || 'Generate coupon code API did not return a code.')
  }

  return {
    code: normalizedCode,
    message: res?.message || 'Coupon code generated successfully.',
  }
}

export const saveCouponRecord = async (form, editingCoupon = null) => {
  const discountType = String(form.discountType || 'PERCENTAGE').trim().toUpperCase()
  const usageLimitValue = form.totalUsageLimit ?? form.usageLimit
  if (!isValidCouponUsageLimit(usageLimitValue)) {
    throw new Error('Usage limit must be a whole number of at least 1.')
  }
  const discountNum =
    discountType === 'FREE_SHIPPING'
      ? 0
      : (discountType === 'BUY_X_GET_Y' ? Number(form.bxgyRewardDiscountPercent || 100) : Number(form.discountValue || 0))

  const cleanCode = String(form.code || '').trim().toUpperCase()
  const cleanTitle = String(form.title || cleanCode).trim()
  const backendStatus = form.status === 'Draft' ? 'Inactive' : (form.status || 'Active')
  const currencySymbol = form.currency === 'USD' ? '$' : '₹'
  const valueSummary =
    discountType === 'FREE_SHIPPING'
      ? 'Free Shipping'
      : discountType === 'BUY_X_GET_Y'
        ? `Buy ${Number(form.bxgyQualifyingQty) || 1} Get ${Number(form.bxgyRewardQty) || 1}`
        : discountType === 'FIXED_AMOUNT'
          ? `${currencySymbol}${Number(form.discountValue || 0)} off`
          : `${discountNum}% off`

  const rawPayload = {
    type: 'COUPON',
    title: cleanTitle,
    couponTitle: cleanTitle,
    name: cleanTitle,
    code: cleanCode,
    couponCode: cleanCode,
    discount: discountNum,
    value: valueSummary,
    discountMethod: form.discountMethod || 'MANUAL',
    discountType,
    discountValue: Number(form.discountValue || 0),
    ...(discountType === 'PERCENTAGE' ? { discountPercentage: Number(form.discountValue) } : {}),
    maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : undefined,
    currency: form.currency || 'INR',
    ...(discountType === 'FREE_SHIPPING'
      ? {
          freeShippingEligibility: form.freeShippingEligibility || 'ALL_ORDERS',
          applicableShippingMethods: Array.isArray(form.applicableShippingMethods) ? form.applicableShippingMethods : [],
        }
      : {}),
    ...(discountType === 'BUY_X_GET_Y'
      ? {
          bxgyQualifyingProductId: form.bxgyQualifyingProductId || undefined,
          bxgyQualifyingQty: Number(form.bxgyQualifyingQty || 1),
          bxgyRewardProductId: form.bxgyRewardProductId || undefined,
          bxgyRewardQty: Number(form.bxgyRewardQty || 1),
          bxgyRewardDiscountPercent: Number(form.bxgyRewardDiscountPercent || 100),
        }
      : {}),
    minCartValue: form.minCartValue !== '' && form.minCartValue !== undefined ? Number(form.minCartValue) : undefined,
    vendorScope: form.vendorScope || 'ALL',
    selectedVendorIds: Array.isArray(form.selectedVendorIds) ? form.selectedVendorIds : [],
    vendorSettlementMode: form.vendorSettlementMode || 'PROPORTIONAL_SPLIT',
    productScope: form.productScope || 'ALL',
    selectedProductIds: Array.isArray(form.selectedProductIds) ? form.selectedProductIds : [],
    excludedProductIds: Array.isArray(form.excludedProductIds) ? form.excludedProductIds : [],
    categoryScope: form.categoryScope || 'ALL',
    selectedCategoryIds: Array.isArray(form.selectedCategoryIds) ? form.selectedCategoryIds : [],
    excludedCategoryIds: Array.isArray(form.excludedCategoryIds) ? form.excludedCategoryIds : [],
    ...buildCouponCustomerPayload(form),
    selectedCustomerGroups: Array.isArray(form.selectedCustomerGroups) ? form.selectedCustomerGroups : [],
    firstOrderOnly: Boolean(form.firstOrderOnly),
    ...buildCouponUsageLimitPayload(form),
    usageLimitPerCustomer: form.usageLimitPerCustomer ? Number(form.usageLimitPerCustomer) : undefined,
    allowWithAutomaticDiscounts: Boolean(form.allowWithAutomaticDiscounts),
    restoreOnCancelRefund: Boolean(form.restoreOnCancelRefund),
    startDate: form.startDate,
    endDate: form.endDate,
    startTime: form.startTime,
    endTime: form.endTime,
    showOnHomepage: Boolean(form.showOnHomepage),
    showOnProductPage: Boolean(form.showOnProductPage),
    showOnCartPage: Boolean(form.showOnCartPage),
    showInCustomerWallet: Boolean(form.showInCustomerWallet),
    location: form.location || 'Home',
    description: form.description || `${cleanTitle} (${cleanCode})`,
    status: backendStatus,
    ...(form.image ? { image: form.image } : {}),
    ...(form.imageFile ? { imageFile: form.imageFile } : {}),
  }

  const payload = Object.fromEntries(
    Object.entries(rawPayload).filter(([, val]) => val !== undefined)
  )

  let response
  if (editingCoupon) {
    const targetId = editingCoupon._id || editingCoupon.id
    if (!targetId || /^coupon-\d+$/i.test(String(targetId))) {
      throw new Error('Valid Coupon ID is required to update this coupon.')
    }
    response = await updateOfferCoupon(targetId, payload)
  } else {
    response = await createOfferCoupon(payload)
  }

  const dataObj =
    response?.data?.coupon ||
    response?.data?.data ||
    response?.coupon ||
    response?.data ||
    response ||
    {}
  const persistedId = dataObj._id || dataObj.id || editingCoupon?._id || editingCoupon?.id || cleanCode
  const extendedToStore = {
    ...form,
    code: cleanCode,
    title: cleanTitle,
    updatedAt: new Date().toISOString(),
  }
  saveExtendedCouponConfig(persistedId, extendedToStore)
  saveExtendedCouponConfig(cleanCode, extendedToStore)

  appendCouponActivityLog({
    action: editingCoupon ? 'Coupon Updated' : (form.status === 'Draft' ? 'Draft Saved' : 'Coupon Created'),
    couponCode: cleanCode,
    detail: `${cleanTitle} (${form.discountType}, status: ${form.status})`,
    tone: editingCoupon ? 'info' : 'purple',
  })

  return {
    coupon: mergeCouponWithExtendedConfig({ ...dataObj, _id: dataObj._id || persistedId, code: cleanCode, title: cleanTitle }, 0),
    message: response?.message || (editingCoupon ? 'Coupon updated successfully.' : 'Coupon created successfully.'),
  }
}

export const toggleCouponActiveStatus = async (coupon, explicitNextActive = null) => {
  const id = coupon?._id || coupon?.id
  if (!id || /^coupon-\d+$/i.test(String(id))) {
    throw new Error('Valid Coupon ID is required to update status.')
  }
  const isCurrentlyActive =
    resolveCouponLifecycleStatus(coupon) === 'Active' ||
    String(coupon?.status || '').trim().toLowerCase() === 'active'
  const nextActive = typeof explicitNextActive === 'boolean' ? explicitNextActive : !isCurrentlyActive
  const res = await updateOfferCouponStatus(id, { type: 'COUPON', status: nextActive })
  const dataObj = res?.data?.coupon || res?.data?.data || res?.data || res
  const fallbackStatus = nextActive ? 'Active' : 'Inactive'
  const nextStatus =
    dataObj?.status !== undefined
      ? normalizeBackendStatus(dataObj.status, fallbackStatus)
      : fallbackStatus
  const nextLifecycle = resolveCouponLifecycleStatus({ ...coupon, status: nextStatus })
  saveExtendedCouponConfig(id, { ...coupon, status: nextStatus })
  saveExtendedCouponConfig(coupon.code, { ...coupon, status: nextStatus })
  appendCouponActivityLog({
    action: nextStatus === 'Active' ? 'Coupon Activated' : 'Coupon Deactivated',
    couponCode: coupon.code,
    detail: `Changed status to ${nextStatus}.`,
    tone: nextStatus === 'Active' ? 'success' : 'warning',
  })
  return {
    status: nextStatus,
    lifecycleStatus: nextLifecycle,
    message: res?.message || `Coupon ${nextStatus.toLowerCase()} successfully.`,
  }
}

export const deleteCouponById = async (id, couponCode = '') => {
  if (!id || /^coupon-\d+$/i.test(String(id))) {
    throw new Error('Valid Coupon ID is required to delete this coupon.')
  }
  const res = await deleteOfferCoupon(id, 'COUPON')
  removeExtendedCouponConfig(id, couponCode)
  appendCouponActivityLog({
    action: 'Coupon Deleted',
    couponCode: couponCode || String(id),
    detail: 'Coupon permanently removed by Super Admin.',
    tone: 'danger',
  })
  return {
    ...(res && typeof res === 'object' ? res : {}),
    message: res?.message || `Coupon "${couponCode || id}" deleted successfully.`,
  }
}

/**
 * Fetches live coupon KPIs, trend series, and top/lowest performers from
 * GET /api/super-admin/offers-coupons/coupons/analytics.
 */
export const fetchCouponAnalytics = async ({ datePreset = '', startDate = '', endDate = '' } = {}) => {
  const params = {}
  if (datePreset && datePreset !== 'custom') {
    params.range = datePreset
  }
  if (startDate) params.startDate = startDate
  if (endDate) params.endDate = endDate

  const response = await getCouponAnalytics(params)
  const root = response?.data?.data || response?.data || response || {}
  const summarySource = root?.summary || root?.kpis || root?.overview || root?.metrics || root

  const toNum = (val, fallback = null) => {
    if (val === undefined || val === null || val === '') return fallback
    const n = Number(val)
    return Number.isFinite(n) ? n : fallback
  }

  const rawMonthly =
    root?.monthlyUsage ||
    root?.monthlySeries ||
    root?.monthlyStats ||
    root?.usageTrend ||
    root?.charts?.monthlyUsage ||
    root?.chartData ||
    []

  const monthlySeries = Array.isArray(rawMonthly)
    ? rawMonthly.map((item, idx) => ({
        month: String(item?.month || item?.label || item?.period || `M${idx + 1}`),
        redemptions: Number(item?.redemptions ?? item?.usageCount ?? item?.count ?? item?.uses ?? 0) || 0,
        discountGiven: Number(item?.discountGiven ?? item?.totalDiscount ?? item?.expenditure ?? item?.discountAmount ?? 0) || 0,
      }))
    : []

  const normalizePerfList = (arr) =>
    (Array.isArray(arr) ? arr : []).map((item, idx) => {
      const merged = mergeCouponWithExtendedConfig(item, idx)
      const uses = Number(
        item?.redemptions ??
        item?.usedCount ??
        item?.usageCount ??
        item?.uses ??
        merged.usedCount ??
        0
      ) || 0
      const disc = Number(
        item?.totalDiscountGiven ??
        item?.discountGiven ??
        item?.totalDiscount ??
        item?.discountAmount ??
        merged.totalDiscountGiven ??
        0
      ) || 0
      return {
        ...merged,
        computedUses: uses,
        computedDiscount: disc,
      }
    })

  const topCoupons = normalizePerfList(
    root?.topCoupons || root?.topPerformingCoupons || root?.bestPerformingCoupons
  )
  const lowestCoupons = normalizePerfList(
    root?.lowestCoupons || root?.lowestPerformingCoupons || root?.bottomPerformingCoupons
  )

  const rawActivities = root?.recentActivities || root?.activities || root?.activityLogs
  const recentActivities = Array.isArray(rawActivities)
    ? rawActivities.map((act, idx) => ({
        id: act._id || act.id || `api-act-${idx}`,
        action: act.action || act.title || 'Coupon Activity',
        couponCode: act.couponCode || act.code || '',
        detail: act.detail || act.message || act.description || '',
        timestamp: act.timestamp || act.createdAt || new Date().toISOString(),
        tone: act.tone || 'purple',
      }))
    : null

  return {
    summary: {
      totalCoupons: toNum(summarySource?.totalCoupons ?? summarySource?.total),
      activeCoupons: toNum(summarySource?.activeCoupons ?? summarySource?.active),
      scheduledCoupons: toNum(summarySource?.scheduledCoupons ?? summarySource?.scheduled),
      expiredCoupons: toNum(summarySource?.expiredCoupons ?? summarySource?.expired),
      totalRedemptions: toNum(summarySource?.totalRedemptions ?? summarySource?.redemptions ?? summarySource?.totalUses),
      totalDiscountGiven: toNum(summarySource?.totalDiscountGiven ?? summarySource?.totalDiscountExpenditure ?? summarySource?.discountExpenditure ?? summarySource?.totalDiscount),
      couponOrderRevenue: toNum(summarySource?.couponOrderRevenue ?? summarySource?.couponGeneratedRevenue ?? summarySource?.orderRevenue ?? summarySource?.revenue),
      uniqueCustomers: toNum(summarySource?.uniqueCustomers ?? summarySource?.distinctCustomers),
      averageOrderValue: toNum(summarySource?.averageOrderValue ?? summarySource?.avgOrderValue ?? summarySource?.aov),
      redemptionRate: toNum(summarySource?.redemptionRate),
    },
    monthlySeries,
    topCoupons,
    lowestCoupons,
    recentActivities,
    raw: root,
    message: response?.message || '',
  }
}

/**
 * Fetches paginated coupon redemption history via
 * GET /api/super-admin/offers-coupons/coupons/redemptions?page=1&limit=20.
 */
export const fetchCouponRedemptions = async ({
  page = 1,
  limit = 20,
  search = '',
  couponCode = '',
  status = '',
  startDate = '',
  endDate = '',
} = {}) => {
  const cleanPage = Math.max(1, Number(page) || 1)
  const cleanLimit = Math.max(1, Number(limit) || 20)
  const params = {
    page: cleanPage,
    limit: cleanLimit,
    ...(String(search || '').trim() ? { search: String(search).trim() } : {}),
    ...(couponCode ? { couponCode } : {}),
    ...(status ? { status } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
  }

  const response = await getCouponRedemptions(params)
  const root = response?.data?.data || response?.data || response || {}
  let rawList = []
  if (Array.isArray(response?.data?.redemptions)) rawList = response.data.redemptions
  else if (Array.isArray(root?.redemptions)) rawList = root.redemptions
  else if (Array.isArray(root?.items)) rawList = root.items
  else if (Array.isArray(root?.docs)) rawList = root.docs
  else if (Array.isArray(root?.records)) rawList = root.records
  else if (Array.isArray(root)) rawList = root
  else if (Array.isArray(response?.redemptions)) rawList = response.redemptions

  const rawPagination =
    response?.data?.pagination ||
    response?.data?.data?.pagination ||
    response?.pagination ||
    response?.meta ||
    (root && typeof root === 'object' && !Array.isArray(root) ? root.pagination : null) ||
    null

  const resolvedLimit = Number(rawPagination?.limit ?? rawPagination?.perPage ?? cleanLimit) || cleanLimit
  const resolvedPage = Number(rawPagination?.page ?? rawPagination?.currentPage ?? cleanPage) || cleanPage
  const totalItems = Number(
    rawPagination?.total ??
    rawPagination?.totalItems ??
    rawPagination?.totalRedemptions ??
    rawPagination?.totalCount ??
    rawPagination?.count ??
    rawList.length
  )
  const resolvedTotalPages = Math.max(
    1,
    Number(rawPagination?.totalPages ?? rawPagination?.pages ?? Math.ceil((totalItems || 0) / resolvedLimit)) || 1
  )

  const redemptions = rawList.map((r, idx) => {
    const orderObj = r?.orderId && typeof r.orderId === 'object' ? r.orderId : (r?.order || {})
    const customerObj =
      (r?.customerId && typeof r.customerId === 'object' && r.customerId) ||
      (r?.customer && typeof r.customer === 'object' && r.customer) ||
      (r?.userId && typeof r.userId === 'object' && r.userId) ||
      (r?.user && typeof r.user === 'object' && r.user) ||
      {}
    const vendorObj =
      (r?.vendorId && typeof r.vendorId === 'object' && r.vendorId) ||
      (r?.vendor && typeof r.vendor === 'object' && r.vendor) ||
      {}
    const couponObj =
      (r?.couponId && typeof r.couponId === 'object' && r.couponId) ||
      (r?.coupon && typeof r.coupon === 'object' && r.coupon) ||
      {}

    const orderAmount = Number(r?.orderAmount ?? r?.subtotal ?? r?.cartTotal ?? r?.totalBeforeDiscount ?? orderObj?.subtotal ?? 0) || 0
    const discountAmount = Number(r?.discountAmount ?? r?.discountGiven ?? r?.discount ?? 0) || 0
    const rawFinal = r?.finalAmount ?? r?.finalOrderAmount ?? r?.totalAmount ?? orderObj?.totalAmount
    const finalAmount = rawFinal !== undefined && rawFinal !== null
      ? (Number(rawFinal) || 0)
      : Math.max(0, orderAmount - discountAmount)

    return {
      id: String(r?._id || r?.id || `red-${resolvedPage}-${idx + 1}`),
      orderId: String(
        r?.orderNumber ||
        r?.orderNo ||
        orderObj?.orderNumber ||
        orderObj?.orderNo ||
        (typeof r?.orderId === 'string' ? r.orderId : '') ||
        orderObj?._id ||
        r?._id ||
        '—'
      ),
      customerName: String(r?.customerName || customerObj?.fullName || customerObj?.name || 'Customer'),
      customerEmail: String(r?.customerEmail || customerObj?.email || '—'),
      couponCode: String(r?.couponCode || r?.code || couponObj?.code || couponObj?.couponCode || '—').trim().toUpperCase(),
      orderAmount,
      discountAmount,
      finalAmount,
      vendorName: String(r?.vendorName || vendorObj?.storeName || vendorObj?.shopName || vendorObj?.name || 'Marketplace'),
      redeemedAt: r?.redeemedAt || r?.usedAt || r?.createdAt || r?.date || null,
      orderStatus: String(r?.orderStatus || orderObj?.orderStatus || orderObj?.status || r?.status || 'Confirmed'),
      raw: r,
    }
  })

  return {
    redemptions,
    pagination: {
      page: resolvedPage,
      limit: resolvedLimit,
      total: Number.isFinite(totalItems) ? totalItems : redemptions.length,
      totalPages: resolvedTotalPages,
      hasServerPagination: Boolean(rawPagination),
    },
    message: response?.message || '',
  }
}

/**
 * Loads live Vendors, Products, Categories, Customers, and Orders for searchable applicability selectors
 * and Redemption History cross-referencing.
 */
export const fetchCouponEntityOptions = async () => {
  const [vendorsRes, productsRes, categoriesRes, customersRes, ordersRes] = await Promise.allSettled([
    getAllVendors({ page: 1, limit: 100 }),
    getAllProducts({ page: 1, limit: 100 }),
    getAllCategories({ page: 1, limit: 100 }),
    getAllCustomers({ page: 1, limit: 100 }),
    getAllOrders({ page: 1, limit: 50 }),
  ])

  const unwrapArr = (res, keys) => {
    if (res.status !== 'fulfilled' || !res.value) return []
    const root = res.value?.data?.data || res.value?.data || res.value
    for (const k of keys) {
      if (Array.isArray(root?.[k])) return root[k]
      if (Array.isArray(res.value?.[k])) return res.value[k]
    }
    if (Array.isArray(root)) return root
    return []
  }

  const vendors = unwrapArr(vendorsRes, ['vendors']).map((v) => ({
    id: String(v._id || v.id || v.vendorId || ''),
    name: v.storeName || v.shopName || v.fullName || v.name || 'Vendor',
    sublabel: v.email || v.businessType || 'Marketplace Vendor',
  })).filter((v) => v.id)

  const products = unwrapArr(productsRes, ['products']).map((p) => ({
    id: String(p._id || p.id || ''),
    name: p.productName || p.name || p.title || 'Product',
    sublabel: `${p.categoryId?.name || p.category || 'General'} • ₹${Number(p.price || 0).toLocaleString('en-IN')}`,
    price: Number(p.discountPrice ?? p.price ?? 0),
    vendorName: p.vendorId?.storeName || p.vendorName || p.vendor || 'Marketplace Vendor',
    categoryId: String(p.categoryId?._id || p.categoryId || ''),
  })).filter((p) => p.id)

  const categories = unwrapArr(categoriesRes, ['categories']).map((c) => ({
    id: String(c._id || c.id || ''),
    name: c.name || c.categoryName || c.title || 'Category',
    sublabel: `${c.subCategoryCount ?? 0} subcategories`,
  })).filter((c) => c.id)

  const customers = unwrapArr(customersRes, ['customers', 'users']).map((c) => ({
    id: String(c._id || c.id || ''),
    name: c.fullName || c.name || 'Customer',
    sublabel: c.email || c.mobile || '',
  })).filter((c) => c.id)

  const orders = unwrapArr(ordersRes, ['orders'])

  return { vendors, products, categories, customers, orders }
}
