import {
  createOfferCoupon,
  getAllOffersCoupons,
  getOfferCouponById,
  updateOfferCoupon,
  updateOfferCouponStatus,
  deleteOfferCoupon,
  getAllVendors,
  getAllProducts,
  getAllCategories,
  getAllCustomers,
  getAllOrders,
} from './superAdminService'
import { DEFAULT_COUPON_FORM, resolveCouponLifecycleStatus } from '../utils/couponRules'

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
  const codeKey = String(item.code || item.title || '').trim().toUpperCase()
  const ext = store[idKey] || store[codeKey] || {}

  const parsedNum = typeof item.discount === 'number'
    ? item.discount
    : parseFloat(String(item.discount ?? ext.discountValue ?? '').replace(/[^0-9.]/g, ''))
  const numericDiscount = Number.isNaN(parsedNum) ? Number(ext.discountValue || 0) : parsedNum

  const merged = {
    ...DEFAULT_COUPON_FORM,
    ...ext,
    id: item._id || item.id || `coupon-${index + 1}`,
    _id: item._id,
    srNo: index + 1,
    code: String(item.code || ext.code || item.title || 'COUPON').trim().toUpperCase(),
    title: item.title && item.title !== item.code ? item.title : (ext.title || item.name || item.code || 'Untitled Coupon'),
    description: item.description || ext.description || '',
    image: item.image || item.offerImage || ext.image || '',
    discountType: item.discountType || ext.discountType || 'PERCENTAGE',
    discountValue: String(item.discountValue ?? (numericDiscount || ext.discountValue || '0')),
    discount: `${numericDiscount || ext.discountValue || 0}%`,
    startDate: item.startDate && item.startDate !== '-' ? String(item.startDate).slice(0, 10) : (ext.startDate || ''),
    endDate: item.endDate && item.endDate !== '-' ? String(item.endDate).slice(0, 10) : (ext.endDate || ''),
    startTime: item.startTime || ext.startTime || '00:00',
    endTime: item.endTime || ext.endTime || '23:59',
    status: normalizeBackendStatus(item.status ?? ext.status, 'Inactive'),
    usedCount: Number(item.usedCount ?? item.usageCount ?? ext.usedCount ?? 0),
    totalUsageLimit: String(item.totalUsageLimit ?? item.usageLimit ?? ext.totalUsageLimit ?? '100'),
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

export const fetchAllCoupons = async () => {
  const response = await getAllOffersCoupons({ type: 'COUPON' })
  const data = response?.data?.data || response?.data || response
  let rawCoupons = []
  if (data && typeof data === 'object') {
    if (Array.isArray(data.coupons)) rawCoupons = data.coupons
    else if (Array.isArray(data)) rawCoupons = data.filter((i) => String(i.type || '').toUpperCase() === 'COUPON')
  }
  return {
    coupons: rawCoupons.map((item, idx) => mergeCouponWithExtendedConfig(item, idx)),
    summary: response?.summary || response?.data?.summary || response?.data?.data?.summary || null,
    message: response?.message || '',
  }
}

export const fetchCouponDetailById = async (id) => {
  const res = await getOfferCouponById(id, 'COUPON')
  const detail = res?.data?.data || res?.data || res
  return detail ? mergeCouponWithExtendedConfig(detail, 0) : null
}

export const saveCouponRecord = async (form, editingCoupon = null) => {
  const discountNum =
    form.discountType === 'FREE_SHIPPING'
      ? 0
      : (form.discountType === 'BUY_X_GET_Y' ? Number(form.bxgyRewardDiscountPercent || 100) : Number(form.discountValue || 0))

  const cleanCode = String(form.code || '').trim().toUpperCase()
  const cleanTitle = String(form.title || cleanCode).trim()
  const backendStatus = form.status === 'Draft' ? 'Inactive' : (form.status || 'Active')

  const payload = {
    type: 'COUPON',
    title: cleanCode,
    name: cleanTitle,
    code: cleanCode,
    discount: discountNum,
    discountType: form.discountType,
    discountValue: Number(form.discountValue || 0),
    maxDiscountAmount: form.maxDiscountAmount ? Number(form.maxDiscountAmount) : undefined,
    currency: form.currency || 'INR',
    minCartValue: form.minCartValue ? Number(form.minCartValue) : undefined,
    maxCartValue: form.maxCartValue ? Number(form.maxCartValue) : undefined,
    totalUsageLimit: form.totalUsageLimit ? Number(form.totalUsageLimit) : undefined,
    usageLimitPerCustomer: form.usageLimitPerCustomer ? Number(form.usageLimitPerCustomer) : undefined,
    startDate: form.startDate,
    endDate: form.endDate,
    startTime: form.startTime,
    endTime: form.endTime,
    timeZone: form.timeZone,
    location: form.location || 'Home',
    description: form.description || `${cleanTitle} (${cleanCode})`,
    status: backendStatus,
    ...(form.image ? { image: form.image } : {}),
    ...(form.imageFile ? { imageFile: form.imageFile } : {}),
  }

  let response
  if (editingCoupon) {
    const targetId = editingCoupon._id || editingCoupon.id
    response = await updateOfferCoupon(targetId, payload)
  } else {
    response = await createOfferCoupon(payload)
  }

  const dataObj = response?.data?.data || response?.data || response || {}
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
    coupon: mergeCouponWithExtendedConfig({ ...dataObj, _id: dataObj._id || persistedId, code: cleanCode }, 0),
    message: response?.message || (editingCoupon ? 'Coupon updated successfully.' : 'Coupon created successfully.'),
  }
}

export const toggleCouponActiveStatus = async (coupon) => {
  const id = coupon._id || coupon.id
  const nextActive = resolveCouponLifecycleStatus(coupon) !== 'Active' && String(coupon.status).toLowerCase() !== 'active'
  const res = await updateOfferCouponStatus(id, { type: 'COUPON', status: nextActive })
  const nextStatus = nextActive ? 'Active' : 'Inactive'
  saveExtendedCouponConfig(id, { ...coupon, status: nextStatus })
  saveExtendedCouponConfig(coupon.code, { ...coupon, status: nextStatus })
  appendCouponActivityLog({
    action: nextActive ? 'Coupon Activated' : 'Coupon Deactivated',
    couponCode: coupon.code,
    detail: `Changed status to ${nextStatus}.`,
    tone: nextActive ? 'success' : 'warning',
  })
  return { status: nextStatus, message: res?.message || `Coupon ${nextStatus.toLowerCase()} successfully.` }
}

export const deleteCouponById = async (id, couponCode = '') => {
  const res = await deleteOfferCoupon(id, 'COUPON')
  appendCouponActivityLog({
    action: 'Coupon Deleted',
    couponCode: couponCode || String(id),
    detail: 'Coupon permanently removed by Super Admin.',
    tone: 'danger',
  })
  return res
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
