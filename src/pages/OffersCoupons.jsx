import React, { useState, useRef, useEffect, useCallback } from 'react'
import {
  Tag,
  Ticket,
  CheckCircle2,
  Clock,
  Search,
  ChevronDown,
  Plus,
  Eye,
  Edit,
  Trash2,
  X,
  Upload,
  Calendar,
  ChevronLeft,
  MapPin,
  Percent,
  AlertCircle,
  Loader2,
  RotateCw,
  Zap,
} from 'lucide-react'
import { createOfferCoupon, getAllOffersCoupons, getOfferCouponById, updateOfferCoupon, updateOfferCouponStatus, deleteOfferCoupon, getAllCategories, getLimitedTimeDeals } from '../services/superAdminService'
import RichTextEditor from '../components/RichTextEditor'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import CouponManagementWorkspace from '../components/coupons/CouponManagementWorkspace'
import './OffersCoupons.css'

const INITIAL_COUPONS = [
  {
    id: 101,
    srNo: 1,
    code: 'SUMMER25',
    discount: '25%',
    startDate: '2026-06-01',
    endDate: '2026-06-11',
    status: 'Sheduled',
    location: 'Home',
  },
  {
    id: 102,
    srNo: 4,
    code: 'OLDCODE',
    discount: '15%',
    startDate: '2026-05-11',
    endDate: '2026-05-25',
    status: 'Ending',
    location: 'Home',
  },
  {
    id: 103,
    srNo: 5,
    code: 'WELCOME10',
    discount: '10%',
    startDate: '-',
    endDate: '-',
    status: 'Active',
    location: 'Home',
  },
  {
    id: 104,
    srNo: 6,
    code: 'SAVE50',
    discount: '50%',
    startDate: '2026-07-01',
    endDate: '2026-07-15',
    status: 'Active',
    location: 'Home',
  },
  {
    id: 105,
    srNo: 7,
    code: 'FESTIVE30',
    discount: '30%',
    startDate: '2026-10-01',
    endDate: '2026-10-15',
    status: 'Sheduled',
    location: 'Home',
  },
  {
    id: 106,
    srNo: 8,
    code: 'HOLIDAY15',
    discount: '15%',
    startDate: '2026-12-15',
    endDate: '2026-12-31',
    status: 'Sheduled',
    location: 'Home',
  },
  {
    id: 107,
    srNo: 9,
    code: 'FREESHIP',
    discount: 'Free Delivery',
    startDate: '-',
    endDate: '-',
    status: 'Active',
    location: 'Home',
  },
  {
    id: 108,
    srNo: 10,
    code: 'CASHBACK10',
    discount: '10% Cashback',
    startDate: '2026-06-15',
    endDate: '2026-07-15',
    status: 'Ending',
    location: 'Home',
  },
]

const resolveOfferImageUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  const clean = rawUrl.trim()
  if (!clean || clean.includes('photo-1505740420928-5e560c06d30e')) return ''
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:') ||
    clean.startsWith('blob:')
  ) {
    return clean
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
  const origin = apiBase.replace(/\/api\/?$/, '')
  return `${origin}${clean.startsWith('/') ? clean : `/${clean}`}`
}

const extractOfferImage = (item, fallback = '') => {
  const candidates = [item?.image, item?.offerImage, item?.banner, item?.imageUrl, item?.offerBanner, fallback]
  for (const candidate of candidates) {
    const rawUrl = candidate && typeof candidate === 'object' ? (candidate.url || candidate.secure_url || '') : candidate
    const resolved = resolveOfferImageUrl(rawUrl)
    if (resolved) return resolved
  }
  return ''
}

const normalizeOfferStatus = (status, fallback = 'Active') => {
  if (typeof status === 'boolean') return status ? 'Active' : 'Inactive'
  if (typeof status === 'string') {
    const s = status.trim().toUpperCase()
    if (s === 'ACTIVE' || s === 'TRUE') return 'Active'
    if (s === 'INACTIVE' || s === 'FALSE') return 'Inactive'
    if (s === 'SCHEDULED' || s === 'SHEDULED') return 'Scheduled'
    if (s === 'ENDING') return 'Ending'
    if (status.trim()) return status.trim()
  }
  return fallback
}

const formatDateInput = (val, fallback) => {
  if (!val || val === '-') return fallback
  const s = String(val).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10)
  const parsed = new Date(s)
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().split('T')[0]
  return fallback
}

const MAX_DESCRIPTION_LENGTH = 20000
const MAX_ACTIVE_EXCLUSIVE_OFFERS = 3
const EXCLUSIVE_LIMIT_MESSAGE = 'Maximum 3 active Exclusive Offers are allowed.'

