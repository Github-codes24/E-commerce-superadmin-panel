// Pure business rules, validation, lifecycle status resolution, multi-vendor settlement math,
// and clearly-labeled sample datasets for Coupon Management.
import { isValidDiscountPercentage } from './discountValidation.js'

export const DISCOUNT_TYPES = [
  { value: 'PERCENTAGE', label: 'Percentage Discount' },
  { value: 'FIXED_AMOUNT', label: 'Fixed Amount Discount' },
  { value: 'FREE_SHIPPING', label: 'Free Shipping' },
  { value: 'BUY_X_GET_Y', label: 'Buy X Get Y' },
]

export const DISCOUNT_METHODS = [
  { value: 'MANUAL', label: 'Manual Coupon (Code Required)' },
  { value: 'AUTOMATIC', label: 'Automatic Discount (Auto-Applied)' },
]

export const TIME_ZONES = [
  { value: 'Asia/Kolkata', label: 'IST (Asia/Kolkata, UTC+05:30)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'America/New_York', label: 'EST/EDT (America/New_York)' },
  { value: 'Europe/London', label: 'GMT/BST (Europe/London)' },
  { value: 'Asia/Dubai', label: 'GST (Asia/Dubai, UTC+04:00)' },
]

export const SHIPPING_METHODS = [
  { id: 'standard', label: 'Standard Ground Shipping' },
  { id: 'express', label: 'Express 1–2 Day Shipping' },
  { id: 'same_day', label: 'Same-Day Hyperlocal Delivery' },
  { id: 'pickup', label: 'Store / Hub Pickup' },
]

export const CUSTOMER_GROUPS = [
  { id: 'vip', name: 'VIP Loyalty Members', count: 420 },
  { id: 'first_time', name: 'First-Time Shoppers', count: 1280 },
  { id: 'high_value', name: 'High-AOV Repeat Buyers (₹5,000+)', count: 315 },
  { id: 'app_users', name: 'Mobile App Exclusive Cohort', count: 2140 },
  { id: 'dormant', name: 'Win-Back / Inactive 60+ Days', count: 690 },
]

export const SAMPLE_GEO_DATA = {
  countries: ['India', 'United Arab Emirates', 'Singapore', 'United Kingdom', 'United States'],
  states: [
    'Maharashtra',
    'Delhi NCR',
    'Karnataka',
    'Gujarat',
    'Tamil Nadu',
    'Telangana',
    'West Bengal',
    'Rajasthan',
    'Uttar Pradesh',
  ],
  cities: [
    'Mumbai',
    'Pune',
    'New Delhi',
    'Bengaluru',
    'Ahmedabad',
    'Surat',
    'Chennai',
    'Hyderabad',
    'Kolkata',
    'Jaipur',
  ],
}

export const COUPON_BUSINESS_RULES = [
  { id: 1, title: 'Unique Code Scope', desc: 'Coupon codes must be unique across active marketplace scope (case-insensitive).' },
  { id: 2, title: 'Expiry Enforcement', desc: 'Expired coupons are automatically rejected at cart and checkout.' },
  { id: 3, title: 'Inactive Guard', desc: 'Inactive or Draft coupons cannot be applied by customers.' },
  { id: 4, title: 'Schedule Window', desc: 'Scheduled coupons remain locked until their exact start date & time.' },
  { id: 5, title: 'Cart Value Bounds', desc: 'Minimum and maximum cart subtotals are validated before applying discounts.' },
  { id: 6, title: 'Max Discount Cap', desc: 'Percentage and budget-capped coupons never exceed configured max amounts.' },
  { id: 7, title: 'Global Usage Limit', desc: 'Redemptions stop cleanly when total usage reaches global cap.' },
  { id: 8, title: 'Per-Customer Limit', desc: 'Individual customer redemptions are tracked and capped per account.' },
  { id: 9, title: 'Product & Category Rules', desc: 'Eligible and excluded vendors, products, and categories are verified item-by-item.' },
  { id: 10, title: 'Customer Eligibility', desc: 'New, existing, VIP group, and first-order eligibility rules are checked.' },
  { id: 11, title: 'Geo Restrictions', desc: 'Delivery country, state, city, and postal code are validated before checkout.' },
  { id: 12, title: 'Single Manual Coupon', desc: 'Only one manual coupon code may be applied per order.' },
  { id: 13, title: 'Checkout Revalidation', desc: 'Server revalidates eligibility, stock, and totals immediately prior to payment.' },
  { id: 14, title: 'Concurrent Redemption Locking', desc: 'Atomic DB transactions prevent oversubscribing final remaining uses.' },
  { id: 15, title: 'Payment Failure Release', desc: 'Failed or abandoned payments release temporary coupon reservations after timeout.' },
  { id: 16, title: 'Cancel / Refund Policy', desc: 'Usage restoration on cancellation/refund follows configured restoration policy.' },
  { id: 17, title: 'Order Snapshot Immutability', desc: 'Placed orders preserve the exact coupon terms and discount used at checkout.' },
  { id: 18, title: 'Server-Side Authority', desc: 'All monetary calculations and vendor settlement splits execute on the backend.' },
]

export const DEFAULT_COUPON_FORM = {
  // Section A: Basic Information
  code: '',
  title: '',
  description: '',
  image: '',
  imageFile: null,
  discountMethod: 'MANUAL',
  status: 'Active',

  // Section B: Discount Configuration
  discountType: 'PERCENTAGE',
  discountValue: '',
  maxDiscountAmount: '500',
  currency: 'INR',
  freeShippingEligibility: 'ALL_ELIGIBLE',
  applicableShippingMethods: ['standard'],
  freeShippingGeoNote: '',
  bxgyQualifyingProductId: '',
  bxgyQualifyingProductName: '',
  bxgyQualifyingQty: '2',
  bxgyRewardProductId: '',
  bxgyRewardProductName: '',
  bxgyRewardQty: '1',
  bxgyRewardDiscountPercent: '100',

  // Section C: Purchase Conditions
  minCartValue: '499',
  maxCartValue: '',
  minProductQty: '1',
  maxProductQty: '',

  // Section D: Coupon Applicability (Multi-vendor)
  vendorScope: 'ALL',
  selectedVendorIds: [],
  productScope: 'ALL',
  selectedProductIds: [],
  excludedProductIds: [],
  categoryScope: 'ALL',
  selectedCategoryIds: [],
  excludedCategoryIds: [],
  vendorSettlementMode: 'PROPORTIONAL_ELIGIBLE', // or 'PLATFORM_ABSORBED'

  // Section E: Customer Eligibility
  customerEligibility: 'ALL_CUSTOMERS',
  selectedCustomerIds: [],
  selectedCustomerGroups: [],
  firstOrderOnly: false,

  // Section F: Usage Restrictions
  totalUsageLimit: '100',
  usageLimitPerCustomer: '1',
  maxDiscountBudget: '',
  onePerOrder: true,
  allowWithAutomaticDiscounts: false,
  releaseOnPaymentFailure: true,
  restoreOnCancelRefund: true,

  // Section G: Geographic Restrictions
  geoScope: 'ALL', // ALL | SELECTED
  selectedCountries: ['India'],
  selectedStates: [],
  selectedCities: [],
  postalCodesText: '',

  // Section H: Coupon Validity
  startDate: '',
  startTime: '00:00',
  endDate: '',
  endTime: '23:59',
  timeZone: 'Asia/Kolkata',

  // Section I: Display Settings
  showOnHomepage: true,
  showOnProductPage: true,
  showOnCartPage: true,
  showInCustomerWallet: true,
  allowManualEntry: true,
  enableAutoApply: false,
}

export const normalizeCustomerEligibility = (value) => {
  const eligibility = String(value || '').trim()
  return !eligibility || eligibility === 'ALL' ? 'ALL_CUSTOMERS' : eligibility
}

export const resolveCouponUsageLimit = (coupon = {}, extendedConfig = {}) =>
  coupon.usageLimit ??
  coupon.totalUsageLimit ??
  extendedConfig.usageLimit ??
  extendedConfig.totalUsageLimit ??
  ''

export const isValidCouponUsageLimit = (value) => {
  if (value === '' || value === null || value === undefined) return false
  const usageLimit = Number(value)
  return Number.isInteger(usageLimit) && usageLimit >= 1
}

export const buildCouponUsageLimitPayload = (form) => ({
  usageLimit: Number(form.totalUsageLimit ?? form.usageLimit),
})

export const buildCouponCustomerPayload = (form) => {
  const customerEligibility = normalizeCustomerEligibility(form.customerEligibility)
  return {
    customerEligibility,
    customerIds: customerEligibility === 'SELECTED_CUSTOMERS' && Array.isArray(form.selectedCustomerIds)
      ? form.selectedCustomerIds
      : [],
  }
}

export const generateUniqueCouponCode = (existingCodes = [], prefix = 'SN4U') => {
  const taken = new Set(existingCodes.map((c) => String(c || '').trim().toUpperCase()))
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let attempt = 0; attempt < 25; attempt++) {
    let suffix = ''
    for (let i = 0; i < 6; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    const candidate = `${prefix}-${suffix}`
    if (!taken.has(candidate)) return candidate
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`
}

export const parseCouponDateTime = (dateStr, timeStr = '00:00') => {
  if (!dateStr || dateStr === '-' || dateStr === 'N/A') return null
  const cleanDate = String(dateStr).trim().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    const parsed = new Date(dateStr)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  const cleanTime = /^\d{2}:\d{2}/.test(String(timeStr || '')) ? String(timeStr).slice(0, 5) : '00:00'
  const dt = new Date(`${cleanDate}T${cleanTime}:00`)
  return Number.isNaN(dt.getTime()) ? null : dt
}

export const resolveCouponLifecycleStatus = (coupon, nowMs = Date.now()) => {
  if (!coupon) return 'Inactive'
  const rawStatus = String(coupon.status || '').trim().toLowerCase()
  if (rawStatus === 'draft') return 'Draft'
  if (rawStatus === 'inactive' || rawStatus === 'disabled' || coupon.status === false) {
    return 'Inactive'
  }

  const startDt = parseCouponDateTime(coupon.startDate, coupon.startTime || '00:00')
  const endDt = parseCouponDateTime(coupon.endDate, coupon.endTime || '23:59')

  if (endDt && endDt.getTime() < nowMs) {
    return 'Expired'
  }
  if (startDt && startDt.getTime() > nowMs) {
    return 'Scheduled'
  }
  if (rawStatus === 'scheduled' || rawStatus === 'sheduled') return 'Scheduled'
  if (rawStatus === 'expired') return 'Expired'
  return 'Active'
}

export const formatDiscountSummary = (coupon) => {
  const type = String(coupon?.discountType || 'PERCENTAGE').toUpperCase()
  const val = Number(coupon?.discountValue ?? parseFloat(String(coupon?.discount || '').replace(/[^0-9.]/g, ''))) || 0
  if (type === 'FIXED_AMOUNT') {
    const symbol = coupon?.currency === 'USD' ? '$' : '₹'
    return `${symbol}${val.toLocaleString('en-IN')} OFF`
  }
  if (type === 'FREE_SHIPPING') {
    return 'Free Shipping'
  }
  if (type === 'BUY_X_GET_Y') {
    const x = Number(coupon?.bxgyQualifyingQty) || 1
    const y = Number(coupon?.bxgyRewardQty) || 1
    const pct = Number(coupon?.bxgyRewardDiscountPercent ?? 100)
    return `Buy ${x} Get ${y}${pct === 100 ? ' Free' : ` (${pct}% off)`}`
  }
  return `${val}% OFF`
}

export const getDiscountTypeLabel = (discountType) => {
  const found = DISCOUNT_TYPES.find((d) => d.value === String(discountType || 'PERCENTAGE').toUpperCase())
  return found ? found.label : 'Percentage Discount'
}

export const validateCouponForm = (form, existingCoupons = [], editingId = null) => {
  const errors = {}
  const cleanCode = String(form.code || '').trim().toUpperCase()
  const cleanTitle = String(form.title || '').trim()

  if (!cleanCode) {
    errors.code = 'Coupon code is required.'
  } else if (!/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) {
    errors.code = 'Use 3–32 uppercase letters, numbers, hyphens, or underscores.'
  } else {
    const duplicate = existingCoupons.find((c) => {
      const cId = String(c._id || c.id || '')
      if (editingId && cId === String(editingId)) return false
      return String(c.code || '').trim().toUpperCase() === cleanCode
    })
    if (duplicate) {
      errors.code = `Coupon code "${cleanCode}" already exists. Codes must be unique.`
    }
  }

  if (!cleanTitle) {
    errors.title = 'Coupon title is required.'
  } else if (cleanTitle.length < 3) {
    errors.title = 'Coupon title must be at least 3 characters.'
  }

  if (!String(form.customerEligibility || '').trim()) {
    errors.customerEligibility = 'Select an eligible customer segment.'
  }

  const dType = String(form.discountType || 'PERCENTAGE').trim().toUpperCase()
  if (dType === 'PERCENTAGE') {
    if (!isValidDiscountPercentage(form.discountValue)) {
      errors.discountValue = 'Percentage must be greater than zero and at most 100.'
    }
    if (form.maxDiscountAmount !== '' && Number(form.maxDiscountAmount) < 0) {
      errors.maxDiscountAmount = 'Maximum discount amount cannot be negative.'
    }
  } else if (dType === 'FIXED_AMOUNT') {
    const amt = Number(form.discountValue)
    if (!Number.isFinite(amt) || amt <= 0) {
      errors.discountValue = 'Enter a fixed discount amount greater than 0.'
    }
  } else if (dType === 'BUY_X_GET_Y') {
    if (!Number(form.bxgyQualifyingQty) || Number(form.bxgyQualifyingQty) < 1) {
      errors.bxgyQualifyingQty = 'Qualifying quantity must be at least 1.'
    }
    if (!Number(form.bxgyRewardQty) || Number(form.bxgyRewardQty) < 1) {
      errors.bxgyRewardQty = 'Reward quantity must be at least 1.'
    }
    const rPct = Number(form.bxgyRewardDiscountPercent)
    if (!Number.isFinite(rPct) || rPct <= 0 || rPct > 100) {
      errors.bxgyRewardDiscountPercent = 'Reward discount % must be between 1 and 100.'
    }
  }

  if (form.minCartValue !== '' && Number(form.minCartValue) < 0) {
    errors.minCartValue = 'Minimum cart value cannot be negative.'
  }

  if (form.vendorScope === 'SELECTED' && (!form.selectedVendorIds || form.selectedVendorIds.length === 0)) {
    errors.selectedVendorIds = 'Select at least one vendor or switch to All Vendors.'
  }
  if (form.productScope === 'SELECTED' && (!form.selectedProductIds || form.selectedProductIds.length === 0)) {
    errors.selectedProductIds = 'Select at least one product.'
  }
  if (form.categoryScope === 'SELECTED' && (!form.selectedCategoryIds || form.selectedCategoryIds.length === 0)) {
    errors.selectedCategoryIds = 'Select at least one category.'
  }

  if (form.customerEligibility === 'SELECTED_CUSTOMERS' && (!form.selectedCustomerIds || form.selectedCustomerIds.length === 0)) {
    errors.selectedCustomerIds = 'Select at least one eligible customer.'
  }
  if (form.customerEligibility === 'SELECTED_GROUPS' && (!form.selectedCustomerGroups || form.selectedCustomerGroups.length === 0)) {
    errors.selectedCustomerGroups = 'Select at least one customer group.'
  }

  if (!isValidCouponUsageLimit(form.totalUsageLimit ?? form.usageLimit)) {
    errors.totalUsageLimit = 'Usage limit must be a whole number of at least 1.'
  }
  if (form.usageLimitPerCustomer !== '' && Number(form.usageLimitPerCustomer) < 1) {
    errors.usageLimitPerCustomer = 'Per-customer usage limit must be at least 1.'
  }

  if (!form.startDate) {
    errors.startDate = 'Start date is required.'
  }
  if (!form.endDate) {
    errors.endDate = 'End date is required.'
  }
  if (form.startDate && form.endDate) {
    const startDt = parseCouponDateTime(form.startDate, form.startTime || '00:00')
    const endDt = parseCouponDateTime(form.endDate, form.endTime || '23:59')
    if (startDt && endDt && endDt.getTime() < startDt.getTime()) {
      errors.endDate = 'End date & time cannot be earlier than start date & time.'
    }
  }

  return errors
}

/**
 * Evaluates all checkout business rules and calculates multi-vendor settlement allocation.
 */
export const evaluateCouponAndMultiVendorSplit = (coupon, context = {}) => {
  const {
    cartItems = [
      { id: 'item-1', name: 'Vendor A Item', vendorName: 'Urban Looms', subtotal: 1200, eligible: true },
      { id: 'item-2', name: 'Vendor B Item', vendorName: 'Apex Electronics', subtotal: 800, eligible: true },
    ],
    isNewCustomer = false,
    customerRedemptions = 0,
    country = 'India',
  } = context

  const lifecycle = resolveCouponLifecycleStatus(coupon)
  const totalCart = cartItems.reduce((sum, item) => sum + Number(item.subtotal || 0), 0)
  const eligibleSubtotal = cartItems
    .filter((item) => item.eligible !== false)
    .reduce((sum, item) => sum + Number(item.subtotal || 0), 0)

  const reasons = []
  if (lifecycle === 'Inactive' || lifecycle === 'Draft') reasons.push('Coupon is inactive or in draft state.')
  if (lifecycle === 'Scheduled') reasons.push('Coupon has not started yet.')
  if (lifecycle === 'Expired') reasons.push('Coupon has expired.')

  const minCart = Number(coupon?.minCartValue) || 0
  const maxCart = coupon?.maxCartValue ? Number(coupon.maxCartValue) : null
  if (minCart > 0 && totalCart < minCart) reasons.push(`Cart subtotal ₹${totalCart} is below minimum ₹${minCart}.`)
  if (maxCart && totalCart > maxCart) reasons.push(`Cart subtotal ₹${totalCart} exceeds maximum ₹${maxCart}.`)

  const totalLimit = coupon?.totalUsageLimit ? Number(coupon.totalUsageLimit) : null
  const usedCount = Number(coupon?.usedCount || 0)
  if (totalLimit && usedCount >= totalLimit) reasons.push('Global coupon usage limit has been reached.')

  const perUserLimit = coupon?.usageLimitPerCustomer ? Number(coupon.usageLimitPerCustomer) : null
  if (perUserLimit && customerRedemptions >= perUserLimit) reasons.push('Per-customer usage limit exceeded.')

  if (coupon?.customerEligibility === 'NEW' && !isNewCustomer) reasons.push('Valid for new customers only.')
  if (coupon?.firstOrderOnly && !isNewCustomer) reasons.push('Restricted to first-order purchases.')
  if (
    coupon?.geoScope === 'SELECTED' &&
    Array.isArray(coupon.selectedCountries) &&
    coupon.selectedCountries.length > 0 &&
    !coupon.selectedCountries.includes(country)
  ) {
    reasons.push(`Not valid in ${country}.`)
  }
  if (eligibleSubtotal <= 0) reasons.push('No eligible items in cart match vendor/category restrictions.')

  let discountAmount = 0
  const dType = String(coupon?.discountType || 'PERCENTAGE').toUpperCase()
  const dVal = Number(coupon?.discountValue ?? 0)
  if (dType === 'PERCENTAGE') {
    discountAmount = (eligibleSubtotal * dVal) / 100
    const maxCap = coupon?.maxDiscountAmount ? Number(coupon.maxDiscountAmount) : null
    if (maxCap && maxCap > 0) discountAmount = Math.min(discountAmount, maxCap)
  } else if (dType === 'FIXED_AMOUNT') {
    discountAmount = Math.min(eligibleSubtotal, dVal)
  } else if (dType === 'FREE_SHIPPING') {
    discountAmount = 99
  } else if (dType === 'BUY_X_GET_Y') {
    const rewardPct = Number(coupon?.bxgyRewardDiscountPercent ?? 100)
    discountAmount = Math.min(eligibleSubtotal, Math.round((eligibleSubtotal * 0.25 * rewardPct) / 100))
  }

  discountAmount = Math.round(discountAmount * 100) / 100
  const isPlatformAbsorbed = coupon?.vendorSettlementMode === 'PLATFORM_ABSORBED'

  const allocations = cartItems.map((item) => {
    const share = item.eligible !== false && eligibleSubtotal > 0 ? item.subtotal / eligibleSubtotal : 0
    const itemDiscount = Math.round(discountAmount * share * 100) / 100
    const vendorDeducted = isPlatformAbsorbed ? 0 : itemDiscount
    return {
      ...item,
      itemDiscount,
      vendorShareDeducted: vendorDeducted,
      platformAbsorbed: isPlatformAbsorbed ? itemDiscount : 0,
      netVendorSettlement: Math.max(0, item.subtotal - vendorDeducted),
    }
  })

  return {
    valid: reasons.length === 0,
    lifecycle,
    reasons,
    totalCart,
    eligibleSubtotal,
    discountAmount,
    finalPayable: Math.max(0, totalCart - discountAmount),
    allocations,
  }
}

export const buildSampleRedemptionsForCoupons = (coupons = []) => {
  const baseCodes = coupons.length > 0
    ? coupons.map((c) => c.code)
    : ['WELCOME15', 'FESTIVE500', 'FREESHIP499', 'VIP20']

  const rows = [
    {
      id: 'red-101',
      orderId: '#ORD-98412',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav.sharma@example.com',
      couponCode: baseCodes[0] || 'WELCOME15',
      orderAmount: 2499,
      discountAmount: 375,
      finalAmount: 2124,
      vendorName: 'Urban Looms Official',
      redeemedAt: '2026-12-15T14:22:00Z',
      orderStatus: 'Delivered',
    },
    {
      id: 'red-102',
      orderId: '#ORD-98409',
      customerName: 'Priya Nair',
      customerEmail: 'priya.nair@example.com',
      couponCode: baseCodes[1 % baseCodes.length] || 'FESTIVE500',
      orderAmount: 4200,
      discountAmount: 500,
      finalAmount: 3700,
      vendorName: 'Apex Electronics Hub',
      redeemedAt: '2026-12-15T11:05:00Z',
      orderStatus: 'Shipped',
    },
    {
      id: 'red-103',
      orderId: '#ORD-98395',
      customerName: 'Rohan Mehta',
      customerEmail: 'rohan.mehta@example.com',
      couponCode: baseCodes[2 % baseCodes.length] || 'FREESHIP499',
      orderAmount: 1350,
      discountAmount: 99,
      finalAmount: 1251,
      vendorName: 'Multi-Vendor (2 Stores)',
      redeemedAt: '2026-12-14T18:40:00Z',
      orderStatus: 'Processing',
    },
    {
      id: 'red-104',
      orderId: '#ORD-98381',
      customerName: 'Sneha Kulkarni',
      customerEmail: 'sneha.k@example.com',
      couponCode: baseCodes[0] || 'WELCOME15',
      orderAmount: 3100,
      discountAmount: 465,
      finalAmount: 2635,
      vendorName: 'Aura Home Decor',
      redeemedAt: '2026-12-13T16:15:00Z',
      orderStatus: 'Delivered',
    },
    {
      id: 'red-105',
      orderId: '#ORD-98366',
      customerName: 'Vikram Joshi',
      customerEmail: 'vikram.joshi@example.com',
      couponCode: baseCodes[3 % baseCodes.length] || 'VIP20',
      orderAmount: 5800,
      discountAmount: 900,
      finalAmount: 4900,
      vendorName: 'Vastra Couture Studio',
      redeemedAt: '2026-12-12T09:50:00Z',
      orderStatus: 'Cancelled',
    },
    {
      id: 'red-106',
      orderId: '#ORD-98340',
      customerName: 'Ananya Verma',
      customerEmail: 'ananya.v@example.com',
      couponCode: baseCodes[1 % baseCodes.length] || 'FESTIVE500',
      orderAmount: 2999,
      discountAmount: 500,
      finalAmount: 2499,
      vendorName: 'Glow & Care Essentials',
      redeemedAt: '2026-12-10T15:10:00Z',
      orderStatus: 'Delivered',
    },
  ]

  return rows.map((row) => ({ ...row, isSample: true }))
}

export const buildSampleActivitiesForCoupons = (coupons = []) => {
  const firstCode = coupons[0]?.code || 'WELCOME15'
  const secondCode = coupons[1]?.code || firstCode
  return [
    {
      id: 'act-1',
      action: 'Coupon Redeemed',
      couponCode: firstCode,
      actor: 'Customer Checkout (#ORD-98412)',
      detail: 'Applied ₹375 discount; settled proportionally across 1 vendor.',
      timestamp: '2026-12-15T14:22:00Z',
      tone: 'success',
    },
    {
      id: 'act-2',
      action: 'Usage Limit Updated',
      couponCode: secondCode,
      actor: 'Super Admin',
      detail: 'Increased global redemption limit from 100 to 250 uses.',
      timestamp: '2026-12-14T11:30:00Z',
      tone: 'purple',
    },
    {
      id: 'act-3',
      action: 'Reservation Released',
      couponCode: firstCode,
      actor: 'Checkout Guard',
      detail: 'Released temporary hold after payment gateway timeout on #ORD-98399.',
      timestamp: '2026-12-13T19:05:00Z',
      tone: 'warning',
    },
    {
      id: 'act-4',
      action: 'Coupon Activated',
      couponCode: secondCode,
      actor: 'Super Admin',
      detail: 'Published coupon to Cart Page & Customer Coupon Wallet.',
      timestamp: '2026-12-11T09:15:00Z',
      tone: 'info',
    },
  ]
}

export const MONTHLY_USAGE_SAMPLE_SERIES = [
  { month: 'Jul', redemptions: 128, discountGiven: 38400, revenue: 312000 },
  { month: 'Aug', redemptions: 164, discountGiven: 49200, revenue: 405000 },
  { month: 'Sep', redemptions: 192, discountGiven: 57600, revenue: 478000 },
  { month: 'Oct', redemptions: 268, discountGiven: 84500, revenue: 695000 },
  { month: 'Nov', redemptions: 345, discountGiven: 118400, revenue: 940000 },
  { month: 'Dec', redemptions: 312, discountGiven: 106800, revenue: 882000 },
]

export const exportRowsToCsv = (filename, headers, rows) => {
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`
  const csv = [headers, ...rows].map((row) => row.map(escape).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