const getTodayDateString = (referenceDate = new Date()) => {
  const year = referenceDate.getFullYear()
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0')
  const day = String(referenceDate.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const isSpecialOfferItem = (item) => {
  if (item?.isExclusive === false || item?.isExclusive === 'false') return false
  if (item?.exclusive === false || item?.exclusive === 'false') return false
  return item?.isExclusive === true ||
    item?.isExclusive === 'true' ||
    item?.exclusive === true ||
    item?.exclusive === 'true' ||
    item?.kind === 'EXCLUSIVE_OFFER' ||
    item?.offerType === 'EXCLUSIVE'
}

const isEligibleActiveExclusiveOffer = (offer, todayStr = getTodayDateString()) => {
  if (!isSpecialOfferItem(offer)) return false
  const normalizedStatus = normalizeOfferStatus(offer?.status, 'Inactive')
  if (normalizedStatus !== 'Active' && normalizedStatus !== 'Ending') return false
  const startStr = formatDateInput(offer?.startDate, '')
  const endStr = formatDateInput(offer?.endDate, '')
  if (startStr && startStr > todayStr) return false
  if (endStr && endStr < todayStr) return false
  return true
}

const countEligibleActiveExclusiveOffers = (offers = [], summary = null, { isFilteredByExclusive = false, excludeId = null, todayStr = getTodayDateString() } = {}) => {
  const safeList = Array.isArray(offers) ? offers : []
  const localCount = safeList.filter((offer) => {
    const id = offer?._id || offer?.id
    if (excludeId && id && String(id) === String(excludeId)) return false
    return isEligibleActiveExclusiveOffer(offer, todayStr)
  }).length

  if (!isFilteredByExclusive && safeList.length > 0) {
    return localCount
  }

  if (typeof summary?.activeExclusiveOffers === 'number') {
    return Math.max(0, summary.activeExclusiveOffers)
  }

  return localCount
}

const extractFieldError = (err, field) => {
  const fieldErr = err?.response?.data?.errors?.[field]
  if (!fieldErr) return ''
  if (Array.isArray(fieldErr)) return fieldErr.filter(Boolean).join(', ')
  if (typeof fieldErr === 'object') return fieldErr.message || JSON.stringify(fieldErr)
  return String(fieldErr)
}

const extractCategoriesFromResponse = (res) => {
  const candidates = [
    res?.data?.categories,
    res?.data?.data?.categories,
    res?.data?.data,
    res?.data,
    res?.categories,
    res?.message?.categories,
    res?.message?.data,
    res?.message,
    res,
  ]
  const rawList = candidates.find(Array.isArray) || []
  const seen = new Set()
  const normalized = []

  rawList.forEach((cat) => {
    if (!cat || typeof cat !== 'object') return
    if (cat.isDeleted === true || cat.isActive === false) return
    const statusStr = String(cat.status || '').trim().toUpperCase()
    if (statusStr === 'INACTIVE') return
    const id = String(cat._id || cat.id || '').trim()
    const name = String(cat.name || cat.categoryName || cat.title || '').trim()
    if (!id || !name || seen.has(id)) return
    seen.add(id)
    normalized.push({
      id,
      name,
      slug: cat.slug || '',
    })
  })

  return normalized.sort((a, b) => a.name.localeCompare(b.name))
}

const resolveOfferCategorySelection = (item) => {
  if (!item || typeof item !== 'object') return ''
  const targetObj = item.targetCategory && typeof item.targetCategory === 'object' ? item.targetCategory : null
  const targetId = targetObj?._id || targetObj?.id || (typeof item.targetCategory === 'string' ? item.targetCategory.trim() : '')
  if (targetId) return String(targetId)

  if (Array.isArray(item.categories) && item.categories.length > 0) {
    const first = item.categories[0]
    const firstId = (first && typeof first === 'object') ? (first._id || first.id) : first
    if (firstId) return String(firstId).trim()
  }

  const legacyId = item.categoryId && typeof item.categoryId === 'object'
    ? (item.categoryId._id || item.categoryId.id)
    : item.categoryId
  if (legacyId) return String(legacyId).trim()

  const appType = String(item.applicableCategoriesType || '').trim().toUpperCase()
  if (appType === 'ALL' || item.targetCategory === null || (Array.isArray(item.categories) && item.categories.length === 0)) {
    return 'ALL'
  }
  return ''
}

const resolveOfferCategoryLabel = (item, categoryMap = new Map()) => {
  if (!item || typeof item !== 'object') return 'All Categories'
  const appType = String(item.applicableCategoriesType || '').trim().toUpperCase()
  const targetObj = item.targetCategory && typeof item.targetCategory === 'object' ? item.targetCategory : null
  if (targetObj?.name || targetObj?.categoryName) {
    return targetObj.name || targetObj.categoryName
  }
  if (Array.isArray(item.categories) && item.categories.length > 0) {
    const first = item.categories[0]
    if (first && typeof first === 'object' && (first.name || first.categoryName)) {
      return first.name || first.categoryName
    }
    const firstId = String((first && typeof first === 'object') ? (first._id || first.id) : first || '').trim()
    if (firstId && categoryMap.has(firstId)) return categoryMap.get(firstId)
  }
  const targetId = typeof item.targetCategory === 'string' ? item.targetCategory.trim() : ''
  if (targetId && categoryMap.has(targetId)) return categoryMap.get(targetId)
  if (appType === 'ALL' || item.targetCategory === null) return 'All Categories'
  return 'All Categories'
}

const buildOfferCategoryFields = (applicableCategory) => {
  const isAll = applicableCategory === 'ALL'
  return {
    applicableCategoriesType: isAll ? 'ALL' : 'SPECIFIC',
    categories: isAll ? [] : [applicableCategory],
    targetCategory: isAll ? null : applicableCategory,
  }
}

/* ─────────────────────────────────────────
   Helper: Format Date as "Jun 1 2026"
───────────────────────────────────────── */
const formatDateNoComma = (dateStr) => {
  if (!dateStr || dateStr === '-') return '-'
  const dateObj = new Date(dateStr)
  if (isNaN(dateObj)) return dateStr
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${months[dateObj.getMonth()]} ${dateObj.getDate()} ${dateObj.getFullYear()}`
}

/* ─────────────────────────────────────────
   Countdown Timer Component for Scheduled items
───────────────────────────────────────── */
function CountdownTimer({ targetDate }) {
  const calculateTimeLeft = () => {
    if (!targetDate || targetDate === '-') {
      return { days: 0, hours: 0, minutes: 0, seconds: 0 }
    }
    const difference = +new Date(targetDate) - +new Date()
    let timeLeft = {}

    if (difference > 0) {
      timeLeft = {
        days: Math.floor(difference / (1000 * 60 * 60 * 24)),
        hours: Math.floor((difference / (1000 * 60 * 60)) % 24),
        minutes: Math.floor((difference / 1000 / 60) % 60),
        seconds: Math.floor((difference / 1000) % 60),
      }
    } else {
      timeLeft = { days: 0, hours: 0, minutes: 0, seconds: 0 }
    }
    return timeLeft
  }

  const [timeLeft, setTimeLeft] = React.useState(calculateTimeLeft())

  React.useEffect(() => {
    // Initial run
    setTimeLeft(calculateTimeLeft())
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft())
    }, 1000)
    return () => clearInterval(timer)
  }, [targetDate])

  return (
    <div className="countdown-timer-banner">
      <span className="timer-label">Starts In:</span>
      <div className="timer-digits-row">
        <div className="timer-digit-box">
          <span className="digit-num">{timeLeft.days}</span>
          <span className="digit-lbl">Days</span>
        </div>

        <div className="timer-digit-box">
          <span className="digit-num">{timeLeft.hours}</span>
          <span className="digit-lbl">Hrs</span>
        </div>
        <div className="timer-digit-box">
          <span className="digit-num">{timeLeft.minutes}</span>
          <span className="digit-lbl">Mins</span>
        </div>
        <div className="timer-digit-box">
          <span className="digit-num">{timeLeft.seconds}</span>
          <span className="digit-lbl">Secs</span>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────
   View Details Sub-View for Offers
───────────────────────────────────────── */
function ViewOfferDetail({ offer, loading, onToggleStatus, onBack }) {
  const tagsList = Array.isArray(offer.tags)
    ? offer.tags.map((t) => String(t).trim()).filter(Boolean)
    : (typeof offer.tags === 'string' && offer.tags.trim()
        ? offer.tags.split(',').map((t) => t.trim()).filter(Boolean)
        : [])

  return (
    <div className="view-offer-detail-container">
      {/* Detail Header */}
      <div className="view-offer-header">
        <button className="back-circle-btn" onClick={onBack} aria-label="Back to offers list">
          <ChevronLeft style={{ width: '18px', height: '18px' }} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2>View Offer</h2>
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#2e7d32', fontWeight: 500 }}>
              <Loader2 className="btn-spinner" size={16} />
              <span>Fetching latest details...</span>
            </div>
          )}
        </div>
      </div>

      <div className="offer-detail-main-layout">
        {/* Left Column */}
        <div className="offer-detail-left-col">
          {offer.image ? (
            <div className="detail-banner-card">
              <img src={offer.image} alt={offer.name} className="detail-banner-img" />
            </div>
          ) : (
            <div className="detail-banner-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80px', background: '#f8fafc', border: '1px dashed #cfd8dc', color: '#90a4ae', fontSize: '13px', borderRadius: '8px' }}>
              <span>No image uploaded</span>
            </div>
          )}

          <div className="detail-info-card">
            <h3>Offer Details</h3>
            
            <div className="detail-field-row">
              <div className="detail-field-left">
                <Tag className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
                <span className="field-label">Offer Name</span>
              </div>
              <span className="field-value">{offer.name}</span>
            </div>

            <div className="detail-field-row">
              <div className="detail-field-left">
                <Percent className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
                <span className="field-label">Value</span>
              </div>
              <span className="field-value">{offer.value}</span>
            </div>

            <div className="detail-field-row">
              <div className="detail-field-left">
                <MapPin className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
                <span className="field-label">Location</span>
              </div>
              <span className="field-value">{offer.location}</span>
            </div>

            <div className="detail-field-row">
              <div className="detail-field-left">
                <Calendar className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
                <span className="field-label">Start Date</span>
              </div>
              <span className="field-value">{formatDateNoComma(offer.startDate)}</span>
            </div>

            <div className="detail-field-row">
              <div className="detail-field-left">
                <Calendar className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
                <span className="field-label">End Date</span>
              </div>
              <span className="field-value">{formatDateNoComma(offer.endDate)}</span>
            </div>

          </div>

          {offer.status && (offer.status.toLowerCase() === 'sheduled' || offer.status.toLowerCase() === 'scheduled') && (
            <CountdownTimer targetDate={offer.startDate} />
          )}
        </div>

        {/* Right Column */}
        <div className="offer-detail-right-col">
          <div className="right-col-header-info">
            <div className="right-col-meta">
              <span className="offer-brand-subtitle">{offer.subtitle || 'Promo'}</span>
              {isSpecialOfferItem(offer) && (
                <span style={{
                  display: 'inline-block',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: '#e8f5e9',
                  color: '#2e7d32',
                  fontSize: '11px',
                  fontWeight: 700,
                }}>
                  Exclusive
                </span>
              )}
              <span
                className={`offer-status-badge ${offer.status ? offer.status.toLowerCase() : 'inactive'}`}
                onClick={() => onToggleStatus && onToggleStatus(offer)}
                title="Click to toggle status (Active/Inactive)"
                style={{ cursor: onToggleStatus ? 'pointer' : 'default' }}
              >
                {offer.status}
              </span>
            </div>
            <h2>{offer.name}</h2>
            <div
              className="offer-desc-text rte-preview-box"
              dangerouslySetInnerHTML={{
                __html: offer.description || '<p>No description</p>',
              }}
            />
          </div>

          <div className="additional-info-card">
            <h3>Additional Information</h3>
            <div className="info-tags-section">
              <span className="info-section-title">Tag</span>
              <div className="info-tags-list">
                {tagsList.map((tag, idx) => (
                  <span key={idx} className="info-tag-badge">
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="info-availability-section">
              <span className="info-section-title">Availability</span>
              <span className="availability-status">In Stock</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────
   View Details Sub-View for Coupons
───────────────────────────────────────── */
function ViewCouponDetail({ coupon, loading, onToggleStatus, onBack }) {
  return (
    <div className="view-offer-detail-container">
      {/* Detail Header */}
      <div className="view-offer-header">
        <button className="back-circle-btn" onClick={onBack} aria-label="Back to coupons list">
          <ChevronLeft style={{ width: '18px', height: '18px' }} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <h2>View Coupons</h2>
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#2e7d32', fontWeight: 500 }}>
              <Loader2 className="btn-spinner" size={16} />
              <span>Fetching latest details...</span>
            </div>
          )}
        </div>
      </div>

      <div className="coupon-detail-main-layout">
        {/* Top Header Card */}
        <div className="coupon-header-banner-card">
          <div className="coupon-code-meta-left">
            <div className="coupon-icon-rounded-bg">
              <Ticket style={{ width: '20px', height: '20px', color: '#9c27b0' }} />
            </div>
            <span className="coupon-banner-code-txt">{coupon.code}</span>
          </div>
          <span
            className={`offer-status-badge ${coupon.status ? coupon.status.toLowerCase() : 'inactive'}`}
            onClick={() => onToggleStatus && onToggleStatus(coupon)}
            title="Click to toggle status (Active/Inactive)"
            style={{ cursor: onToggleStatus ? 'pointer' : 'default' }}
          >
            {coupon.status}
          </span>
        </div>

        {coupon.status && (coupon.status.toLowerCase() === 'sheduled' || coupon.status.toLowerCase() === 'scheduled') && (
          <CountdownTimer targetDate={coupon.startDate} />
        )}

        {/* Bottom Details Card */}
        <div className="detail-info-card" style={{ marginTop: '20px' }}>
          <h3>Coupon Details</h3>

          <div className="detail-field-row">
            <div className="detail-field-left">
              <Tag className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
              <span className="field-label">Coupon Code</span>
            </div>
            <span className="field-value">{coupon.code}</span>
          </div>

          <div className="detail-field-row">
            <div className="detail-field-left">
              <Percent className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
              <span className="field-label">Discount</span>
            </div>
            <span className="field-value">{coupon.discount}</span>
          </div>

          <div className="detail-field-row">
            <div className="detail-field-left">
              <MapPin className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
              <span className="field-label">Location</span>
            </div>
            <span className="field-value">{coupon.location}</span>
          </div>

          <div className="detail-field-row">
            <div className="detail-field-left">
              <Calendar className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
              <span className="field-label">Start Date</span>
            </div>
            <span className="field-value">{formatDateNoComma(coupon.startDate)}</span>
          </div>

          <div className="detail-field-row">
            <div className="detail-field-left">
              <Calendar className="detail-field-icon" style={{ width: '16px', height: '16px', color: '#607d8b' }} />
              <span className="field-label">End Date</span>
            </div>
            <span className="field-value">{formatDateNoComma(coupon.endDate)}</span>
          </div>

        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────
   Main Component
───────────────────────────────────────── */
function OffersCoupons({ defaultTab = 'Offers' }) {
  const [activeTab, setActiveTab] = useState(defaultTab)
  const [couponFullscreenMode, setCouponFullscreenMode] = useState(false)
  const [offersList, setOffersList] = useState([])
  const [couponsList, setCouponsList] = useState([])
  const fileInputRef = useRef(null)
  const tabListRef = useRef(null)
  const offersTabRef = useRef(null)
  const couponsTabRef = useRef(null)
  const dealsTabRef = useRef(null)
  const [tabIndicator, setTabIndicator] = useState({ left: 0, width: 0 })
  const fetchSeqRef = useRef(0)
  const dealsFetchSeqRef = useRef(0)
  const editFetchSeqRef = useRef(0)

  const [limitedDealsProducts, setLimitedDealsProducts] = useState([])
  const [limitedDealsOffers, setLimitedDealsOffers] = useState([])
  const [limitedDealsMeta, setLimitedDealsMeta] = useState({ count: 0, page: 1, limit: 10, totalPages: 1, serverTime: '' })
  const [limitedDealsLoading, setLimitedDealsLoading] = useState(false)
  const [limitedDealsError, setLimitedDealsError] = useState(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [exclusiveFilter, setExclusiveFilter] = useState('')
  const [offersSummary, setOffersSummary] = useState(null)

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // View states
  const [viewedOffer, setViewedOffer] = useState(null)
  const [viewedCoupon, setViewedCoupon] = useState(null)
  const [viewLoading, setViewLoading] = useState(false)
  const [togglingId, setTogglingId] = useState(null)

  // Toggle / Update Offer or Coupon Status (PATCH /api/super-admin/offers-coupons/status/:id)
  const handleToggleStatus = async (item, type) => {
    const isOffer = (type || '').toLowerCase() === 'offer'
    const itemType = isOffer ? 'OFFER' : 'COUPON'
    const itemId = item._id || item.id
    if (!itemId) return

    const isCurrentlyActive = normalizeOfferStatus(item.status) === 'Active'
    const newStatusBool = !isCurrentlyActive
    const resolvedStatusText = newStatusBool ? 'Active' : 'Inactive'

    if (!isCurrentlyActive && isOffer && isSpecialOfferItem(item) && isEligibleActiveExclusiveOffer({ ...item, status: 'Active' })) {
      const otherActiveExclusiveCount = countEligibleActiveExclusiveOffers(offersList, offersSummary, {
        isFilteredByExclusive: exclusiveFilter === 'false',
        excludeId: itemId,
      })
      if (otherActiveExclusiveCount >= MAX_ACTIVE_EXCLUSIVE_OFFERS) {
        showToast(EXCLUSIVE_LIMIT_MESSAGE, 'error')
        return
      }
    }

    setTogglingId(itemId)
    try {
      const response = await updateOfferCouponStatus(itemId, {
        type: itemType,
        status: newStatusBool,
      })

      const dataObj = response?.data || response
      const finalStatusText = dataObj?.status !== undefined
        ? normalizeOfferStatus(dataObj.status, resolvedStatusText)
        : resolvedStatusText
      const finalExclusive = dataObj?.isExclusive !== undefined
        ? isSpecialOfferItem({ isExclusive: dataObj.isExclusive })
        : item.isExclusive

      const prevWasActive = isCurrentlyActive
      const nextIsActive = finalStatusText === 'Active'
      const statusDelta = prevWasActive === nextIsActive ? 0 : (nextIsActive ? 1 : -1)

      if (isOffer) {
        setOffersList((prev) => {
          const next = prev.map((o) =>
            (o._id === itemId || o.id === itemId)
              ? { ...o, status: finalStatusText, isExclusive: finalExclusive }
              : o
          )
          return next
        })
        if (response?.summary && typeof response.summary === 'object') {
          setOffersSummary(response.summary)
        } else if (statusDelta !== 0) {
          setOffersSummary((prev) => {
            if (!prev || typeof prev !== 'object') return prev
            return {
              ...prev,
              ...(typeof prev.activeOffers === 'number' ? { activeOffers: Math.max(0, prev.activeOffers + statusDelta) } : {}),
              ...(finalExclusive && typeof prev.activeExclusiveOffers === 'number'
                ? { activeExclusiveOffers: Math.max(0, prev.activeExclusiveOffers + statusDelta) }
                : {}),
            }
          })
        }
        if (viewedOffer && (viewedOffer._id === itemId || viewedOffer.id === itemId)) {
          setViewedOffer((prev) => ({ ...prev, status: finalStatusText, isExclusive: finalExclusive }))
        }
      } else {
        setCouponsList((prev) =>
          prev.map((c) =>
            (c._id === itemId || c.id === itemId) ? { ...c, status: finalStatusText } : c
          )
        )
        if (response?.summary && typeof response.summary === 'object') {
          setOffersSummary(response.summary)
        } else if (statusDelta !== 0) {
          setOffersSummary((prev) => {
            if (!prev || typeof prev !== 'object') return prev
            return {
              ...prev,
              ...(typeof prev.activeCoupons === 'number' ? { activeCoupons: Math.max(0, prev.activeCoupons + statusDelta) } : {}),
            }
          })
        }
        if (viewedCoupon && (viewedCoupon._id === itemId || viewedCoupon.id === itemId)) {
          setViewedCoupon((prev) => ({ ...prev, status: finalStatusText }))
        }
      }

      showToast(response?.message || `${itemType} status updated successfully`, 'success')
    } catch (err) {
      console.error('Error updating status:', err)
      const errorMsg = err.response?.data?.message || err.message || 'Failed to update status. Please try again.'
      showToast(errorMsg, 'error')
    } finally {
      setTogglingId(null)
    }
  }

  // Handle opening view sub-view with live API data fetch (GET /api/super-admin/offers-coupons/get-byid/:id?type=OFFER)
  const handleViewItem = async (item, type) => {
    const isOffer = (type || '').toLowerCase() === 'offer'
    if (isOffer) {
      setViewedOffer(item)
    } else {
      setViewedCoupon(item)
    }

    const itemId = item._id || item.id
    if (itemId) {
      try {
        setViewLoading(true)
        const response = await getOfferCouponById(itemId, isOffer ? 'OFFER' : 'COUPON')
        const detail = response?.data?.data || response?.data || response
        if (detail) {
          if (isOffer) {
            setViewedOffer((prev) => ({
              ...prev,
              ...detail,
              name: detail.offerName || detail.title || detail.name || prev?.name,
              value: detail.value || (detail.discount !== undefined ? `${detail.discount}% off` : prev?.value),
              discount: detail.discount !== undefined ? detail.discount : prev?.discount,
              image: extractOfferImage(detail, prev?.image),
              status: normalizeOfferStatus(detail.status, prev?.status),
            }))
          } else {
            setViewedCoupon((prev) => {
              const rawDisc = detail.discount !== undefined
                ? (typeof detail.discount === 'string' && !/^\d+(\.\d+)?$/.test(detail.discount.trim())
                    ? detail.discount
                    : (String(detail.discount).includes('%') ? String(detail.discount) : `${detail.discount}%`))
                : prev?.discount
              return {
                ...prev,
                ...detail,
                code: detail.code || detail.title || prev?.code,
                discount: rawDisc,
                status: normalizeOfferStatus(detail.status, prev?.status),
              }
            })
          }
        }
      } catch (err) {
        console.warn('getOfferCouponById fetch notice:', err)
      } finally {
        setViewLoading(false)
      }
    }
  }

  // Modals state
  const [isAdding, setIsAdding] = useState(false)
  const [editingOffer, setEditingOffer] = useState(null)
  const [editingCoupon, setEditingCoupon] = useState(null)
  const [deletingItem, setDeletingItem] = useState(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Loading & Error states
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)

  // API submission & toast states
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [editLoading, setEditLoading] = useState(false)
  const [formError, setFormError] = useState(null)
  const [isExclusiveError, setIsExclusiveError] = useState('')
  const [descriptionError, setDescriptionError] = useState('')
  const [applicableCategoryError, setApplicableCategoryError] = useState('')
  const [offerCategories, setOfferCategories] = useState([])
  const [categoriesLoading, setCategoriesLoading] = useState(false)
  const [categoriesError, setCategoriesError] = useState('')
  const [toastMessage, setToastMessage] = useState(null)

  const offerCategoryNameMap = React.useMemo(() => {
    const map = new Map()
    offerCategories.forEach((cat) => {
      map.set(cat.id, cat.name)
    })
    return map
  }, [offerCategories])

  const fetchOfferCategories = useCallback(async () => {
    setCategoriesLoading(true)
    setCategoriesError('')
    try {
      const response = await getAllCategories({ page: 1, limit: 1000 })
      const parsed = extractCategoriesFromResponse(response)
      setOfferCategories(parsed)
    } catch (err) {
      console.warn('Failed to fetch categories for offers form:', err)
      setOfferCategories([])
      setCategoriesError(err?.response?.data?.message || err?.message || 'Failed to load categories.')
    } finally {
      setCategoriesLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchOfferCategories()
    const handleCatsUpdated = () => fetchOfferCategories()
    window.addEventListener('zyvora_categories_updated', handleCatsUpdated)
    return () => window.removeEventListener('zyvora_categories_updated', handleCatsUpdated)
  }, [fetchOfferCategories])

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev))
    }, 4000)
  }

  // Fetch all offers & coupons from API (GET /api/super-admin/offers-coupons/get-all)
  const fetchOffersCoupons = useCallback(async (showToastNotice = false) => {
    const seq = ++fetchSeqRef.current
    setLoading(true)
    setFetchError(null)
    try {
      const params = {}
      if (activeTab === 'Offers' && exclusiveFilter) {
        params.type = 'OFFER'
        params.exclusive = exclusiveFilter
      }
      const response = await getAllOffersCoupons(params)
      if (seq !== fetchSeqRef.current) return
      const data = response?.data?.data || response?.data || response
      const summary =
        response?.summary ||
        response?.data?.summary ||
        response?.data?.data?.summary ||
        null
      setOffersSummary(summary)

      let rawOffers = []
      let rawCoupons = []

      if (data && typeof data === 'object') {
        if (Array.isArray(data.offers)) {
          rawOffers = data.offers
        }
        if (Array.isArray(data.coupons)) {
          rawCoupons = data.coupons
        }
        if (Array.isArray(data)) {
          rawOffers = data.filter((item) => (item.type || '').toUpperCase() === 'OFFER')
          rawCoupons = data.filter((item) => (item.type || '').toUpperCase() === 'COUPON')
        }
      }

      const mappedOffers = rawOffers.map((item, index) => {
        const parsedDisc = typeof item.discount === 'number' ? item.discount : parseFloat(item.discount)
        const discountNum = Number.isNaN(parsedDisc) ? 0 : parsedDisc
        const offerTitle = item.offerName || item.title || item.name || 'Untitled Offer'
        return {
          id: item._id || item.id || `offer-${index + 1}`,
          _id: item._id,
          srNo: index + 1,
          name: offerTitle,
          offerName: item.offerName || offerTitle,
          subtitle: item.subtitle || 'Promo',
          isExclusive: isSpecialOfferItem(item),
          value: item.value || (item.discount !== undefined ? (typeof item.discount === 'string' && !/^\d/.test(item.discount.trim()) ? item.discount : `${discountNum}% off`) : 'Special Offer'),
          discount: discountNum,
          status: normalizeOfferStatus(item.status, 'Inactive'),
          location: item.location || 'Home',
          tags: item.tags || '',
          startDate: item.startDate || '-',
          endDate: item.endDate || '-',
          applicableCategoriesType: item.applicableCategoriesType,
          categories: item.categories,
          targetCategory: item.targetCategory,
          description: item.description || offerTitle,
          image: extractOfferImage(item),
          raw: item,
        }
      })
      setOffersList(mappedOffers)

      const mappedCoupons = rawCoupons.map((item, index) => {
        const rawDiscountVal = item.discountValue ?? item.discount
        let formattedDiscount = '0%'
        if (rawDiscountVal !== undefined && rawDiscountVal !== null) {
          if (typeof rawDiscountVal === 'string' && !/^\d+(\.\d+)?$/.test(rawDiscountVal.trim())) {
            formattedDiscount = rawDiscountVal.trim()
          } else {
            const num = parseFloat(rawDiscountVal)
            const dType = String(item.discountType || '').toLowerCase()
            formattedDiscount = dType.includes('flat') || dType.includes('fixed')
              ? `₹ ${Number.isNaN(num) ? 0 : num}`
              : `${Number.isNaN(num) ? 0 : num}%`
          }
        }
        const couponTitle = item.couponCode || item.code || item.title || 'COUPON'
        return {
          id: item._id || item.id || `coupon-${index + 1}`,
          _id: item._id,
          srNo: index + 1,
          code: couponTitle,
          couponCode: couponTitle,
          title: item.title || couponTitle,
          discount: formattedDiscount,
          discountValue: rawDiscountVal,
          discountType: item.discountType || 'Percentage',
          location: item.location || 'Home',
          startDate: item.startDate || '-',
          endDate: item.endDate || '-',
          status: normalizeOfferStatus(item.status, 'Inactive'),
          description: item.description || '',
          raw: item,
        }
      })
      setCouponsList(mappedCoupons)

      if (showToastNotice) {
        showToast(response?.message || 'Offers and coupons fetched successfully', 'success')
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return
      console.error('Error fetching offers & coupons:', err)
      const errorMsg = err.response?.data?.message || err.message || 'Failed to fetch offers and coupons'
      setFetchError(errorMsg)
      setOffersList([])
      setCouponsList([])
      if (showToastNotice) {
        showToast(errorMsg, 'error')
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [activeTab, exclusiveFilter])

  useEffect(() => {
    fetchOffersCoupons(false)
  }, [fetchOffersCoupons])

  // Fetch Limited Time Deals (GET /api/customer/products/limited-time-deals)
  const fetchLimitedTimeDeals = useCallback(async (pageNum = 1, limitNum = 10, showToastNotice = false) => {
    const seq = ++dealsFetchSeqRef.current
    setLimitedDealsLoading(true)
    setLimitedDealsError(null)
    try {
      const response = await getLimitedTimeDeals({ page: pageNum, limit: limitNum })
      if (seq !== dealsFetchSeqRef.current) return
      const payload = response?.data?.data || response?.data || response || {}
      const products = Array.isArray(payload.products) ? payload.products : []
      const offers = Array.isArray(payload.offers) ? payload.offers : []
      setLimitedDealsProducts(products)
      setLimitedDealsOffers(offers)
      setLimitedDealsMeta({
        count: typeof payload.count === 'number' ? payload.count : products.length,
        page: typeof payload.page === 'number' ? payload.page : pageNum,
        limit: typeof payload.limit === 'number' ? payload.limit : limitNum,
        totalPages: typeof payload.totalPages === 'number' && payload.totalPages > 0 ? payload.totalPages : 1,
        serverTime: payload.serverTime || '',
      })
      if (showToastNotice) {
        showToast(response?.message || 'Limited Time Deals fetched successfully', 'success')
      }
    } catch (err) {
      if (seq !== dealsFetchSeqRef.current) return
      console.error('Error fetching limited time deals:', err)
      const errorMsg = err.response?.data?.message || err.message || 'Failed to fetch limited time deals'
      setLimitedDealsError(errorMsg)
      setLimitedDealsProducts([])
      setLimitedDealsOffers([])
      if (showToastNotice) {
        showToast(errorMsg, 'error')
      }
    } finally {
      if (seq === dealsFetchSeqRef.current) {
        setLimitedDealsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    fetchLimitedTimeDeals(1, 10, false)
  }, [fetchLimitedTimeDeals])

  useEffect(() => {
    if (activeTab === 'Limited Time Deals') {
      fetchLimitedTimeDeals(currentPage, itemsPerPage, false)
    }
  }, [activeTab, currentPage, itemsPerPage, fetchLimitedTimeDeals])

  useEffect(() => {
    setActiveTab(defaultTab || 'Offers')
    setCouponFullscreenMode(false)
    setCurrentPage(1)
  }, [defaultTab])

  useEffect(() => {
    if (activeTab !== 'Coupons') {
      setCouponFullscreenMode(false)
    }
  }, [activeTab])

  useEffect(() => {
    const activeTabRef = activeTab === 'Offers' ? offersTabRef : couponsTabRef
    const activeTabRef =
      activeTab === 'Offers'
        ? offersTabRef
        : activeTab === 'Coupons'
          ? couponsTabRef
          : dealsTabRef

    const updateIndicator = () => {
      const tab = activeTabRef.current
      const list = tabListRef.current
      if (!tab || !list) return
      const tabRect = tab.getBoundingClientRect()
      const listRect = list.getBoundingClientRect()
      setTabIndicator({
        left: tabRect.left - listRect.left,
        width: tabRect.width,
      })
    }

    updateIndicator()
    window.addEventListener('resize', updateIndicator)
    return () => window.removeEventListener('resize', updateIndicator)
  }, [activeTab, couponFullscreenMode])

  const renderToast = () => {
    if (!toastMessage) return null
    return (
      <div className={`product-toast-banner ${toastMessage.type}`}>
        {toastMessage.type === 'success' ? (
          <CheckCircle2 style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        ) : (
          <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        )}
        <span>{toastMessage.text}</span>
        <button
          type="button"
          onClick={() => setToastMessage(null)}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: 0,
            marginLeft: '8px',
            display: 'flex',
            alignItems: 'center',
          }}
          aria-label="Close notification"
        >
          <X style={{ width: '14px', height: '14px' }} />
        </button>
      </div>
    )
  }

  // Form states
  const [formData, setFormData] = useState({
    type: 'OFFER',
    title: '',
    name: '',
    offerName: '',
    value: '',
    location: 'Home',
    tags: '',
    startDate: '',
    endDate: '',
    description: '',
    image: '',
    imageFile: null,
    code: '',
    discount: '',
    status: 'Active',
    isExclusive: activeTab === 'Exclusive Offers',
    applicableCategory: '',
    applicableCategoryName: '',
  })

  // Open Add modal
  const handleOpenAdd = () => {
    editFetchSeqRef.current += 1
    setEditLoading(false)
    setFormError(null)
    setIsExclusiveError('')
    setDescriptionError('')
    setApplicableCategoryError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
    const todayStr = getTodayDateString()
    const nextMonthStr = getTodayDateString(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
    setFormData({
      type: activeTab !== 'Coupons' ? 'OFFER' : 'COUPON',
      title: '',
      name: '',
      offerName: '',
      value: '',
      ...(activeTab === 'Coupons' ? { location: 'Home' } : {}),
      tags: '',
      startDate: todayStr,
      endDate: nextMonthStr,
      description: '',
      image: '',
      imageFile: null,
      code: '',
      discount: '',
      status: 'Active',
      isExclusive: false,
      applicableCategory: '',
      applicableCategoryName: '',
    })
    setIsAdding(true)
  }

  // Open Edit modal
  const handleOpenEdit = async (item, type) => {
    const seq = ++editFetchSeqRef.current
    setFormError(null)
    setIsExclusiveError('')
    setDescriptionError('')
    setApplicableCategoryError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
    const todayStr = new Date().toISOString().split('T')[0]
    const nextMonthStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    const isOffer = type === 'offer'
    const itemId = item?._id || item?.id

    if (isOffer) {
      const initialCatVal = resolveOfferCategorySelection(item.raw || item)
      const initialCatLabel = resolveOfferCategoryLabel(item.raw || item, offerCategoryNameMap)
      setEditingCoupon(null)
      setEditingOffer(item)
      setFormData({
        type: 'OFFER',
        title: item.name || item.offerName || item.title || '',
        name: item.name || item.offerName || item.title || '',
        offerName: item.offerName || item.name || item.title || '',
        value: item.value || '',
        discount: item.discount !== undefined ? item.discount : (item.value ? item.value.replace(/[^0-9.]/g, '') : ''),
        tags: Array.isArray(item.tags) ? item.tags.join(', ') : (item.tags || ''),
        startDate: formatDateInput(item.startDate, todayStr),
        endDate: formatDateInput(item.endDate, nextMonthStr),
        description: item.description || '',
        image: item.image || '',
        imageFile: null,
        status: normalizeOfferStatus(item.status, 'Active'),
        isExclusive: isSpecialOfferItem(item),
        applicableCategory: initialCatVal,
        applicableCategoryName: initialCatLabel,
      })
    } else {
      setEditingOffer(null)
      setEditingCoupon(item)
      setFormData({
        type: 'COUPON',
        title: item.code || item.title || '',
        code: item.code || item.title || '',
        offerName: item.code || item.title || '',
        discount: item.discount !== undefined ? (typeof item.discount === 'string' ? item.discount.replace(/[^0-9.]/g, '') : item.discount) : '',
        location: item.location || 'Home',
        startDate: formatDateInput(item.startDate, todayStr),
        endDate: formatDateInput(item.endDate, nextMonthStr),
        description: item.description || '',
        image: '',
        imageFile: null,
        status: normalizeOfferStatus(item.status, 'Active'),
        isExclusive: false,
        applicableCategory: '',
        applicableCategoryName: '',
      })
    }

    if (itemId) {
      try {
        setEditLoading(true)
        const response = await getOfferCouponById(itemId, isOffer ? 'OFFER' : 'COUPON')
        if (seq !== editFetchSeqRef.current) return
        const detail =
          response?.data?.offer ||
          response?.data?.data?.offer ||
          response?.offer ||
          response?.data?.data ||
          response?.data ||
          response
        if (detail && typeof detail === 'object') {
          if (isOffer) {
            const resolvedExcl = detail.isExclusive !== undefined ? isSpecialOfferItem(detail) : isSpecialOfferItem(item)
            const hasDetailCategoryInfo =
              detail.targetCategory !== undefined ||
              detail.categories !== undefined ||
              detail.applicableCategoriesType !== undefined ||
              detail.categoryId !== undefined
            const detailCatVal = hasDetailCategoryInfo ? resolveOfferCategorySelection(detail) : ''
            const detailCatLabel = hasDetailCategoryInfo ? resolveOfferCategoryLabel(detail, offerCategoryNameMap) : ''
            setEditingOffer((prev) => (prev ? {
              ...prev,
              ...detail,
              id: detail._id || detail.id || prev.id,
              _id: detail._id || prev._id,
              isExclusive: resolvedExcl,
              status: detail.status ?? prev.status,
              startDate: detail.startDate ?? prev.startDate,
              endDate: detail.endDate ?? prev.endDate,
            } : prev))
            setFormData((prev) => ({
              ...prev,
              type: 'OFFER',
              title: detail.offerName || detail.title || detail.name || prev.title,
              name: detail.offerName || detail.title || detail.name || prev.name,
              offerName: detail.offerName || detail.title || detail.name || prev.offerName,
              value: detail.value !== undefined ? detail.value : prev.value,
              discount: detail.discount !== undefined ? detail.discount : prev.discount,
              tags: Array.isArray(detail.tags) ? detail.tags.join(', ') : (detail.tags !== undefined ? detail.tags : prev.tags),
              startDate: formatDateInput(detail.startDate, prev.startDate),
              endDate: formatDateInput(detail.endDate, prev.endDate),
              description: detail.description !== undefined ? detail.description : prev.description,
              image: extractOfferImage(detail, prev.image),
              status: normalizeOfferStatus(detail.status, prev.status),
              isExclusive: resolvedExcl,
              applicableCategory: hasDetailCategoryInfo ? (detailCatVal || prev.applicableCategory || 'ALL') : (prev.applicableCategory || 'ALL'),
              applicableCategoryName: hasDetailCategoryInfo ? (detailCatLabel || prev.applicableCategoryName) : prev.applicableCategoryName,
            }))
          } else {
            setFormData((prev) => {
              const cCode = detail.couponCode || detail.code || detail.title || prev.code
              const cVal = detail.discountValue !== undefined ? detail.discountValue : detail.discount
              return {
                ...prev,
                type: 'COUPON',
                title: cCode,
                code: cCode,
                offerName: cCode,
                discount: cVal !== undefined ? (typeof cVal === 'string' ? cVal.replace(/[^0-9.]/g, '') : cVal) : prev.discount,
                location: detail.location || prev.location,
                startDate: formatDateInput(detail.startDate, prev.startDate),
                endDate: formatDateInput(detail.endDate, prev.endDate),
                description: detail.description !== undefined ? detail.description : prev.description,
                status: normalizeOfferStatus(detail.status, prev.status),
                isExclusive: false,
              }
            })
          }
        }
      } catch (err) {
        console.warn('getOfferCouponById edit fetch notice:', err)
      } finally {
        if (seq === editFetchSeqRef.current) {
          setEditLoading(false)
        }
      }
    }
  }

  // Add submission via API (POST /api/super-admin/offers-coupons/create)
  const handleAddSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting || editLoading) return
    setIsSubmitting(true)
    setFormError(null)
    setIsExclusiveError('')
    setDescriptionError('')
    setApplicableCategoryError('')

    const isOffer = activeTab !== 'Coupons'
    const type = isOffer ? 'OFFER' : 'COUPON'
    const itemTitle = (isOffer ? (formData.title || formData.name || formData.offerName) : (formData.title || formData.code) || '').trim()

    if (!itemTitle) {
      setFormError(`Please enter a ${isOffer ? 'Offer Title / Name' : 'Coupon Code / Title'}`)
      setIsSubmitting(false)
      return
    }

    if (isOffer && String(formData.description || '').length > MAX_DESCRIPTION_LENGTH) {
      const msg = `Description cannot exceed ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters.`
      setDescriptionError(msg)
      setFormError(msg)
      setIsSubmitting(false)
      return
    }

    if (isOffer && formData.isExclusive) {
      const currentActiveExclusiveCount = countEligibleActiveExclusiveOffers(offersList, offersSummary, {
        isFilteredByExclusive: exclusiveFilter === 'false',
      })
      if (currentActiveExclusiveCount >= MAX_ACTIVE_EXCLUSIVE_OFFERS) {
        setIsExclusiveError(EXCLUSIVE_LIMIT_MESSAGE)
        setFormError(EXCLUSIVE_LIMIT_MESSAGE)
        showToast(EXCLUSIVE_LIMIT_MESSAGE, 'error')
        setIsSubmitting(false)
        return
      }
    }

    if (isOffer && !formData.applicableCategory) {
      const catMsg = 'Please select an Applicable Category.'
      setApplicableCategoryError(catMsg)
      setFormError(catMsg)
      setIsSubmitting(false)
      return
    }

    if (isOffer && !formData.image && !formData.imageFile) {
      setFormError('Offer image is required.')
      setIsSubmitting(false)
      return
    }

    const rawDiscount = formData.discount !== '' && formData.discount !== undefined
      ? formData.discount
      : (formData.value ? formData.value.replace(/[^0-9.]/g, '') : '0')
    const discountNum = parseFloat(rawDiscount) || 0

    const todayStr = new Date().toISOString().split('T')[0]
    const nextMonthStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    const startDate = formData.startDate && formData.startDate !== '-' ? formData.startDate : todayStr
    const endDate = formData.endDate && formData.endDate !== '-' ? formData.endDate : nextMonthStr
    if (startDate && endDate && endDate < startDate) {
      setFormError('End Date cannot be earlier than Start Date.')
      setIsSubmitting(false)
      return
    }
    const couponLocation = formData.location || 'Home'
    const statusVal = formData.status || 'Active'
    const valueStr = formData.value ? formData.value : (discountNum > 0 ? `${discountNum}% off` : `${itemTitle} Offer`)
    const descriptionStr = formData.description && formData.description.trim() ? formData.description.trim() : `${itemTitle} - ${valueStr}`

    const categoryPayloadAdd = isOffer ? buildOfferCategoryFields(formData.applicableCategory) : {}
    const selectedCategoryObjAdd = isOffer && formData.applicableCategory !== 'ALL'
      ? offerCategories.find((c) => c.id === formData.applicableCategory)
      : null

    try {
      const payload = {
        type,
        ...(isOffer ? { isExclusive: Boolean(formData.isExclusive) } : {}),
        ...categoryPayloadAdd,
        title: itemTitle,
        offerTitle: itemTitle,
        offerName: itemTitle,
        name: itemTitle,
        code: itemTitle,
        couponCode: itemTitle,
        discount: discountNum,
        discountValue: discountNum,
        discountType: formData.discountType || 'Percentage',
        value: valueStr,
        ...(!isOffer ? { location: couponLocation } : {}),
        description: descriptionStr,
        startDate,
        endDate,
        status: statusVal,
        tags: formData.tags || '',
        ...(isOffer ? {
          image: formData.image || '',
          imageFile: formData.imageFile || null,
        } : {}),
      }

      const response = await createOfferCoupon(payload)
      const dataObj = response?.data || response

      if (isOffer) {
        const newOffer = {
          id: dataObj?._id || dataObj?.id || Date.now(),
          _id: dataObj?._id,
          srNo: 1,
          name: dataObj?.offerName || dataObj?.title || itemTitle,
          subtitle: formData.subtitle || 'Promo',
          isExclusive: dataObj?.isExclusive !== undefined ? isSpecialOfferItem(dataObj) : Boolean(formData.isExclusive),
          value: dataObj?.value || valueStr,
          discount: dataObj?.discount ?? discountNum,
          status: normalizeOfferStatus(dataObj?.status, statusVal),
          location: dataObj?.location || '',
          tags: formData.tags || '',
          startDate,
          endDate,
          applicableCategoriesType: dataObj?.applicableCategoriesType || categoryPayloadAdd.applicableCategoriesType,
          categories: dataObj?.categories || categoryPayloadAdd.categories,
          targetCategory: dataObj?.targetCategory !== undefined
            ? dataObj.targetCategory
            : (formData.applicableCategory === 'ALL'
                ? null
                : (selectedCategoryObjAdd ? { _id: selectedCategoryObjAdd.id, name: selectedCategoryObjAdd.name, slug: selectedCategoryObjAdd.slug } : formData.applicableCategory)),
          description: dataObj?.description || descriptionStr,
          image: extractOfferImage(dataObj, formData.image || ''),
        }
        setOffersList((prev) => {
          const next = [newOffer, ...prev.map((o, idx) => ({ ...o, srNo: idx + 2 }))]
          return next
        })
      } else {
        const newCoupon = {
          id: dataObj?._id || dataObj?.id || Date.now(),
          _id: dataObj?._id,
          srNo: 1,
          code: dataObj?.code || dataObj?.title || itemTitle,
          title: dataObj?.title || itemTitle,
          discount: `${dataObj?.discount ?? discountNum}%`,
          location: dataObj?.location || couponLocation,
          startDate,
          endDate,
          status: normalizeOfferStatus(dataObj?.status, statusVal),
        }
        setCouponsList((prev) => [newCoupon, ...prev.map((c, idx) => ({ ...c, srNo: idx + 2 }))])
      }

      showToast(response?.message || `${type} created successfully`, 'success')
      setIsAdding(false)
      setCurrentPage(1)
      await fetchOffersCoupons(false)
    } catch (err) {
      console.error('Error creating offer/coupon:', err)
      const exclErr = extractFieldError(err, 'isExclusive')
      const descErr = extractFieldError(err, 'description')
      const catErr =
        extractFieldError(err, 'categories') ||
        extractFieldError(err, 'targetCategory') ||
        extractFieldError(err, 'applicableCategoriesType')
      if (exclErr) setIsExclusiveError(exclErr)
      if (descErr) setDescriptionError(descErr)
      if (catErr) setApplicableCategoryError(catErr)
      const errorMsg = err.response?.data?.message || exclErr || catErr || descErr || err.message || 'Failed to create. Please try again.'
      setFormError(errorMsg)
      showToast(errorMsg, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Edit submission via API (PUT /api/super-admin/offers-coupons/update/:id)
  const handleEditSubmit = async (e) => {
    e.preventDefault()
    if (isSubmitting || editLoading) return
    setIsSubmitting(true)
    setFormError(null)
    setIsExclusiveError('')
    setDescriptionError('')
    setApplicableCategoryError('')

    const isOffer = Boolean(editingOffer)
    const currentItem = isOffer ? editingOffer : editingCoupon
    const itemId = currentItem?._id || currentItem?.id
    if (!itemId) {
      setFormError('Offer / Coupon ID is missing. Please close and reopen edit.')
      setIsSubmitting(false)
      return
    }
    const type = isOffer ? 'OFFER' : 'COUPON'
    const itemTitle = (isOffer ? (formData.title || formData.name || formData.offerName) : (formData.title || formData.code) || '').trim()

    if (!itemTitle) {
      setFormError(`Please enter a ${isOffer ? 'Offer Title / Name' : 'Coupon Code / Title'}`)
      setIsSubmitting(false)
      return
    }

    if (isOffer && String(formData.description || '').length > MAX_DESCRIPTION_LENGTH) {
      const msg = `Description cannot exceed ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters.`
      setDescriptionError(msg)
      setFormError(msg)
      setIsSubmitting(false)
      return
    }

    if (isOffer && formData.isExclusive) {
      const wasExclusive = isSpecialOfferItem(editingOffer)
      const otherActiveExclusiveCount = countEligibleActiveExclusiveOffers(offersList, offersSummary, {
        isFilteredByExclusive: exclusiveFilter === 'false',
        excludeId: itemId,
      })
      const draftWillBeEligibleActive = isEligibleActiveExclusiveOffer({
        isExclusive: true,
        status: formData.status || 'Active',
        startDate: formData.startDate,
        endDate: formData.endDate,
      })
      if ((!wasExclusive && otherActiveExclusiveCount >= MAX_ACTIVE_EXCLUSIVE_OFFERS) ||
          (draftWillBeEligibleActive && otherActiveExclusiveCount >= MAX_ACTIVE_EXCLUSIVE_OFFERS)) {
        setIsExclusiveError(EXCLUSIVE_LIMIT_MESSAGE)
        setFormError(EXCLUSIVE_LIMIT_MESSAGE)
        showToast(EXCLUSIVE_LIMIT_MESSAGE, 'error')
        setIsSubmitting(false)
        return
      }
    }

    const rawDiscount = formData.discount !== '' && formData.discount !== undefined
      ? formData.discount
      : (formData.value ? formData.value.replace(/[^0-9.]/g, '') : '0')
    const discountNum = parseFloat(rawDiscount) || 0

    const todayStr = new Date().toISOString().split('T')[0]
    const nextMonthStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    const startDate = formData.startDate && formData.startDate !== '-' ? formData.startDate : todayStr
    const endDate = formData.endDate && formData.endDate !== '-' ? formData.endDate : nextMonthStr
    if (startDate && endDate && endDate < startDate) {
      setFormError('End Date cannot be earlier than Start Date.')
      setIsSubmitting(false)
      return
    }
    const couponLocation = formData.location || 'Home'
    const statusVal = formData.status || 'Active'
    const valueStr = formData.value ? formData.value : (discountNum > 0 ? `${discountNum}% off` : `${itemTitle} Offer`)
    const descriptionStr = formData.description && formData.description.trim() ? formData.description.trim() : `${itemTitle} - ${valueStr}`

    if (isOffer && !formData.applicableCategory) {
      const catMsg = 'Please select an Applicable Category.'
      setApplicableCategoryError(catMsg)
      setFormError(catMsg)
      setIsSubmitting(false)
      return
    }

    const categoryPayloadEdit = isOffer ? buildOfferCategoryFields(formData.applicableCategory) : {}
    const selectedCategoryObjEdit = isOffer && formData.applicableCategory !== 'ALL'
      ? offerCategories.find((c) => c.id === formData.applicableCategory)
      : null
    const existingCleanImageUrl =
      !formData.imageFile &&
      typeof formData.image === 'string' &&
      formData.image.trim() &&
      !formData.image.startsWith('data:') &&
      !formData.image.startsWith('blob:')
        ? formData.image.trim()
        : ''

    try {
      const payload = {
        type,
        ...(isOffer ? { isExclusive: Boolean(formData.isExclusive) } : {}),
        ...categoryPayloadEdit,
        title: itemTitle,
        offerTitle: itemTitle,
        offerName: itemTitle,
        name: itemTitle,
        code: itemTitle,
        couponCode: itemTitle,
        discount: discountNum,
        discountValue: discountNum,
        discountType: formData.discountType || 'Percentage',
        value: valueStr,
        ...(!isOffer ? { location: couponLocation } : {}),
        description: descriptionStr,
        startDate,
        endDate,
        status: statusVal,
        tags: formData.tags || '',
        ...(isOffer && formData.imageFile ? {
          imageFile: formData.imageFile,
        } : {}),
        ...(isOffer && !formData.imageFile && existingCleanImageUrl ? {
          image: existingCleanImageUrl,
        } : {}),
      }

      const response = await updateOfferCoupon(itemId, payload)
      const dataObj =
        response?.data?.offer ||
        response?.data?.data?.offer ||
        response?.offer ||
        response?.data?.data ||
        response?.data ||
        response

      if (isOffer) {
        const updatedOfferPatch = {
          name: dataObj?.offerName || dataObj?.title || itemTitle,
          offerName: dataObj?.offerName || dataObj?.title || itemTitle,
          isExclusive: dataObj?.isExclusive !== undefined ? isSpecialOfferItem(dataObj) : Boolean(formData.isExclusive),
          value: dataObj?.value || valueStr,
          discount: dataObj?.discount ?? discountNum,
          location: dataObj?.location || editingOffer?.location || '',
          tags: formData.tags !== undefined ? formData.tags : editingOffer?.tags,
          startDate: dataObj?.startDate || startDate,
          endDate: dataObj?.endDate || endDate,
          applicableCategoriesType: dataObj?.applicableCategoriesType || categoryPayloadEdit.applicableCategoriesType,
          categories: dataObj?.categories || categoryPayloadEdit.categories,
          targetCategory: dataObj?.targetCategory !== undefined
            ? dataObj.targetCategory
            : (formData.applicableCategory === 'ALL'
                ? null
                : (selectedCategoryObjEdit ? { _id: selectedCategoryObjEdit.id, name: selectedCategoryObjEdit.name, slug: selectedCategoryObjEdit.slug } : formData.applicableCategory)),
          description: dataObj?.description || descriptionStr,
          image: extractOfferImage(dataObj, existingCleanImageUrl || editingOffer?.image || formData.image || ''),
          status: normalizeOfferStatus(dataObj?.status, statusVal),
        }
        setOffersList((prev) =>
          prev.map((o) =>
            (String(o._id || o.id) === String(itemId))
              ? { ...o, ...updatedOfferPatch, raw: { ...(o.raw || {}), ...(dataObj && typeof dataObj === 'object' ? dataObj : {}), ...updatedOfferPatch } }
              : o
          )
        )
        if (viewedOffer && String(viewedOffer._id || viewedOffer.id) === String(itemId)) {
          setViewedOffer((prev) => (prev ? { ...prev, ...updatedOfferPatch } : prev))
        }
        setEditingOffer(null)
      } else {
        setCouponsList((prev) =>
          prev.map((c) =>
            (c._id === itemId || c.id === itemId)
              ? {
                  ...c,
                  code: dataObj?.code || dataObj?.title || itemTitle,
                  title: dataObj?.title || itemTitle,
                  discount: `${dataObj?.discount ?? discountNum}%`,
                  location: dataObj?.location || couponLocation,
                  startDate,
                  endDate,
                  status: normalizeOfferStatus(dataObj?.status, statusVal),
                }
              : c
          )
        )
        setEditingCoupon(null)
      }

      showToast(response?.message || `${type} updated successfully`, 'success')
      await fetchOffersCoupons(false)
    } catch (err) {
      console.error('Error updating offer/coupon:', err)
      const exclErr = extractFieldError(err, 'isExclusive')
      const descErr = extractFieldError(err, 'description')
      const catErr =
        extractFieldError(err, 'categories') ||
        extractFieldError(err, 'targetCategory') ||
        extractFieldError(err, 'applicableCategoriesType')
      if (exclErr) setIsExclusiveError(exclErr)
      if (descErr) setDescriptionError(descErr)
      if (catErr) setApplicableCategoryError(catErr)
      const errorMsg = err.response?.data?.message || exclErr || catErr || descErr || err.message || 'Failed to update. Please try again.'
      setFormError(errorMsg)
      showToast(errorMsg, 'error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Delete Item
  const handleDeleteItem = (itemOrId, type) => {
    if (typeof itemOrId === 'object' && itemOrId !== null) {
      const normalizedType = (type || itemOrId.type || 'OFFER').toLowerCase()
      const displayName = normalizedType === 'coupon'
        ? (itemOrId.code || itemOrId.name || itemOrId.title || 'Item')
        : (itemOrId.name || itemOrId.title || itemOrId.code || 'Item')
      setDeletingItem({
        id: itemOrId._id || itemOrId.id,
        name: displayName,
        type: normalizedType,
      })
    } else {
      setDeletingItem({ id: itemOrId, type: (type || 'OFFER').toLowerCase() })
    }
  }

  const [selectedBulkIds, setSelectedBulkIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  useEffect(() => {
    setSelectedBulkIds(new Set())
  }, [activeTab])

  const handleBulkDeleteItems = async () => {
    const ids = Array.from(selectedBulkIds)
    if (!ids.length) return
    const isOfferTab = activeTab === 'Offers' || activeTab === 'Exclusive Offers'
    const itemType = isOfferTab ? 'OFFER' : 'COUPON'
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    const deletedSet = new Set()
    try {
      for (const id of ids) {
        try {
          await deleteOfferCoupon(id, itemType)
          deletedSet.add(String(id))
          successCount++
        } catch {
          failCount++
        }
      }
      if (deletedSet.size > 0) {
        if (isOfferTab) {
          setOffersList(prev => prev.filter(o => !deletedSet.has(String(o._id || o.id))))
          if (viewedOffer && deletedSet.has(String(viewedOffer._id || viewedOffer.id))) {
            setViewedOffer(null)
          }
        } else {
          setCouponsList(prev => prev.filter(c => !deletedSet.has(String(c._id || c.id))))
          if (viewedCoupon && deletedSet.has(String(viewedCoupon._id || viewedCoupon.id))) {
            setViewedCoupon(null)
          }
        }
        setSelectedBulkIds(new Set())
        showToast(`${successCount} ${isOfferTab ? 'offer' : 'coupon'}${successCount === 1 ? '' : 's'} deleted successfully`, 'success')
        await fetchOffersCoupons(false)
      }
      if (failCount > 0) {
        showToast(`${failCount} item${failCount === 1 ? '' : 's'} could not be deleted`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deletingItem) return
    const { id, type } = deletingItem
    const isOffer = (type || '').toLowerCase() === 'offer'
    const itemType = isOffer ? 'OFFER' : 'COUPON'

    setIsDeleting(true)
    try {
      const response = await deleteOfferCoupon(id, itemType)

      if (isOffer) {
        setOffersList((prev) => {
          const next = prev.filter((o) => o._id !== id && o.id !== id)
          return next
        })
        if (viewedOffer && (viewedOffer._id === id || viewedOffer.id === id)) {
          setViewedOffer(null)
        }
      } else {
        setCouponsList((prev) => prev.filter((c) => c._id !== id && c.id !== id))
        if (viewedCoupon && (viewedCoupon._id === id || viewedCoupon.id === id)) {
          setViewedCoupon(null)
        }
      }

      showToast(response?.message || `${itemType} deleted successfully`, 'success')
      setDeletingItem(null)
      await fetchOffersCoupons(false)
    } catch (err) {
      console.error('Error deleting offer/coupon:', err)
      const errorMsg = err.response?.data?.message || err.message || `Failed to delete ${itemType}`
      showToast(errorMsg, 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  // Handle local image upload click and changes
  const handleImageUploadClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click()
    }
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (file) {
      setFormError(null)
      setFormData((prev) => ({ ...prev, imageFile: file }))
      const reader = new FileReader()
      reader.onloadend = () => {
        setFormData((prev) => ({ ...prev, image: reader.result, imageFile: file }))
      }
      reader.readAsDataURL(file)
    }
  }

  // Filtering
  const exclusiveOffers = offersList.filter((offer) => isSpecialOfferItem(offer))
  const exclusiveOffersCount = exclusiveOffers.length

  const filteredExclusiveOffers = exclusiveOffers.filter((o) => {
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      !q || (o.name || '').toLowerCase().includes(q) || (o.value || '').toLowerCase().includes(q)
    const matchesStatus = !statusFilter || normalizeOfferStatus(o.status).toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const filteredOffers = offersList.filter((o) => {
    if (exclusiveFilter === 'true' && !isSpecialOfferItem(o)) return false
    if (exclusiveFilter === 'false' && isSpecialOfferItem(o)) return false
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      !q || o.name.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    const matchesStatus = !statusFilter || normalizeOfferStatus(o.status).toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const filteredCoupons = couponsList.filter((c) => {
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      !q || c.code.toLowerCase().includes(q) || c.discount.toLowerCase().includes(q)
    const matchesStatus = !statusFilter || normalizeOfferStatus(c.status).toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const filteredLimitedProducts = limitedDealsProducts.filter((p) => {
    const q = searchQuery.toLowerCase()
    const matchesSearch =
      !q ||
      (p.productName || p.name || '').toLowerCase().includes(q) ||
      (p.brandName || '').toLowerCase().includes(q) ||
      (p.categoryId?.name || '').toLowerCase().includes(q) ||
      (p.vendor?.storeName || p.vendor?.name || '').toLowerCase().includes(q)
    const matchesStatus = !statusFilter || normalizeOfferStatus(p.status).toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const filteredLimitedOffers = limitedDealsOffers.filter((o) => {
    const q = searchQuery.toLowerCase()
    const name = o.offerName || o.title || o.name || ''
    const matchesSearch = !q || name.toLowerCase().includes(q)
    const matchesStatus = !statusFilter || normalizeOfferStatus(o.status).toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const hasLimitedDealsClientFilter = Boolean(searchQuery.trim() || statusFilter)

  // Sliced data for current page
  const totalItems =
    activeTab === 'Exclusive Offers'
      ? filteredExclusiveOffers.length
      : activeTab === 'Limited Time Deals'
        ? (hasLimitedDealsClientFilter ? filteredLimitedProducts.length : limitedDealsMeta.count)
        : (activeTab === 'Offers' ? filteredOffers.length : filteredCoupons.length)
  const totalPages =
    activeTab === 'Limited Time Deals'
      ? (hasLimitedDealsClientFilter ? 1 : (limitedDealsMeta.totalPages || 1))
      : (Math.ceil(totalItems / itemsPerPage) || 1)
  const startIndex = (currentPage - 1) * itemsPerPage
  
  const paginatedOffers = filteredOffers.slice(startIndex, startIndex + itemsPerPage)
  const paginatedCoupons = filteredCoupons.slice(startIndex, startIndex + itemsPerPage)
  const paginatedExclusiveOffers = filteredExclusiveOffers.slice(startIndex, startIndex + itemsPerPage)

  if (viewedOffer) {
    return (
      <ViewOfferDetail
        offer={viewedOffer}
        loading={viewLoading}
        onToggleStatus={(item) => handleToggleStatus(item, 'offer')}
        onBack={() => setViewedOffer(null)}
      />
    )
  }

  if (viewedCoupon) {
    return (
      <ViewCouponDetail
        coupon={viewedCoupon}
        loading={viewLoading}
        onToggleStatus={(item) => handleToggleStatus(item, 'coupon')}
        onBack={() => setViewedCoupon(null)}
      />
    )
  }

  const totalOffersCount = offersSummary?.totalOffers ?? offersList.length
  const totalCouponsCount = offersSummary?.totalCoupons ?? couponsList.length
  const activeOffersCount = offersSummary?.activeOffers ?? offersList.filter((o) => normalizeOfferStatus(o.status) === 'Active').length
  const activeCouponsCount = offersSummary?.activeCoupons ?? couponsList.filter((c) => normalizeOfferStatus(c.status) === 'Active').length
  const eligibleActiveExclusiveOffersCount = countEligibleActiveExclusiveOffers(offersList, offersSummary, {
    isFilteredByExclusive: exclusiveFilter === 'false',
  })
  const activeExclusiveOffersCount =
    offersSummary?.activeExclusiveOffers ?? eligibleActiveExclusiveOffersCount

  const editingOfferWasExclusive = Boolean(editingOffer && isSpecialOfferItem(editingOffer))
  const isExclusiveLimitReached = eligibleActiveExclusiveOffersCount >= MAX_ACTIVE_EXCLUSIVE_OFFERS
  const isExclusiveToggleDisabled = isExclusiveLimitReached && !editingOfferWasExclusive && !formData.isExclusive

  const isCouponFullscreen = activeTab === 'Coupons' && couponFullscreenMode

  return (
    <div className="offers-coupons-view">
      {renderToast()}
      {/* Title */}
      {!isCouponFullscreen && (
        <div className="offers-title-header">
          <h1>Offers & Coupons</h1>
          <p>Manage all the offers & coupons</p>
        </div>
      )}

      {/* Stats row */}
      {!isCouponFullscreen && (
      <div className="offers-stats-grid">
        <div 
          className={`offers-stat-card card-yellow clickable ${activeTab === 'Offers' && statusFilter === '' && exclusiveFilter === '' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Offers'); setStatusFilter(''); setExclusiveFilter(''); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#3b82f6' }}
        >
          <div className="offers-stat-icon icon-yellow">
            <Tag />
          </div>
          <div className="offers-stat-value">{totalOffersCount}</div>
          <div className="offers-stat-label">Total Offer</div>
        </div>

        <div 
          className={`offers-stat-card card-green clickable ${activeTab === 'Coupons' && statusFilter === '' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Coupons'); setStatusFilter(''); setExclusiveFilter(''); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#3b82f6' }}
        >
          <div className="offers-stat-icon icon-green">
            <Ticket />
          </div>
          <div className="offers-stat-value">{totalCouponsCount}</div>
          <div className="offers-stat-label">Total Coupons</div>
        </div>

        <div 
          className={`offers-stat-card card-teal clickable ${activeTab === 'Offers' && statusFilter === 'Active' && exclusiveFilter === '' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Offers'); setStatusFilter('Active'); setExclusiveFilter(''); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#2ecc71' }}
        >
          <div className="offers-stat-icon icon-teal">
            <CheckCircle2 />
          </div>
          <div className="offers-stat-value">{activeOffersCount}</div>
          <div className="offers-stat-label">Active Offers</div>
        </div>

        <div
          className={`offers-stat-card card-teal clickable ${activeTab === 'Offers' && exclusiveFilter === 'true' && statusFilter === 'Active' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Offers'); setExclusiveFilter('true'); setStatusFilter('Active'); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#2ecc71' }}
        >
          <div className="offers-stat-icon icon-teal"><CheckCircle2 /></div>
          <div className="offers-stat-value">{activeExclusiveOffersCount}</div>
          <div className="offers-stat-label">Active Exclusive Offers</div>
        </div>

        <div 
          className={`offers-stat-card card-pink clickable ${activeTab === 'Coupons' && statusFilter === 'Active' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Coupons'); setStatusFilter('Active'); setExclusiveFilter(''); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#2ecc71' }}
        >
          <div className="offers-stat-icon icon-pink">
            <Clock />
          </div>
          <div className="offers-stat-value">{activeCouponsCount}</div>
          <div className="offers-stat-label">Active Coupons</div>
        </div>

        <div
          className={`offers-stat-card card-yellow clickable ${activeTab === 'Limited Time Deals' ? 'active-filter' : ''}`}
          onClick={() => { setActiveTab('Limited Time Deals'); setExclusiveFilter(''); setSelectedBulkIds(new Set()); setCurrentPage(1); }}
          style={{ cursor: 'pointer', color: '#f59e0b' }}
        >
          <div className="offers-stat-icon icon-yellow">
            <Zap />
          </div>
          <div className="offers-stat-value">{limitedDealsMeta.count}</div>
          <div className="offers-stat-label">Limited Time Deals</div>
        </div>
      </div>
      )}

      {/* Main filter + tabs block */}
      <div
        className={isCouponFullscreen ? '' : 'dashboard-card-panel offers-tabs-card'}
      >
        {/* Tab switcher headers */}
        {!isCouponFullscreen && (
        <div className="offers-tab-headers-row" ref={tabListRef}>
          <button
            ref={offersTabRef}
            className={`offers-tab-btn ${activeTab === 'Offers' ? 'active' : ''}`}
            onClick={() => { setActiveTab('Offers'); setSelectedBulkIds(new Set()); setCurrentPage(1); }}
          >
            Offers
          </button>
          <button
            ref={couponsTabRef}
            className={`offers-tab-btn ${activeTab === 'Coupons' ? 'active' : ''}`}
            onClick={() => { setActiveTab('Coupons'); setExclusiveFilter(''); setSelectedBulkIds(new Set()); setCurrentPage(1); }}
          >
            Coupons
          </button>
          <button
            ref={dealsTabRef}
            className={`offers-tab-btn ${activeTab === 'Limited Time Deals' ? 'active' : ''}`}
            onClick={() => { setActiveTab('Limited Time Deals'); setExclusiveFilter(''); setSelectedBulkIds(new Set()); setCurrentPage(1); }}
          >
            Limited Time Deals
          </button>
          <span
            className="offers-tab-indicator"
            style={{ left: tabIndicator.left, width: tabIndicator.width }}
            aria-hidden="true"
          />
        </div>
        )}

        {activeTab === 'Coupons' ? (
          <div style={isCouponFullscreen ? undefined : { padding: '20px' }}>
            <CouponManagementWorkspace
              showToast={showToast}
              onSubViewChange={setCouponFullscreenMode}
            />
          </div>
        ) : (
        <>
        {/* Tab actions (Filters, search, and Add button) */}
        <div className="table-filter-bar offers-filters-bar">
          <div className="table-search-wrapper" style={{ width: '280px' }}>
            <Search />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
            />
          </div>

          <div className="filter-actions-right">
            <div className="orders-select-wrapper">
              <select
                className="status-select"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              >
                <option value="">Select Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Sheduled">Scheduled</option>
                <option value="Scheduled">Scheduled</option>
                <option value="Ending">Ending</option>
              </select>
              <ChevronDown className="select-chevron" />
            </div>
            {activeTab === 'Offers' && (
              <div className="orders-select-wrapper">
                <select
                  className="status-select"
                  value={exclusiveFilter}
                  onChange={(e) => { setExclusiveFilter(e.target.value); setCurrentPage(1); }}
                  aria-label="Exclusive offer filter"
                >
                  <option value="">All Offers</option>
                  <option value="true">Exclusive</option>
                  <option value="false">Not Exclusive</option>
                </select>
                <ChevronDown className="select-chevron" />
              </div>
            )}

            <button
              type="button"
              className="refresh-btn-secondary"
              onClick={() => {
                if (activeTab === 'Limited Time Deals') {
                  fetchLimitedTimeDeals(currentPage, itemsPerPage, true)
                } else {
                  fetchOffersCoupons(true)
                }
              }}
              disabled={activeTab === 'Limited Time Deals' ? limitedDealsLoading : loading}
              title={activeTab === 'Limited Time Deals' ? 'Refresh Limited Time Deals' : 'Refresh Offers & Coupons'}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                backgroundColor: '#ffffff',
                border: '1px solid #cfd8dc',
                borderRadius: '8px',
                cursor: (activeTab === 'Limited Time Deals' ? limitedDealsLoading : loading) ? 'not-allowed' : 'pointer',
                color: '#455a64',
                fontSize: '13px',
                fontWeight: '600',
                transition: 'all 0.2s',
              }}
            >
              <RotateCw className={(activeTab === 'Limited Time Deals' ? limitedDealsLoading : loading) ? 'btn-spinner' : ''} style={{ width: '15px', height: '15px' }} />
              <span>Refresh</span>
            </button>

            {activeTab !== 'Limited Time Deals' && (
              <button
                className="add-offer-green-btn"
                onClick={handleOpenAdd}
              >
                <Plus style={{ width: '16px', height: '16px' }} />
                {activeTab === 'Offers' || activeTab === 'Exclusive Offers' ? 'Add Offer' : 'Add Coupon'}
              </button>
            )}
          </div>
        </div>

        {/* Fetch error banner if any */}
        {(activeTab === 'Limited Time Deals' ? limitedDealsError : fetchError) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 18px',
              margin: '0 20px 16px 20px',
              backgroundColor: '#fff3e0',
              border: '1px solid #ffe0b2',
              borderRadius: '8px',
              color: '#e65100',
              fontSize: '13px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={18} />
              <span>{activeTab === 'Limited Time Deals' ? limitedDealsError : fetchError}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {activeTab !== 'Limited Time Deals' && exclusiveFilter && (
                <button
                  type="button"
                  onClick={() => { setExclusiveFilter(''); setCurrentPage(1); }}
                  style={{
                    background: '#ffffff',
                    color: '#e65100',
                    border: '1px solid #e65100',
                    borderRadius: '6px',
                    padding: '4px 10px',
                    fontSize: '12px',
                    fontWeight: '600',
                    cursor: 'pointer',
                  }}
                >
                  Reset Filter
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'Limited Time Deals') {
                    fetchLimitedTimeDeals(currentPage, itemsPerPage, true)
                  } else {
                    fetchOffersCoupons(true)
                  }
                }}
                style={{
                  background: '#e65100',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {activeTab !== 'Limited Time Deals' && (
          <BulkDeleteBar
            selectedCount={selectedBulkIds.size}
            itemLabel={activeTab === 'Coupons' ? 'coupon' : 'offer'}
            pluralLabel={activeTab === 'Coupons' ? 'coupons' : 'offers'}
            loading={bulkDeleteLoading}
            onDeleteConfirm={handleBulkDeleteItems}
            onClear={() => setSelectedBulkIds(new Set())}
          />
        )}

        {/* Offers list rendering */}
        {activeTab === 'Exclusive Offers' ? (
          <div className="exclusive-offers-grid">
            {loading ? (
              <div className="exclusive-offers-loading"><Loader2 className="btn-spinner" size={20} /> Loading exclusive offers...</div>
            ) : paginatedExclusiveOffers.length > 0 ? (
              paginatedExclusiveOffers.map((offer) => (
                <article key={offer.id} className="exclusive-offer-card">
                  <div className="exclusive-offer-card-image">
                    {offer.image ? (
                      <img src={offer.image} alt={offer.name} />
                    ) : (
                      <div className="exclusive-offer-card-placeholder">No banner</div>
                    )}
                    <div className="exclusive-offer-name-overlay">{offer.name || 'Untitled Exclusive Offer'}</div>
                    <span className={`exclusive-offer-status ${normalizeOfferStatus(offer.status).toLowerCase()}`}>
                      {normalizeOfferStatus(offer.status)}
                    </span>
                  </div>
                  <div className="exclusive-offer-card-body">
                    <span className="exclusive-offer-discount">{offer.discount ? `${offer.discount}% OFF` : offer.value}</span>
                    <h3>{offer.name}</h3>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#6d28d9' }}>
                      Category: {resolveOfferCategoryLabel(offer.raw || offer, offerCategoryNameMap)}
                    </span>
                    {offer.description && (
                      <div className="exclusive-offer-description rte-preview-box" dangerouslySetInnerHTML={{ __html: offer.description }} />
                    )}
                    <div className="exclusive-offer-actions">
                      <button type="button" onClick={() => handleViewItem(offer, 'offer')}><Eye size={15} /> View</button>
                      <button type="button" onClick={() => handleOpenEdit(offer, 'offer')}><Edit size={15} /> Edit</button>
                      <button type="button" onClick={() => handleToggleStatus(offer, 'offer')} disabled={togglingId === (offer._id || offer.id)}>
                        {normalizeOfferStatus(offer.status) === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button type="button" className="danger" onClick={() => handleDeleteItem(offer, 'offer')}><Trash2 size={15} /> Delete</button>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="exclusive-offers-empty">No exclusive offers found.</div>
            )}
          </div>
        ) : activeTab === 'Limited Time Deals' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {limitedDealsMeta.serverTime && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12px', color: '#64748b' }}>
                <span>Live customer Limited Time Deals feed ({limitedDealsMeta.count} product{limitedDealsMeta.count === 1 ? '' : 's'}, {filteredLimitedOffers.length} offer{filteredLimitedOffers.length === 1 ? '' : 's'})</span>
                <span>Server Time: {new Date(limitedDealsMeta.serverTime).toLocaleString()}</span>
              </div>
            )}

            {filteredLimitedOffers.length > 0 && (
              <div className="admins-table-wrapper">
                <table className="admins-table offers-table">
                  <thead>
                    <tr>
                      <th style={{ width: '80px' }}>Sr.No.</th>
                      <th>Offer Image</th>
                      <th>Deal Offer Name</th>
                      <th>Discount</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLimitedOffers.map((offer, idx) => {
                      const imgUrl = extractOfferImage(offer)
                      const offerTitle = offer.offerName || offer.title || offer.name || 'Limited Time Offer'
                      const discountDisplay = offer.value || (offer.discountPercent !== undefined ? `${offer.discountPercent}% OFF` : (offer.discount !== undefined ? `${offer.discount}% OFF` : '-'))
                      return (
                        <tr key={offer._id || offer.id || `ltd-offer-${idx}`}>
                          <td style={{ fontWeight: '500' }}>{idx + 1}</td>
                          <td>
                            {imgUrl ? (
                              <img src={imgUrl} alt={offerTitle} className="table-offer-banner-img" />
                            ) : (
                              <div className="table-offer-banner-empty" title="No image">
                                <span>No image</span>
                              </div>
                            )}
                          </td>
                          <td style={{ fontWeight: '600' }}>{offerTitle}</td>
                          <td style={{ fontWeight: '500' }}>{discountDisplay}</td>
                          <td>
                            <span className={`offer-status-badge ${normalizeOfferStatus(offer.status).toLowerCase()}`}>
                              {normalizeOfferStatus(offer.status)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="admins-table-wrapper">
              <table className="admins-table offers-table">
                <thead>
                  <tr>
                    <th style={{ width: '70px' }}>Sr.No.</th>
                    <th>Image</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Actual Price</th>
                    <th>Deal Price</th>
                    <th>Discount</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {limitedDealsLoading ? (
                    <tr>
                      <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#607d8b' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                          <Loader2 className="btn-spinner" size={20} color="#2e7d32" />
                          <span style={{ fontWeight: 500 }}>Loading limited time deals...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredLimitedProducts.length > 0 ? (
                    filteredLimitedProducts.map((p, idx) => {
                      const rawImg = Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : (p.image || p.categoryId?.image || '')
                      const imgUrl = resolveOfferImageUrl(rawImg)
                      const actualPrice = Number(p.price ?? 0)
                      const dealPrice = Number(p.discountPrice ?? p.price ?? 0)
                      const discountPct = Number(p.discountPercent ?? 0)
                      const srNo = hasLimitedDealsClientFilter ? idx + 1 : ((currentPage - 1) * itemsPerPage) + idx + 1
                      return (
                        <tr key={p._id || p.id || `ltd-prod-${idx}`}>
                          <td style={{ fontWeight: '500' }}>{srNo}</td>
                          <td>
                            {imgUrl ? (
                              <img src={imgUrl} alt={p.productName || 'Deal product'} className="table-offer-banner-img" />
                            ) : (
                              <div className="table-offer-banner-empty" title="No image">
                                <span>No image</span>
                              </div>
                            )}
                          </td>
                          <td>
                            <div style={{ fontWeight: '600', color: '#0f172a' }}>{p.productName || p.name || 'Untitled Product'}</div>
                            {(p.brandName || p.vendor?.storeName || p.vendor?.name) && (
                              <div style={{ fontSize: '12px', color: '#64748b' }}>
                                {[p.brandName, p.vendor?.storeName || p.vendor?.name].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td style={{ fontWeight: '500' }}>{p.categoryId?.name || '-'}</td>
                          <td style={{ color: dealPrice < actualPrice ? '#94a3b8' : '#0f172a', textDecoration: dealPrice < actualPrice ? 'line-through' : 'none' }}>
                            ₹{actualPrice.toLocaleString('en-IN')}
                          </td>
                          <td style={{ fontWeight: '700', color: '#15803d' }}>
                            ₹{dealPrice.toLocaleString('en-IN')}
                          </td>
                          <td>
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '999px',
                              background: '#fef3c7',
                              color: '#b45309',
                              fontSize: '12px',
                              fontWeight: 700,
                            }}>
                              {discountPct}% OFF
                            </span>
                          </td>
                          <td style={{ fontWeight: '500' }}>{p.stock ?? 0}</td>
                          <td>
                            <span className={`offer-status-badge ${normalizeOfferStatus(p.status).toLowerCase()}`}>
                              {normalizeOfferStatus(p.status)}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  ) : (
                    <tr>
                      <td colSpan="9" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                        No limited time deals found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'Offers' ? (
          <div className="admins-table-wrapper">
            <table className="admins-table offers-table">
              <thead>
                <tr>
                  <th style={{ width: '48px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label="Select all offers on this page"
                      checked={paginatedOffers.length > 0 && paginatedOffers.every(o => selectedBulkIds.has(String(o._id || o.id)))}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setSelectedBulkIds(prev => {
                          const next = new Set(prev)
                          paginatedOffers.forEach(o => {
                            const key = String(o._id || o.id || '')
                            if (!key) return
                            if (checked) next.add(key)
                            else next.delete(key)
                          })
                          return next
                        })
                      }}
                    />
                  </th>
                  <th style={{ width: '80px' }}>Sr.No.</th>
                  <th>Offer Image</th>
                  <th>Offer Name</th>
                  <th>Value</th>
                  <th>Status</th>
                  <th style={{ width: '120px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: '#607d8b' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                        <Loader2 className="btn-spinner" size={20} color="#2e7d32" />
                        <span style={{ fontWeight: 500 }}>Loading offers & coupons...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedOffers.length > 0 ? (
                  paginatedOffers.map((o) => {
                    const offerRowKey = String(o._id || o.id || '')
                    return (
                    <tr key={o.id}>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          className="table-bulk-checkbox"
                          aria-label={`Select ${o.name || 'offer'}`}
                          checked={selectedBulkIds.has(offerRowKey)}
                          onChange={() => {
                            if (!offerRowKey) return
                            setSelectedBulkIds(prev => {
                              const next = new Set(prev)
                              if (next.has(offerRowKey)) next.delete(offerRowKey)
                              else next.add(offerRowKey)
                              return next
                            })
                          }}
                        />
                      </td>
                      <td style={{ fontWeight: '500' }}>{o.srNo}</td>
                      <td>
                        {o.image ? (
                          <img src={o.image} alt={o.name} className="table-offer-banner-img" />
                        ) : (
                          <div className="table-offer-banner-empty" title="No image uploaded">
                            <span>No image</span>
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: '600' }}>
                        {o.name}
                        {isSpecialOfferItem(o) && (
                          <span style={{
                            display: 'inline-block',
                            marginLeft: '8px',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: '#e8f5e9',
                            color: '#2e7d32',
                            fontSize: '11px',
                            fontWeight: 700,
                          }}>
                            Exclusive
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: '500' }}>{o.value}</td>
                      <td>
                        <span
                          className={`offer-status-badge ${o.status ? o.status.toLowerCase() : 'inactive'}`}
                          onClick={() => handleToggleStatus(o, 'offer')}
                          title="Click to toggle status (Active / Inactive)"
                          style={{ cursor: 'pointer' }}
                        >
                          {togglingId === (o._id || o.id) ? 'Updating...' : o.status}
                        </span>
                      </td>
                      <td>
                        <div className="offers-actions-row">
                          <button
                            className="offer-action-btn view"
                            onClick={() => handleViewItem(o, 'offer')}
                            aria-label="View Offer"
                          >
                            <Eye style={{ width: '16px', height: '16px' }} />
                          </button>
                          <button
                            className="offer-action-btn edit"
                            onClick={() => handleOpenEdit(o, 'offer')}
                            aria-label="Edit Offer"
                          >
                            <Edit style={{ width: '16px', height: '16px' }} />
                          </button>
                          <button
                            className="offer-action-btn delete"
                            onClick={() => handleDeleteItem(o, 'offer')}
                            aria-label="Delete Offer"
                          >
                            <Trash2 style={{ width: '16px', height: '16px' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                      No offers found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Coupons list rendering */
          <div className="admins-table-wrapper">
            <table className="admins-table coupons-table">
              <thead>
                <tr>
                  <th style={{ width: '48px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label="Select all coupons on this page"
                      checked={paginatedCoupons.length > 0 && paginatedCoupons.every(c => selectedBulkIds.has(String(c._id || c.id)))}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setSelectedBulkIds(prev => {
                          const next = new Set(prev)
                          paginatedCoupons.forEach(c => {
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
                  <th style={{ width: '80px' }}>Sr.No.</th>
                  <th>Coupon Code</th>
                  <th>Discount</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Status</th>
                  <th style={{ width: '120px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: '#607d8b' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                        <Loader2 className="btn-spinner" size={20} color="#2e7d32" />
                        <span style={{ fontWeight: 500 }}>Loading coupons...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedCoupons.length > 0 ? (
                  paginatedCoupons.map((c) => {
                    const couponRowKey = String(c._id || c.id || '')
                    return (
                    <tr key={c.id}>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          className="table-bulk-checkbox"
                          aria-label={`Select ${c.code || 'coupon'}`}
                          checked={selectedBulkIds.has(couponRowKey)}
                          onChange={() => {
                            if (!couponRowKey) return
                            setSelectedBulkIds(prev => {
                              const next = new Set(prev)
                              if (next.has(couponRowKey)) next.delete(couponRowKey)
                              else next.add(couponRowKey)
                              return next
                            })
                          }}
                        />
                      </td>
                      <td style={{ fontWeight: '500' }}>{c.srNo}</td>
                      <td style={{ fontWeight: '700', color: '#2e7d32' }}>{c.code}</td>
                      <td style={{ fontWeight: '500' }}>{c.discount}</td>
                      <td>{formatDateNoComma(c.startDate)}</td>
                      <td>{formatDateNoComma(c.endDate)}</td>
                      <td>
                        <span
                          className={`offer-status-badge ${c.status ? c.status.toLowerCase() : 'inactive'}`}
                          onClick={() => handleToggleStatus(c, 'coupon')}
                          title="Click to toggle status (Active / Inactive)"
                          style={{ cursor: 'pointer' }}
                        >
                          {togglingId === (c._id || c.id) ? 'Updating...' : c.status}
                        </span>
                      </td>
                      <td>
                        <div className="offers-actions-row">
                          <button
                            className="offer-action-btn view"
                            onClick={() => handleViewItem(c, 'coupon')}
                            aria-label="View Coupon"
                          >
                            <Eye style={{ width: '16px', height: '16px' }} />
                          </button>
                          <button
                            className="offer-action-btn edit"
                            onClick={() => handleOpenEdit(c, 'coupon')}
                            aria-label="Edit Coupon"
                          >
                            <Edit style={{ width: '16px', height: '16px' }} />
                          </button>
                          <button
                            className="offer-action-btn delete"
                            onClick={() => handleDeleteItem(c, 'coupon')}
                            aria-label="Delete Coupon"
                          >
                            <Trash2 style={{ width: '16px', height: '16px' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                      No coupons found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Entries and Pagination */}
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(nextLimit)
            setCurrentPage(1)
          }}
          extraText={selectedBulkIds.size > 0 ? `${selectedBulkIds.size} selected` : ''}
        />
        </>
        )}
      </div>

      {/* Add / Edit Form Modal Overlay */}
      {(isAdding || editingOffer || editingCoupon) && (() => {
        const isOfferModal = editingOffer ? true : (editingCoupon ? false : activeTab !== 'Coupons')
        const closeModal = () => {
          if (!isSubmitting) {
            editFetchSeqRef.current += 1
            setEditLoading(false)
            setIsAdding(false)
            setEditingOffer(null)
            setEditingCoupon(null)
            setFormError(null)
            setIsExclusiveError('')
            setDescriptionError('')
            setApplicableCategoryError('')
          }
        }
        return (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="offer-form-modal-box" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="offer-modal-header-row">
              <h2>
                {isAdding
                  ? (isOfferModal ? 'Add Offer' : 'Add Coupon')
                  : (editingOffer ? 'Edit Offer' : 'Edit Coupon')}
              </h2>
              <button
                className="offer-modal-circle-close"
                onClick={closeModal}
                disabled={isSubmitting}
                aria-label="Close modal"
                title="Close"
              >
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>

            {editLoading && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#2e7d32', marginBottom: '12px', fontWeight: 500 }}>
                <Loader2 className="btn-spinner" size={14} />
                <span>Syncing saved details from server...</span>
              </div>
            )}

            {formError && (
              <div
                style={{
                  padding: '10px 14px',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #f87171',
                  borderRadius: '8px',
                  color: '#b91c1c',
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '16px',
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={isAdding ? handleAddSubmit : handleEditSubmit} className="offer-modal-form">
              {isOfferModal ? (
                /* Offers Fields */
                <>
                  <div className="offer-modal-field">
                    <label>Offer Title / Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Festival Sale"
                      value={formData.title ?? formData.name ?? ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setFormData((prev) => ({ ...prev, title: val, name: val, offerName: val }))
                      }}
                      required
                    />
                  </div>

                  <div className="offer-modal-field">
                    <label>Discount Value (%) *</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      placeholder="e.g. 20"
                      value={formData.discount !== undefined && formData.discount !== null ? formData.discount : ''}
                      onChange={(e) => {
                        const val = e.target.value
                        setFormData((prev) => ({ ...prev, discount: val, value: val !== '' ? `${val}% off` : '' }))
                      }}
                      required
                    />
                  </div>

                  <div className="exclusive-offer-toggle-row">
                    <div>
                      <label>Exclusive Offer</label>
                      <p>Mark this offer as an Exclusive Offer (max {MAX_ACTIVE_EXCLUSIVE_OFFERS} active).</p>
                    </div>
                    <label className="exclusive-offer-toggle">
                      <input
                        type="checkbox"
                        checked={formData.isExclusive}
                        disabled={isExclusiveToggleDisabled}
                        onChange={(e) => {
                          const nextChecked = e.target.checked
                          if (nextChecked && isExclusiveLimitReached && !editingOfferWasExclusive) {
                            setIsExclusiveError(EXCLUSIVE_LIMIT_MESSAGE)
                            return
                          }
                          setIsExclusiveError('')
                          setFormData((prev) => ({ ...prev, isExclusive: nextChecked }))
                        }}
                      />
                      <span className="exclusive-offer-toggle-track" />
                    </label>
                  </div>
                  {(isExclusiveError || isExclusiveToggleDisabled) && (
                    <div className="exclusive-offer-limit-message" role="alert">
                      {isExclusiveError || EXCLUSIVE_LIMIT_MESSAGE}
                    </div>
                  )}

                  <div className="offer-modal-field">
                    <label htmlFor="offer-applicable-category">Applicable Category *</label>
                    <div className="orders-select-wrapper">
                      <select
                        id="offer-applicable-category"
                        className="status-select"
                        value={formData.applicableCategory}
                        disabled={categoriesLoading}
                        onChange={(e) => {
                          setApplicableCategoryError('')
                          setFormData((prev) => ({ ...prev, applicableCategory: e.target.value }))
                        }}
                      >
                        <option value="">
                          {categoriesLoading
                            ? 'Loading categories...'
                            : (categoriesError ? 'Unable to load categories' : 'Select Category')}
                        </option>
                        <option value="ALL">All Categories</option>
                        {offerCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                        {formData.applicableCategory &&
                          formData.applicableCategory !== 'ALL' &&
                          !offerCategories.some((c) => c.id === formData.applicableCategory) && (
                            <option value={formData.applicableCategory}>
                              {formData.applicableCategoryName || 'Selected Category'}
                            </option>
                          )}
                      </select>
                      <ChevronDown className="select-chevron" />
                    </div>
                    {categoriesError && (
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '4px', fontSize: '12px', color: '#b91c1c' }}>
                        <span>{categoriesError}</span>
                        <button
                          type="button"
                          onClick={fetchOfferCategories}
                          style={{ background: 'none', border: 'none', color: '#6d28d9', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                    {!categoriesLoading && !categoriesError && offerCategories.length === 0 && (
                      <div style={{ marginTop: '4px', fontSize: '12px', color: '#64748b' }}>
                        No active categories found. You can select All Categories.
                      </div>
                    )}
                    {applicableCategoryError && (
                      <div className="exclusive-offer-limit-message" role="alert">
                        {applicableCategoryError}
                      </div>
                    )}
                  </div>

                  <div className="offer-modal-field">
                    <label>Tags</label>
                    <input
                      type="text"
                      placeholder="e.g. Clothing, Sale, Summer"
                      value={formData.tags}
                      onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    />
                  </div>

                  <div className="offer-modal-field">
                    <label>Description</label>
                    <RichTextEditor
                      value={formData.description}
                      onChange={(description) => {
                        setFormData((prev) => ({ ...prev, description }))
                        if (String(description || '').length > MAX_DESCRIPTION_LENGTH) {
                          setDescriptionError(`Description cannot exceed ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters (${String(description).length.toLocaleString()}/${MAX_DESCRIPTION_LENGTH.toLocaleString()}).`)
                        } else {
                          setDescriptionError('')
                        }
                      }}
                      placeholder="Enter rich offer description..."
                      minHeight="180px"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', fontSize: '12px' }}>
                      <span style={{ color: descriptionError ? '#b91c1c' : '#64748b', fontWeight: descriptionError ? 600 : 400 }} role={descriptionError ? 'alert' : undefined}>
                        {descriptionError || `Max ${MAX_DESCRIPTION_LENGTH.toLocaleString()} characters`}
                      </span>
                      <span style={{ color: String(formData.description || '').length > MAX_DESCRIPTION_LENGTH ? '#b91c1c' : '#64748b' }}>
                        {String(formData.description || '').length.toLocaleString()} / {MAX_DESCRIPTION_LENGTH.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="offer-modal-field">
                    <input
                      type="file"
                      ref={fileInputRef}
                      style={{ display: 'none' }}
                      accept="image/*"
                      onChange={handleFileChange}
                    />
                    <div className="offer-upload-dashed-box" onClick={handleImageUploadClick}>
                      {formData.image ? (
                        <div className="upload-image-preview-container">
                          <img src={formData.image} alt="Preview" className="upload-preview-banner" />
                          <div className="upload-preview-overlay">
                            <Upload style={{ width: '20px', height: '20px' }} />
                            <span>Change Offer Image</span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <Upload style={{ width: '22px', height: '22px', color: 'var(--primary-color, #8b5cf6)' }} />
                          <span>Upload Offer Image</span>
                        </>
                      )}
                    </div>
                    {formData.image && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setFormData((prev) => ({ ...prev, image: '', imageFile: null }))
                          if (fileInputRef.current) fileInputRef.current.value = ''
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#e53935',
                          fontSize: '12px',
                          cursor: 'pointer',
                          marginTop: '6px',
                          fontWeight: 500,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Trash2 style={{ width: '13px', height: '13px' }} />
                        <span>Remove image (keep blank)</span>
                      </button>
                    )}
                  </div>

                  <div className="offer-modal-field">
                    <label>Status</label>
                    <div className="orders-select-wrapper">
                      <select
                        className="status-select"
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      >
                        <option value="Active">Active (True)</option>
                        <option value="Inactive">Inactive (False)</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Ending">Ending</option>
                      </select>
                      <ChevronDown className="select-chevron" />
                    </div>
                  </div>
                </>
              ) : (
                /* Coupons Fields */
                <>
                  <div className="offer-modal-field">
                    <label>Coupon Code / Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. FESTIVAL20"
                      value={formData.title || formData.code}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value, code: e.target.value })}
                      required
                    />
                  </div>

                  <div className="offer-modal-field">
                    <label>Discount Value (%) *</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      placeholder="e.g. 20"
                      value={formData.discount !== undefined && formData.discount !== '' ? formData.discount : ''}
                      onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
                      required
                    />
                  </div>

                  <div className="offer-modal-field">
                    <label>Location</label>
                    <div className="orders-select-wrapper">
                      <select
                        className="status-select"
                        value={formData.location}
                        onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                      >
                        <option value="Home">Home</option>
                        <option value="Electronics">Electronics</option>
                        <option value="Fashion">Fashion</option>
                      </select>
                      <ChevronDown className="select-chevron" />
                    </div>
                  </div>

                  <div className="offer-modal-field">
                    <label>Status</label>
                    <div className="orders-select-wrapper">
                      <select
                        className="status-select"
                        value={formData.status}
                        onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      >
                        <option value="Active">Active (True)</option>
                        <option value="Inactive">Inactive (False)</option>
                        <option value="Scheduled">Scheduled</option>
                        <option value="Ending">Ending</option>
                      </select>
                      <ChevronDown className="select-chevron" />
                    </div>
                  </div>
                </>
              )}

              {/* Start Date & End Date Row (Used by both) */}
              <div className="offer-modal-form-row">
                <div className="offer-modal-field flex-1">
                  <label>Start Date *</label>
                  <div className="date-input-wrapper">
                    <input
                      type="date"
                      value={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                      required
                    />
                    <Calendar className="date-calendar-icon" />
                  </div>
                </div>

                <div className="offer-modal-field flex-1">
                  <label>End Date *</label>
                  <div className="date-input-wrapper">
                    <input
                      type="date"
                      value={formData.endDate}
                      onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                      required
                    />
                    <Calendar className="date-calendar-icon" />
                  </div>
                </div>
              </div>

              {/* Action Buttons Cancel / Add or Save */}
              <div className="offer-modal-buttons-row">
                <button
                  type="button"
                  className="offer-btn-cancel"
                  disabled={isSubmitting}
                  onClick={closeModal}
                >
                  Cancel
                </button>
                <button type="submit" className="offer-btn-submit" disabled={isSubmitting || editLoading}>
                  {isSubmitting ? (
                    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                      <Loader2 className="btn-spinner" size={16} />
                      <span>{isAdding ? 'Creating...' : 'Saving...'}</span>
                    </span>
                  ) : isAdding ? (
                    'Add'
                  ) : (
                    'Save'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
        )
      })()}

      {/* Custom Delete Confirmation Modal */}
      {deletingItem && (
        <div className="modal-overlay" onClick={() => !isDeleting && setDeletingItem(null)}>
          <div
            className="offer-delete-modal-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-delete-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="offer-modal-header-row">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="offer-delete-header-icon">
                  <Trash2 size={17} />
                </span>
                <h2 id="offer-delete-modal-title">
                  Delete {deletingItem.type === 'offer' ? 'Offer' : 'Coupon'}
                </h2>
              </div>
              <button
                type="button"
                className="offer-modal-circle-close"
                onClick={() => !isDeleting && setDeletingItem(null)}
                disabled={isDeleting}
                aria-label="Close delete confirmation"
              >
                <X size={18} />
              </button>
            </div>

            <div className="offer-delete-modal-body">
              <p className="delete-modal-question">
                Are you sure you want to delete{' '}
                {deletingItem.name ? (
                  <strong style={{ color: 'var(--primary-dark, #6d28d9)' }}>
                    &ldquo;{deletingItem.name}&rdquo;
                  </strong>
                ) : (
                  'this item'
                )}
                ?
              </p>
              <p className="offer-delete-modal-subtext">
                This action cannot be undone.
              </p>

              <div className="delete-modal-actions">
                <button
                  type="button"
                  className="delete-btn-cancel"
                  onClick={() => setDeletingItem(null)}
                  disabled={isDeleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="delete-btn-confirm"
                  onClick={handleConfirmDelete}
                  disabled={isDeleting}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  {isDeleting ? (
                    <>
                      <Loader2 className="btn-spinner" size={16} />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OffersCoupons
