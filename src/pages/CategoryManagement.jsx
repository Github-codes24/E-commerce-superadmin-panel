import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { LayoutGrid, Package, CheckSquare, AlertTriangle, Eye, Edit, Trash2, Search, ArrowLeft, Upload, Plus, ChevronDown, Check, X, ChevronRight, ChevronLeft, Loader2, RefreshCw, AlertCircle, Maximize2, ZoomIn, ZoomOut, CheckCircle2 } from 'lucide-react'
import {
  getAllCategories, createCategory, getCategoryById, updateCategory, deleteCategory, updateCategoryStatus,
  getAllProducts, getSuperAdminParentCategories, createSuperAdminParentCategory,
  getSuperAdminParentCategoryById, updateSuperAdminParentCategory,
  updateSuperAdminParentCategoryVisibility, deleteSuperAdminParentCategory,
  getSuperAdminMainCategorySubcategories, getSuperAdminParentCategorySubcategories,
  getSuperAdminSubcategories, getSuperAdminSubcategoryById, createSuperAdminSubcategory, updateSuperAdminSubcategory,
  updateSuperAdminSubcategoryStatus, deleteSuperAdminSubcategory
} from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './CategoryManagement.css'

// Universal safe string & number extractors to guarantee NO object can ever be rendered as a React child (prevents React Minified Error #31)
export const toSafeString = (val, fallback = '') => {
  if (val === null || val === undefined) return fallback
  if (typeof val === 'string') return val
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  if (typeof val === 'object') {
    if (typeof val.name === 'string') return val.name
    if (typeof val.subcategoryName === 'string') return val.subcategoryName
    if (typeof val.title === 'string') return val.title
    if (typeof val.categoryName === 'string') return val.categoryName
    if (typeof val.productName === 'string') return val.productName
    if (typeof val.description === 'string') return val.description
    if (typeof val.slug === 'string') return val.slug
    if (typeof val.text === 'string') return val.text
    if (typeof val.label === 'string') return val.label
    if (typeof val.value === 'string' || typeof val.value === 'number') return String(val.value)
    if (typeof val.en === 'string') return val.en
    if (typeof val.hi === 'string') return val.hi
    if (val.name && typeof val.name === 'object') return toSafeString(val.name, fallback)
    if (val.title && typeof val.title === 'object') return toSafeString(val.title, fallback)
    if (val.description && typeof val.description === 'object') return toSafeString(val.description, fallback)
    return fallback
  }
  return String(val)
}

export const toSafeNumber = (val, fallback = 0) => {
  if (typeof val === 'number' && !isNaN(val)) return val
  if (typeof val === 'string') {
    const num = parseFloat(val.replace(/[^0-9.-]+/g, ''))
    return !isNaN(num) ? num : fallback
  }
  if (typeof val === 'object' && val !== null) {
    if (typeof val.count === 'number') return val.count
    if (typeof val.total === 'number') return val.total
    if (typeof val.length === 'number') return val.length
  }
  return fallback
}

const extractSubcategoriesList = (res) => {
  if (Array.isArray(res)) return res
  const candidates = [
    res?.subcategories, res?.subCategories, res?.parentCategories,
    res?.data?.subcategories, res?.data?.subCategories, res?.data?.parentCategories, res?.data?.data,
    res?.data?.items, res?.data?.results, res?.data, res?.message?.subcategories, res?.message?.subCategories,
    res?.message?.data?.subcategories, res?.message?.data?.subCategories,
    res?.message?.data?.items, res?.message?.data, res?.message?.items, res?.message
  ]
  return candidates.find(Array.isArray) || []
}

const fetchAllSubcategoryPages = async (fetchPage) => {
  const firstResponse = await fetchPage({ page: 1, limit: 100 })
  const firstItems = extractSubcategoriesList(firstResponse)
  const pagination = firstResponse?.pagination || firstResponse?.data?.pagination || firstResponse?.message?.pagination
  const limit = Number(pagination?.limit) || 100
  const totalItems = Number(pagination?.totalItems ?? pagination?.total ?? pagination?.totalCount)
  const totalPages = Number(pagination?.totalPages) ||
    (totalItems > 0 ? Math.ceil(totalItems / limit) : 1)

  if (totalPages <= 1) return firstItems

  const remainingResponses = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) => fetchPage({ page: index + 2, limit }))
  )
  return [...firstItems, ...remainingResponses.flatMap(extractSubcategoriesList)]
}

const getReferenceId = (value) => (
  value && typeof value === 'object' ? value._id || value.id : value
)

const createCategoryFormData = (values, imageFile) => {
  if (!imageFile) return values
  const formData = new FormData()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null) formData.append(key, String(value))
  })
  formData.append('image', imageFile)
  return formData
}

const formatSubcategoryItem = (item, index, category) => {
  const mainCategory = item.mainCategoryId || item.categoryId || item.mainCategory || item.category || {}
  const parentCategory = item.parentCategoryId || item.parentCategory || null
  const mainCategoryId = typeof mainCategory === 'object' ? (mainCategory._id || mainCategory.id) : mainCategory
  const parentCategoryId = parentCategory && typeof parentCategory === 'object'
    ? (parentCategory._id || parentCategory.id)
    : parentCategory
  const parentNameSource = parentCategory || mainCategory
  const parentName = typeof parentNameSource === 'object'
    ? (parentNameSource.name || parentNameSource.categoryName || item.parentCategoryName || (parentCategoryId ? '' : category.name))
    : (item.parentCategoryName || (parentCategoryId ? '' : category.name))
  const rawStatus = String(item.status || '').toLowerCase()
  const rawVisibility = String(item.visibility || '').toLowerCase()
  const visibilityValue = item.isVisible ?? item.visible ?? item.isActive
  const isVisible = visibilityValue !== undefined
    ? ![false, 0, '0', 'false', 'inactive', 'hidden'].includes(
      typeof visibilityValue === 'string' ? visibilityValue.toLowerCase() : visibilityValue
    )
    : !['inactive', 'hidden', 'false'].includes(rawStatus) &&
      !['inactive', 'hidden', 'false'].includes(rawVisibility)

  return {
    ...item,
    id: String(item._id || item.id || `subcategory-${index}`),
    _id: item._id || item.id,
    parentCategory: parentCategoryId ? toSafeString(parentName, '') : toSafeString(parentName, category.name),
    categoryId: mainCategoryId || category.rawId || category.id,
    mainCategoryId: mainCategoryId || category.rawId || category.id,
    parentCategoryId: parentCategoryId ? String(parentCategoryId) : '',
    name: toSafeString(item.name || item.subcategoryName || item.title, 'Unnamed Sub-Category'),
    productsCount: toSafeNumber(item.productsCount ?? item.productCount, 0),
    displayOrder: toSafeNumber(item.displayOrder ?? item.sortOrder, 0),
    status: isVisible ? 'active' : 'inactive',
    image: resolveSubcategoryImage(item.image || item.imageUrl || item.imageURL || item.subcategoryImage || item.icon),
    createdDate: toSafeString(item.createdDate || item.createdAt, '')
  }
}

const resolveSubcategoryImage = (image) => {
  const value = toSafeString(image, '').trim()
  if (!value || /^(https?:|data:|blob:)/i.test(value)) return value

  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
  const backendBase = apiBase.replace(/\/api\/?$/, '')
  const imagePath = value.startsWith('/') ? value : `/${value}`
  return `${backendBase}${imagePath}`
}

// Helper for local persistence of custom created / edited categories
export const CATEGORY_OVERRIDES_KEY = 'zyvora_category_overrides'

export const getStoredCategoryOverrides = () => {
  try {
    const saved = localStorage.getItem(CATEGORY_OVERRIDES_KEY)
    return saved ? JSON.parse(saved) : {}
  } catch {
    return {}
  }
}

export const saveCategoryOverride = (key, data) => {
  if (!key) return
  try {
    const overrides = getStoredCategoryOverrides()
    const cleanKey = String(key).trim().toLowerCase()
    overrides[cleanKey] = {
      ...(overrides[cleanKey] || {}),
      ...data
    }
    localStorage.setItem(CATEGORY_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch (e) {
    console.warn('Failed to save category override:', e)
  }
}

export const getCategoryOverride = (id, rawId, _id, name, slug) => {
  try {
    const overrides = getStoredCategoryOverrides()
    const keys = [
      id && String(id).trim().toLowerCase(),
      rawId && String(rawId).trim().toLowerCase(),
      _id && String(_id).trim().toLowerCase(),
      name && String(name).trim().toLowerCase(),
      name && getCanonicalCategoryKey(name),
      slug && String(slug).trim().toLowerCase()
    ].filter(Boolean)

    for (const k of keys) {
      if (overrides[k]) return overrides[k]
    }
  } catch {
    return null
  }
  return null
}

export const removeCategoryOverride = (key) => {
  if (!key) return
  try {
    const overrides = getStoredCategoryOverrides()
    const cleanKey = String(key).trim().toLowerCase()
    delete overrides[cleanKey]
    localStorage.setItem(CATEGORY_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch {}
}

const getStoredCustomCategories = () => {
  try {
    const saved = localStorage.getItem('zyvora_custom_categories')
    return saved ? JSON.parse(saved) : []
  } catch {
    return []
  }
}

const saveCustomCategories = (categories) => {
  try {
    localStorage.setItem('zyvora_custom_categories', JSON.stringify(categories))
  } catch (e) {
    console.warn('Failed to save custom categories to localStorage:', e)
  }
}

// Helper to get custom created products from localStorage
const getStoredCustomProducts = () => {
  try {
    const saved = localStorage.getItem('zyvora_custom_products')
    return saved ? JSON.parse(saved) : []
  } catch {
    return []
  }
}

// Inline SVG fallback avoids external placeholder host failures
const CATEGORY_FALLBACK_IMG =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80" fill="none"><rect width="80" height="80" rx="8" fill="%23f1f5f9"/><path d="M24 52L34 40L42 49L50 39L58 52H24Z" fill="%23cbd5e1"/><circle cx="31" cy="30" r="4" fill="%23cbd5e1"/></svg>'

const handleFallbackImgError = (e) => {
  if (e?.currentTarget?.dataset?.fallbackApplied) return
  if (e?.currentTarget?.dataset) e.currentTarget.dataset.fallbackApplied = '1'
  if (e?.currentTarget) e.currentTarget.src = CATEGORY_FALLBACK_IMG
}

const extractCategoriesPayload = (res) => {
  if (!res) return { categories: null, pagination: null, summary: null }
  if (Array.isArray(res)) return { categories: res, pagination: null, summary: null }

  const categoriesCandidates = [
    res?.data?.categories,
    res?.data?.data?.categories,
    res?.categories,
    res?.message?.categories,
    res?.data?.items,
    res?.data?.data?.items,
    res?.items,
    res?.data?.results,
    res?.results,
    res?.data?.data,
    res?.data,
    res?.message?.data,
    res?.message,
  ]
  const categories = categoriesCandidates.find(Array.isArray) || null

  const paginationCandidates = [
    res?.data?.pagination,
    res?.data?.data?.pagination,
    res?.pagination,
    res?.message?.pagination,
    res?.data?.meta,
    res?.meta,
  ]
  const pagination = paginationCandidates.find(
    (item) => item && typeof item === 'object' && !Array.isArray(item)
  ) || null

  const summaryCandidates = [
    res?.data?.summary,
    res?.data?.data?.summary,
    res?.summary,
    res?.message?.summary,
    res?.data?.stats,
    res?.stats,
  ]
  const summary = summaryCandidates.find(
    (item) => item && typeof item === 'object' && !Array.isArray(item)
  ) || null

  return { categories, pagination, summary }
}

const resolvePaginationMeta = (pagination, fallbackCount = 0, fallbackLimit = 10) => {
  if (!pagination || typeof pagination !== 'object') {
    const safeLimit = Math.max(1, Number(fallbackLimit) || 10)
    const safeTotal = Math.max(0, Number(fallbackCount) || 0)
    return {
      currentPage: 1,
      limit: safeLimit,
      totalCategories: safeTotal,
      totalPages: Math.max(1, Math.ceil(safeTotal / safeLimit) || 1)
    }
  }
  const currentPage = Number(pagination.currentPage ?? pagination.page) || 1
  const limit = Number(pagination.limit ?? pagination.perPage ?? pagination.pageSize) || fallbackLimit || 10
  const rawTotal = pagination.totalCategories ?? pagination.total ?? pagination.totalItems ?? pagination.totalCount ?? pagination.count
  const totalCategories = rawTotal !== undefined && rawTotal !== null && rawTotal !== '' && Number.isFinite(Number(rawTotal))
    ? Math.max(0, Number(rawTotal))
    : Math.max(0, Number(fallbackCount) || 0)
  const rawPages = pagination.totalPages ?? pagination.pages
  const totalPages = rawPages !== undefined && rawPages !== null && rawPages !== '' && Number.isFinite(Number(rawPages))
    ? Math.max(1, Number(rawPages))
    : Math.max(1, Math.ceil(totalCategories / Math.max(1, limit)) || 1)

  return { currentPage, limit, totalCategories, totalPages }
}

// Universal response extractor for products API responses
const extractProductsList = (res) => {
  if (!res) return []
  if (Array.isArray(res)) return res
  if (Array.isArray(res?.data?.products)) return res.data.products
  if (Array.isArray(res?.data?.data)) return res.data.data
  if (Array.isArray(res?.data?.items)) return res.data.items
  if (Array.isArray(res?.data?.result)) return res.data.result
  if (Array.isArray(res?.data?.results)) return res.data.results
  if (Array.isArray(res?.data?.docs)) return res.data.docs
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.message?.products)) return res.message.products
  if (Array.isArray(res?.message?.data)) return res.message.data
  if (Array.isArray(res?.message?.items)) return res.message.items
  if (Array.isArray(res?.message)) return res.message
  if (Array.isArray(res?.products)) return res.products
  if (Array.isArray(res?.items)) return res.items
  if (Array.isArray(res?.result)) return res.result
  if (Array.isArray(res?.results)) return res.results
  if (Array.isArray(res?.docs)) return res.docs
  return []
}

// Helper to normalize and unify category names across singular/plural variations (e.g. "Electronic Items" vs "Electronics Items", "Fashion" vs "Fashions", "Furnitures" vs "Furniture")
export const normalizeCategoryName = (name) => {
  if (!name) return ''
  const str = toSafeString(name, '')
  const trimmed = str.trim()
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ')

  if (lower === 'electronic items' || lower === 'electronics items' || lower === 'electronic item' || lower === 'electronics item') {
    return 'Electronics Items'
  }
  if (lower === 'fashion' || lower === 'fashions') {
    return 'Fashion'
  }
  if (lower === 'furniture' || lower === 'furnitures') {
    return 'Furniture'
  }
  if (lower === 'mobile' || lower === 'mobiles') {
    return 'Mobiles'
  }
  return trimmed
}

export const getCanonicalCategoryKey = (catName) => {
  if (!catName) return ''
  const str = toSafeString(catName, '')
  let cleaned = str.trim().toLowerCase().replace(/\s+/g, ' ')

  if (cleaned === 'electronic items' || cleaned === 'electronics items' || cleaned === 'electronic item' || cleaned === 'electronics item') {
    return 'electronics items'
  }
  if (cleaned === 'fashion' || cleaned === 'fashions') {
    return 'fashion'
  }
  if (cleaned === 'furniture' || cleaned === 'furnitures') {
    return 'furniture'
  }
  if (cleaned === 'mobile' || cleaned === 'mobiles') {
    return 'mobiles'
  }
  if (cleaned.endsWith('s') && !cleaned.endsWith('ss') && cleaned.length > 4) {
    return cleaned.slice(0, -1)
  }
  return cleaned
}

function CategoryManagement() {
  // API loading & error states
  const [loading, setLoading] = useState(true)
  const [categoryDetailsLoading, setCategoryDetailsLoading] = useState(false)
  const [fetchError, setFetchError] = useState(null)
  const [summary, setSummary] = useState(null)
  const categoryRequestRef = useRef(0)
  const categoryViewRequestRef = useRef(0)

  // Form loading & feedback states
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [statusUpdatingId, setStatusUpdatingId] = useState(null)
  const [successToast, setSuccessToast] = useState('')
  const [fullscreenImage, setFullscreenImage] = useState(null)
  const [zoomLevel, setZoomLevel] = useState(1)

  // ESC key to close fullscreen image
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setFullscreenImage(null)
        setZoomLevel(1)
      }
    }
    if (fullscreenImage) {
      window.addEventListener('keydown', handleKeyDown)
    }
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [fullscreenImage])

  // Manual refresh with success message
  const handleManualRefresh = async () => {
    const refreshed = await fetchCategories()
    if (!refreshed) return
    setSuccessToast('Category refreshed successfully.')
    setTimeout(() => setSuccessToast(''), 3500)
  }

  // Filter & pagination states for Categories (main list)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryPage, setCategoryPage] = useState(1)
  const [categoryItemsPerPage, setCategoryItemsPerPage] = useState(10)

  const [categoriesList, setCategoriesList] = useState([])

  // Helper to get backend base URL for relative image paths
  const getBackendBaseUrl = () => {
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
    return apiBase.replace(/\/api\/?$/, '')
  }

  // Helper to convert relative image paths like /uploads/... to full URL with dead-link protection
  const getFullImageUrl = (imgUrl) => {
    if (!imgUrl || typeof imgUrl !== 'string') return ''
    const clean = imgUrl.trim()
    const lower = clean.toLowerCase()
    // Skip dead hosts or ephemeral server uploads that return 404
    if (lower.includes('ws02.onrender.com') || lower.includes('localhost:') || lower.includes('via.placeholder.com')) {
      return ''
    }
    if ((lower.includes('onrender.com/uploads/') || lower.startsWith('/uploads/') || lower.startsWith('uploads/')) &&
        !lower.includes('aces3.ai') && !lower.includes('s3') && !lower.includes('cloudinary')) {
      return ''
    }
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('blob:')) {
      return clean
    }
    const backendBase = getBackendBaseUrl()
    const cleanPath = clean.startsWith('/') ? clean : `/${clean}`
    return `${backendBase}${cleanPath}`
  }

  // Helper function to format API categories
  const formatCategoryItem = (cat, idx, productCountsMap = {}) => {
    if (!cat || typeof cat !== 'object') return null

    let status = 'active'
    if (typeof cat.status === 'boolean') {
      status = cat.status ? 'active' : 'inactive'
    } else if (typeof cat.isActive === 'boolean') {
      status = cat.isActive ? 'active' : 'inactive'
    } else if (typeof cat.status === 'string') {
      status = cat.status.toLowerCase() === 'inactive' ? 'inactive' : 'active'
    }

    const rawIdVal = cat._id || cat.id || `cat-${idx + 1}`
    const catId = toSafeString(rawIdVal)
    const catName = normalizeCategoryName(toSafeString(cat.name || cat.categoryName, 'Unnamed Category'))
    const catSlug = toSafeString(cat.slug, catName.toLowerCase().replace(/\s+/g, '-'))
    const catDesc = toSafeString(cat.description, '')

    let resolvedStatus = 'active'
    if (typeof cat.isActive === 'boolean') {
      resolvedStatus = cat.isActive ? 'active' : 'inactive'
    } else if (typeof cat.isVisible === 'boolean') {
      resolvedStatus = cat.isVisible ? 'active' : 'inactive'
    } else if (typeof cat.status === 'boolean') {
      resolvedStatus = cat.status ? 'active' : 'inactive'
    } else if (typeof cat.status === 'string' && cat.status.trim() !== '') {
      const loweredStatus = cat.status.trim().toLowerCase()
      resolvedStatus = ['inactive', 'false', '0', 'disabled', 'hidden', 'deactivated'].includes(loweredStatus)
        ? 'inactive'
        : 'active'
    }

    const rawImg = cat.image || cat.imageUrl || cat.categoryImage || cat.icon || ''
    const resolvedImage = rawImg ? getFullImageUrl(rawImg) : ''

    const subcatsCount = toSafeNumber(
      cat.subCategoryCount ??
      cat.subcategoriesCount ??
      cat.subcatsCount ??
      cat.totalSubcategories ??
      (Array.isArray(cat.subcategories) ? cat.subcategories.length : 0),
      0
    )

    const idSet = productCountsMap?.byId?.[catId.toLowerCase()]
    const nameSet = productCountsMap?.byName?.[catName.toLowerCase()]
    const canonSet = productCountsMap?.byCanonical?.[getCanonicalCategoryKey(catName)]
    let liveCalculatedCount
    if (idSet || nameSet || canonSet) {
      const mergedProdIds = new Set()
      if (idSet) idSet.forEach(k => mergedProdIds.add(k))
      if (nameSet) nameSet.forEach(k => mergedProdIds.add(k))
      if (canonSet) canonSet.forEach(k => mergedProdIds.add(k))
      liveCalculatedCount = mergedProdIds.size
    }
    const explicitProductCount = cat.productCount ?? cat.productsCount ?? cat.totalProducts
    const numericExplicit = explicitProductCount !== undefined && explicitProductCount !== null && explicitProductCount !== ''
      ? toSafeNumber(explicitProductCount, 0)
      : null
    const productsCount = numericExplicit !== null
      ? Math.max(numericExplicit, toSafeNumber(liveCalculatedCount, 0))
      : toSafeNumber(liveCalculatedCount, 0)

    return {
      ...cat,
      id: catId,
      rawId: rawIdVal,
      _id: rawIdVal,
      serialNumber: cat.serialNumber,
      name: catName,
      slug: catSlug,
      description: catDesc,
      subcategories: Array.isArray(cat.subcategories) ? cat.subcategories : [],
      subcatsCount,
      subCategoryCount: subcatsCount,
      displayOrder: toSafeNumber(cat.displayOrder ?? cat.sortOrder, 0),
      productsCount,
      productCount: productsCount,
      status: resolvedStatus,
      isActive: resolvedStatus === 'active',
      image: resolvedImage,
      checked: false,
      rawData: cat,
    }
  }

  // Fetch all available categories & products for accurate statistics and full table listing
  const fetchCategories = useCallback(async () => {
    const requestId = ++categoryRequestRef.current
    try {
      setLoading(true)
      setFetchError(null)

      const fetchAllCategoryPages = async () => {
        let initialLimit = 1000
        let firstResponse
        try {
          firstResponse = await getAllCategories({ page: 1, limit: initialLimit })
        } catch (err) {
          if (err?.response?.status === 400) {
            initialLimit = 100
            firstResponse = await getAllCategories({ page: 1, limit: initialLimit })
          } else {
            throw err
          }
        }

        const firstExtracted = extractCategoriesPayload(firstResponse)
        if (!Array.isArray(firstExtracted.categories)) {
          throw new Error('The Categories API returned an unexpected response.')
        }

        const meta = resolvePaginationMeta(firstExtracted.pagination, firstExtracted.categories.length, initialLimit)
        let combinedRaw = [...firstExtracted.categories]

        if (meta.totalPages > 1 && firstExtracted.categories.length < meta.totalCategories) {
          const maxPages = Math.min(meta.totalPages, 25)
          const remainingPages = await Promise.allSettled(
            Array.from({ length: maxPages - 1 }, (_, index) =>
              getAllCategories({ page: index + 2, limit: meta.limit })
            )
          )
          remainingPages.forEach((res) => {
            if (res.status === 'fulfilled') {
              const extracted = extractCategoriesPayload(res.value)
              if (Array.isArray(extracted.categories)) {
                combinedRaw.push(...extracted.categories)
              }
            }
          })
        }

        return {
          rawCategories: combinedRaw,
          meta,
          summary: firstExtracted.summary
        }
      }

      const fetchAllProductsForCounts = async () => {
        let firstProdRes
        let limitUsed = 1000
        try {
          firstProdRes = await getAllProducts({ page: 1, limit: limitUsed })
        } catch (err) {
          if (err?.response?.status === 400) {
            limitUsed = 100
            firstProdRes = await getAllProducts({ page: 1, limit: limitUsed })
          } else {
            throw err
          }
        }

        const products = [...extractProductsList(firstProdRes)]
        const prodPagination =
          firstProdRes?.pagination ||
          firstProdRes?.data?.pagination ||
          firstProdRes?.data?.data?.pagination ||
          firstProdRes?.message?.pagination
        const prodTotalPages = Math.max(1, Number(prodPagination?.totalPages ?? prodPagination?.pages) || 1)
        const rawTotalProducts = prodPagination?.totalProducts ?? prodPagination?.total ?? prodPagination?.totalItems ?? prodPagination?.totalCount
        const numericTotalProducts = rawTotalProducts !== undefined && rawTotalProducts !== null && rawTotalProducts !== '' && Number.isFinite(Number(rawTotalProducts))
          ? Math.max(0, Number(rawTotalProducts))
          : null

        if (prodTotalPages > 1 && (numericTotalProducts === null || products.length < numericTotalProducts)) {
          const maxProdPages = Math.min(prodTotalPages, 15)
          const rest = await Promise.allSettled(
            Array.from({ length: maxProdPages - 1 }, (_, index) =>
              getAllProducts({ page: index + 2, limit: Number(prodPagination?.limit) || limitUsed })
            )
          )
          rest.forEach((res) => {
            if (res.status === 'fulfilled') {
              products.push(...extractProductsList(res.value))
            }
          })
        }

        const backendProductSummaryTotal =
          firstProdRes?.summary?.totalProducts ??
          firstProdRes?.data?.summary?.totalProducts ??
          firstProdRes?.data?.totalProducts
        const resolvedTotalProducts =
          numericTotalProducts !== null && numericTotalProducts >= products.length
            ? numericTotalProducts
            : (products.length > 0
                ? products.length
                : (Number.isFinite(Number(backendProductSummaryTotal)) ? Number(backendProductSummaryTotal) : null))

        return { products, totalProducts: resolvedTotalProducts }
      }

      const [prodResult, catResult, subcatResult] = await Promise.allSettled([
        fetchAllProductsForCounts(),
        fetchAllCategoryPages(),
        fetchAllSubcategoryPages(params => getSuperAdminSubcategories(params))
      ])

      if (requestId !== categoryRequestRef.current) return

      if (subcatResult.status === 'fulfilled' && Array.isArray(subcatResult.value)) {
        const nextSubMap = {}
        subcatResult.value.forEach((sc) => {
          if (!sc || typeof sc !== 'object') return
          const scId = toSafeString(sc._id ?? sc.id, '').trim()
          const scName = toSafeString(sc.name ?? sc.subcategoryName ?? sc.title, '').trim()
          if (scId && scName) nextSubMap[scId] = scName
        })
        setSubcategoriesById(nextSubMap)
      }

      const productCountsMap = { byId: {}, byName: {}, byCanonical: {} }
      let fetchedTotalProducts = null

      if (prodResult.status === 'fulfilled') {
        const { products: apiProducts, totalProducts } = prodResult.value
        fetchedTotalProducts = totalProducts
        setLiveProductsList(apiProducts)

        apiProducts.forEach((p, prodIdx) => {
          const prodKey = String(p._id || p.id || p.sku || p.name || `prod-${prodIdx}`)
          const catObj = typeof p.categoryId === 'object' && p.categoryId !== null ? p.categoryId : null
          const mainCatObj = typeof p.mainCategoryId === 'object' && p.mainCategoryId !== null ? p.mainCategoryId : null
          const nestedCatObj = typeof p.category === 'object' && p.category !== null ? p.category : null

          const candidateIds = [
            catObj?._id,
            catObj?.id,
            typeof p.categoryId === 'string' ? p.categoryId : '',
            mainCatObj?._id,
            mainCatObj?.id,
            typeof p.mainCategoryId === 'string' ? p.mainCategoryId : '',
            nestedCatObj?._id,
            nestedCatObj?.id,
          ].filter(Boolean)

          candidateIds.forEach((cid) => {
            const idKey = String(cid).trim().toLowerCase()
            if (!idKey) return
            if (!productCountsMap.byId[idKey]) productCountsMap.byId[idKey] = new Set()
            productCountsMap.byId[idKey].add(prodKey)
          })

          const candidateNames = [
            catObj?.name,
            mainCatObj?.name,
            nestedCatObj?.name,
            typeof p.category === 'string' ? p.category : '',
            p.categoryName,
          ].filter(Boolean)

          candidateNames.forEach((cName) => {
            const nameKey = String(cName).trim().toLowerCase()
            const canonKey = getCanonicalCategoryKey(cName)
            if (nameKey) {
              if (!productCountsMap.byName[nameKey]) productCountsMap.byName[nameKey] = new Set()
              productCountsMap.byName[nameKey].add(prodKey)
            }
            if (canonKey) {
              if (!productCountsMap.byCanonical[canonKey]) productCountsMap.byCanonical[canonKey] = new Set()
              productCountsMap.byCanonical[canonKey].add(prodKey)
            }
          })
        })
      }

      if (catResult.status === 'rejected') {
        throw catResult.reason
      }

      const { rawCategories, meta, summary: backendSummary } = catResult.value

      // Deduplicate in case backend paginated overlap occurred
      const seenCategoryIds = new Set()
      const uniqueRawCategories = rawCategories.filter((item, idx) => {
        if (!item || typeof item !== 'object') return false
        const dedupeKey = item._id || item.id
          ? `id:${String(item._id || item.id)}`
          : `idx:${idx}:${toSafeString(item.slug || item.name || item.categoryName)}`
        if (seenCategoryIds.has(dedupeKey)) return false
        seenCategoryIds.add(dedupeKey)
        return true
      })

      const formattedCategories = uniqueRawCategories
        .map((item, idx) => formatCategoryItem(item, idx, productCountsMap))
        .filter(Boolean)

      // Compute accurate category & product statistics across ALL fetched categories
      const totalCategoriesCount = Math.max(formattedCategories.length, Number(meta.totalCategories) || 0)
      const activeCategoriesCount = formattedCategories.filter(c => c.status === 'active').length
      const inactiveCategoriesCount = formattedCategories.filter(c => c.status !== 'active').length
      const sumCategoryProducts = formattedCategories.reduce((sum, c) => sum + toSafeNumber(c.productCount, 0), 0)

      const backendTotalProducts = backendSummary?.totalProducts !== undefined && backendSummary?.totalProducts !== null && Number.isFinite(Number(backendSummary.totalProducts))
        ? Number(backendSummary.totalProducts)
        : null
      const totalProductsCount = fetchedTotalProducts !== null
        ? Math.max(fetchedTotalProducts, backendTotalProducts ?? 0)
        : (backendTotalProducts !== null ? Math.max(backendTotalProducts, sumCategoryProducts) : sumCategoryProducts)

      setSummary({
        totalCategories: totalCategoriesCount,
        totalProducts: totalProductsCount,
        activeCategories: activeCategoriesCount,
        inactiveCategories: inactiveCategoriesCount
      })
      setCategoriesList(formattedCategories)

      try {
        localStorage.setItem(
          'zyvora_all_categories',
          JSON.stringify(formattedCategories.map(category => ({
            _id: category._id,
            id: category.id,
            name: category.name
          })))
        )
        window.dispatchEvent(new CustomEvent('zyvora_categories_updated'))
      } catch (storageErr) {
        console.warn('Could not sync zyvora_all_categories:', storageErr)
      }

      return true
    } catch (err) {
      if (requestId !== categoryRequestRef.current) return false
      console.error('Failed to fetch categories:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to fetch categories.'
      setFetchError(errorMsg)
      setSummary(null)
      setCategoriesList([])
      return false
    } finally {
      if (requestId === categoryRequestRef.current) setLoading(false)
    }
  }, [])

  // Trigger fetch on mount and manual refresh
  useEffect(() => {
    fetchCategories()
  }, [fetchCategories])

  const [subcategoriesData, setSubcategoriesData] = useState(() => {
    try {
      const saved = localStorage.getItem('zyvora_subcategoriesData')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  const [productsData, setProductsData] = useState(() => {
    try {
      const saved = localStorage.getItem('zyvora_productsData')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  // Navigation and view states
  const [isAdding, setIsAdding] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [deletingCategoryId, setDeletingCategoryId] = useState(null)
  const [viewedCategory, setViewedCategory] = useState(null)
  const [selectedParentForModal, setSelectedParentForModal] = useState(null)
  const [viewedParentCategory, setViewedParentCategory] = useState(null)
  const [parentSubcatSearch, setParentSubcatSearch] = useState('')
  const [parentSubcatStatusFilter, setParentSubcatStatusFilter] = useState('all')
  const [parentSubcatLoading, setParentSubcatLoading] = useState(false)
  const [liveProductsList, setLiveProductsList] = useState([])
  const [subcategoriesById, setSubcategoriesById] = useState({})
  const [associatedProdSearch, setAssociatedProdSearch] = useState('')
  const [associatedProdStatusFilter, setAssociatedProdStatusFilter] = useState('all')
  const [associatedProdPage, setAssociatedProdPage] = useState(1)
  const [associatedProdItemsPerPage, setAssociatedProdItemsPerPage] = useState(10)

  // Get live accurate subcategory count for any category
  const getCategorySubcatsCount = useCallback((cat) => {
    if (!cat) return 0
    const catName = cat.name || cat.categoryName || ''
    const canonicalKey = getCanonicalCategoryKey(catName)

    const localSubcats = subcategoriesData.filter(sc =>
      sc.parentCategory && (
        getCanonicalCategoryKey(sc.parentCategory) === canonicalKey ||
        (cat.id && sc.parentCategoryId === cat.id) ||
        (cat.rawId && sc.parentCategoryId === cat.rawId)
      )
    )

    const baseCount = Number(
      cat.subCategoryCount ??
      cat.subcategoriesCount ??
      cat.subcatsCount ??
      (Array.isArray(cat.subcategories) ? cat.subcategories.length : 0)
    ) || 0

    return Math.max(localSubcats.length, baseCount)
  }, [subcategoriesData])
  const isParentCategoryItem = (item) => {
    if (item?.recordType === 'parent') return true
    if (item?.recordType === 'subcategory') return false
    const mainCategory = item?.mainCategoryId || item?.categoryId
    const mainId = typeof mainCategory === 'object'
      ? mainCategory?._id || mainCategory?.id
      : mainCategory
    const parentId = typeof item?.parentCategoryId === 'object'
      ? item.parentCategoryId?._id || item.parentCategoryId?.id
      : item?.parentCategoryId
    return !parentId || !mainId || String(parentId) === String(mainId)
  }

  // Get live accurate product count for any category (including products in subcategories & backend products)
  const getCategoryProductsCount = useCallback((cat) => {
    if (!cat) return 0
    const catName = cat.name || cat.categoryName || ''
    const canonicalKey = getCanonicalCategoryKey(catName)

    // Subcategories matching this category
    const localSubcats = subcategoriesData.filter(sc => 
      sc.parentCategory && getCanonicalCategoryKey(sc.parentCategory) === canonicalKey
    )
    const localSubcatNames = new Set(localSubcats.map(sc => (sc.name || '').toLowerCase().trim()))

    // Products directly in productsData for this category or its subcategories
    const localProds = productsData.filter(p => 
      (p.parentCategory && getCanonicalCategoryKey(p.parentCategory) === canonicalKey) ||
      (p.subcatName && localSubcatNames.has((p.subcatName || '').toLowerCase().trim()))
    )

    // Custom products from localStorage (e.g. created in ProductManagement)
    const customProds = getStoredCustomProducts().filter(p => {
      const pCat = p.category || (typeof p.categoryId === 'object' ? p.categoryId?.name : '') || ''
      return getCanonicalCategoryKey(pCat) === canonicalKey
    })

    // Sum of products recorded on subcategories
    const subcatsProdSum = localSubcats.reduce((sum, sc) => sum + (Number(sc.productsCount) || 0), 0)
    const localCount = Math.max(localProds.length, subcatsProdSum)

    const baseCount = Number(cat.productCount ?? cat.productsCount ?? 0) || 0
    return Math.max(localCount, baseCount)
  }, [subcategoriesData, productsData])

  // Sub-category expanded row ID
  const [expandedSubcatId, setExpandedSubcatId] = useState(null)

  // Sub-category form states
  const [isAddingSubcat, setIsAddingSubcat] = useState(false)
  const [editingSubcat, setEditingSubcat] = useState(null)
  const [subcatLoading, setSubcatLoading] = useState(false)
  const [subcatListLoading, setSubcatListLoading] = useState(false)
  const [subcatError, setSubcatError] = useState('')
  const [subcatFormData, setSubcatFormData] = useState({
    name: '',
    imagePreview: '',
    isVisible: true,
    parentCategoryId: '',
    displayOrder: 0
  })
  // Product form states
  const [isAddingProduct, setIsAddingProduct] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [productFormData, setProductFormData] = useState({
    name: '',
    price: '',
    stock: '',
    isVisible: true
  })

  // Filter & pagination states for Sub-Categories inside Category Details
  const [subcatSearch, setSubcatSearch] = useState('')
  const [subcatStatusFilter, setSubcatStatusFilter] = useState('all')
  const [subcatSort, setSubcatSort] = useState('displayOrder')
  const [subcatPage, setSubcatPage] = useState(1)
  const [subcatItemsPerPage, setSubcatItemsPerPage] = useState(10)

  // Filter & pagination states for Products inside Expanded Sub-Category
  const [prodSearch, setProdSearch] = useState('')
  const [prodStatusFilter, setProdStatusFilter] = useState('all')
  const [prodPage, setProdPage] = useState(1)
  const [prodItemsPerPage, setProdItemsPerPage] = useState(10)

  // Form input states for Parent Category Form
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    isVisible: true,
    imagePreview: '',
    imageName: '',
    displayOrder: 0
  })

  const fileInputRef = useRef(null)
  const subcatFileInputRef = useRef(null)

  // Auto reset expanded subcategory when pages change
  useEffect(() => {
    setExpandedSubcatId(null)
    setProdPage(1)
  }, [subcatPage, subcatSearch, subcatStatusFilter])

  // Clear legacy bloated zyvora_categoriesList key (unused) to reclaim localStorage quota
  useEffect(() => {
    try {
      localStorage.removeItem('zyvora_categoriesList')
    } catch {
      // Ignore storage access errors
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem('zyvora_subcategoriesData', JSON.stringify(subcategoriesData))
    } catch (error) {
      if (error?.name === 'QuotaExceededError') {
        try {
          localStorage.removeItem('zyvora_categoriesList')
        } catch {
          // Ignore storage cleanup errors
        }
      }
      console.warn('Failed to persist sub-categories:', error)
    }
  }, [subcategoriesData])

  const viewedCategoryId = viewedCategory?.rawId || viewedCategory?._id || viewedCategory?.id
  const viewedCategoryName = viewedCategory?.name
  const viewedCategorySubcategories = viewedCategory?.subcategories

  useEffect(() => {
    const categoryId = viewedCategoryId
    const categoryName = viewedCategoryName
    const categorySubcategories = viewedCategorySubcategories
    if (!categoryId || typeof categoryId === 'number' || String(categoryId).startsWith('cat-')) return undefined
    const categoryContext = { name: categoryName, rawId: categoryId, _id: categoryId, id: categoryId }

    let isCurrent = true
    const loadSubcategories = async () => {
      setSubcatListLoading(true)
      setSubcatError('')
      try {
        const categoryRequests = [
          {
            name: 'parent categories',
            request: fetchAllSubcategoryPages(params => getSuperAdminParentCategories(categoryId, params))
          },
          {
            name: 'category subcategories',
            request: fetchAllSubcategoryPages(params => getSuperAdminMainCategorySubcategories(categoryId, params))
          },
          {
            name: 'all subcategories',
            request: fetchAllSubcategoryPages(params => getSuperAdminSubcategories(params))
          },
          { name: 'category details', request: getCategoryById(categoryId) }
        ]
        const categoryResults = await Promise.allSettled(categoryRequests.map(source => source.request))
        const categoryItems = categoryResults.map((result, index) => {
          if (result.status === 'fulfilled') return result.value
          console.warn(`Could not load ${categoryRequests[index].name}:`, result.reason)
          return null
        })
        if (categoryItems.every(items => items === null)) {
          throw categoryResults.find(result => result.status === 'rejected')?.reason ||
            new Error('Unable to load category subcategories.')
        }
        const [parentItemsRaw = [], legacyItemsRaw = [], allItemsRaw = [], categoryDetails] =
          categoryItems.map(items => items || [])
        const categoryDetail = categoryDetails?.category || categoryDetails?.data?.category ||
          categoryDetails?.data || categoryDetails
        const categoryDetailItems = categoryDetails?.subcategories ||
          categoryDetails?.data?.subcategories || categoryDetail?.subcategories || []
        const parentItems = parentItemsRaw
          .map((item, index) => formatSubcategoryItem({
            ...item,
            mainCategoryId: item.mainCategoryId || item.categoryId || categoryId,
            parentCategoryId: null,
            recordType: 'parent'
          }, index, categoryContext))
        const parentSubcategoryResponses = await Promise.all(
          parentItems.map(async parent => {
            try {
              const items = await fetchAllSubcategoryPages(
                params => getSuperAdminParentCategorySubcategories(parent._id, params)
              )
              return { parent, items }
            } catch (error) {
              console.warn(`Could not load subcategories for parent "${parent.name}":`, error)
              return { parent, items: [] }
            }
          })
        )
        const nestedSubcategoryItems = parentSubcategoryResponses.flatMap(({ parent, items }) => {
          return items.map(item => ({
            ...item,
            mainCategoryId: item.mainCategoryId || item.categoryId || categoryId,
            parentCategoryId: item.parentCategoryId || parent._id,
            parentCategoryName: item.parentCategoryName || parent.name,
            recordType: 'subcategory'
          }))
        })
        const categoryKey = getCanonicalCategoryKey(categoryName)
        const parentIds = new Set(parentItems.map(item => String(item._id || item.id)))
        const belongsToCategory = (item) => {
          const mainCategory = item.mainCategoryId || item.categoryId || item.mainCategory || item.category
          const mainCategoryId = getReferenceId(mainCategory)
          if (mainCategoryId) {
            return String(mainCategoryId) === String(categoryId) ||
              (typeof mainCategory === 'string' && getCanonicalCategoryKey(mainCategory) === categoryKey)
          }

          const parentCategory = item.parentCategoryId || item.parentCategory
          const parentCategoryId = getReferenceId(parentCategory)
          if (parentCategoryId) {
            return String(parentCategoryId) === String(categoryId) ||
              parentIds.has(String(parentCategoryId)) ||
              (typeof parentCategory === 'string' && getCanonicalCategoryKey(parentCategory) === categoryKey)
          }

          const categoryName = item.mainCategoryName || item.categoryName ||
            (typeof item.mainCategory === 'object' ? item.mainCategory.name : item.mainCategory) ||
            (typeof item.category === 'object' ? item.category.name : item.category) ||
            item.parentCategoryName
          return Boolean(categoryName && getCanonicalCategoryKey(categoryName) === categoryKey)
        }
        const embeddedItems = Array.isArray(categorySubcategories) ? categorySubcategories : []
        const directSubcategoryItems = [
          ...legacyItemsRaw,
          ...(Array.isArray(categoryDetailItems) ? categoryDetailItems : []),
          ...embeddedItems,
          ...allItemsRaw.filter(belongsToCategory)
        ]
          .map(item => {
            const parentCategoryId = getReferenceId(item.parentCategoryId || item.parentCategory)
            const mainCategoryId = getReferenceId(item.mainCategoryId || item.categoryId) || categoryId
            const isNested = parentCategoryId &&
              String(parentCategoryId) !== String(mainCategoryId) &&
              (parentIds.has(String(parentCategoryId)) || /^[0-9a-fA-F]{24}$/.test(String(parentCategoryId)))
            return {
              ...item,
              mainCategoryId: item.mainCategoryId || item.categoryId || categoryId,
              parentCategoryId: isNested ? parentCategoryId : null,
              parentCategory: isNested ? item.parentCategory : null,
              parentCategoryName: isNested
                ? (item.parentCategoryName || parentItems.find(parent => String(parent._id) === String(parentCategoryId))?.name)
                : categoryName,
              recordType: isNested ? 'subcategory' : 'parent'
            }
          })
          .map((item, index) => formatSubcategoryItem(item, index, categoryContext))
        const apiItems = [...parentItems, ...directSubcategoryItems, ...nestedSubcategoryItems]
          .filter((item, index, rows) => {
            const key = item._id
              ? `id:${item._id}`
              : `name:${getCanonicalCategoryKey(item.name)}:${item.parentCategoryId || ''}`
            return rows.findIndex(candidate => {
              const candidateKey = candidate._id
                ? `id:${candidate._id}`
                : `name:${getCanonicalCategoryKey(candidate.name)}:${candidate.parentCategoryId || ''}`
              return candidateKey === key
            }) === index
          })

        if (isCurrent) {
          setSubcategoriesData(previous => {
            const existingForCategory = previous.filter(item => {
              const mainId = item.mainCategoryId || item.categoryId
              return String(mainId || '') === String(categoryId) ||
                (!mainId && getCanonicalCategoryKey(item.parentCategory) === categoryKey)
            })
            const otherCategories = previous.filter(item => !existingForCategory.includes(item))
            const customItems = existingForCategory.filter(item => !/^[0-9a-fA-F]{24}$/.test(String(item._id || '')))
            const mergedForCategory = [...apiItems, ...customItems].filter((item, index, rows) => {
              const key = item._id ? `id:${item._id}` : `name:${getCanonicalCategoryKey(item.name)}:${item.parentCategoryId || ''}`
              return rows.findIndex(candidate => {
                const candidateKey = candidate._id ? `id:${candidate._id}` : `name:${getCanonicalCategoryKey(candidate.name)}:${candidate.parentCategoryId || ''}`
                return candidateKey === key
              }) === index
            })
            return [...mergedForCategory, ...otherCategories]
          })
        }
      } catch (error) {
        if (isCurrent) {
          setSubcatError(error?.response?.data?.message || error?.message || 'Failed to load sub-categories.')
        }
      } finally {
        if (isCurrent) setSubcatListLoading(false)
      }
    }

    loadSubcategories()
    return () => { isCurrent = false }
  }, [viewedCategoryId, viewedCategoryName, viewedCategorySubcategories])

  useEffect(() => {
    try {
      localStorage.setItem('zyvora_productsData', JSON.stringify(productsData))
    } catch (error) {
      console.warn('Failed to persist products data:', error)
    }
  }, [productsData])

  const handleSelectAll = (e) => {
    const isChecked = e.target.checked
    setCategoriesList(categoriesList.map(c => ({ ...c, checked: isChecked })))
  }

  const handleRowCheckbox = (id) => {
    setCategoriesList(
      categoriesList.map(c => c.id === id ? { ...c, checked: !c.checked } : c)
    )
  }

  const handleImageClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
      fileInputRef.current.click()
    }
  }

  const handleImageChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      setFormError('')
      const reader = new FileReader()
      reader.onloadend = () => {
        setFormData(prev => ({ 
          ...prev, 
          imageFile: file,
          imagePreview: reader.result,
          imageName: file.name
        }))
      }
      reader.readAsDataURL(file)
    }
  }

  const handleResetForm = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    setFormData({
      name: '',
      description: '',
      isVisible: true,
      imageFile: null,
      imagePreview: '',
      imageName: '',
      displayOrder: 0
    })
    setFormError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim()) {
      setFormError('Category name is required.')
      return
    }
    if (!formData.imageFile && !formData.imagePreview) {
      setFormError('Category image is required.')
      return
    }

    const targetStatus = formData.isVisible ? 'active' : 'inactive'
    setFormError('')

    if (editingCategory) {
      // Edit mode: Call PUT /api/superadmin/categories/:id
      const catId = editingCategory.rawId || editingCategory._id || editingCategory.id
      const finalImage = formData.imagePreview || editingCategory.image || ''

      try {
        setFormLoading(true)

        const payload = {
          name: formData.name.trim(),
          slug: formData.name.trim().toLowerCase().replace(/\s+/g, '-'),
          description: formData.description ? formData.description.trim() : '',
          isActive: formData.isVisible,
          displayOrder: toSafeNumber(formData.displayOrder)
        }
        if (catId && typeof catId !== 'number' && !catId.toString().startsWith('cat-')) {
          await updateCategory(catId, createCategoryFormData(payload, formData.imageFile))
        }

        // Save persistent override across all identifiers and canonical keys
        const overrideData = {
          image: finalImage,
          name: payload.name,
          description: payload.description,
          status: targetStatus,
          isActive: formData.isVisible
        }
        if (catId) saveCategoryOverride(catId, overrideData)
        if (editingCategory.id) saveCategoryOverride(editingCategory.id, overrideData)
        if (editingCategory._id) saveCategoryOverride(editingCategory._id, overrideData)
        if (editingCategory.name) saveCategoryOverride(editingCategory.name, overrideData)
        if (payload.name) saveCategoryOverride(payload.name, overrideData)
        const canonicalKey = getCanonicalCategoryKey(payload.name)
        if (canonicalKey) saveCategoryOverride(canonicalKey, overrideData)
        const oldCanonicalKey = getCanonicalCategoryKey(editingCategory.name)
        if (oldCanonicalKey) saveCategoryOverride(oldCanonicalKey, overrideData)

        const updatedCategories = categoriesList.map(c => {
          const isMatch = (
            c.id === editingCategory.id ||
            c.rawId === catId ||
            c._id === catId ||
            (c.name && c.name.toLowerCase() === editingCategory.name?.toLowerCase()) ||
            getCanonicalCategoryKey(c.name) === canonicalKey
          )
          if (isMatch) {
            return {
              ...c,
              name: payload.name,
              description: payload.description,
              status: targetStatus,
              isActive: formData.isVisible,
              image: finalImage,
              displayOrder: payload.displayOrder
            }
          }
          return c
        })
        setCategoriesList(updatedCategories)

        if (viewedCategory && (
          viewedCategory.id === editingCategory.id ||
          viewedCategory.rawId === catId ||
          viewedCategory._id === catId ||
          (viewedCategory.name && viewedCategory.name.toLowerCase() === editingCategory.name?.toLowerCase())
        )) {
          setViewedCategory(prev => prev ? ({
            ...prev,
            name: payload.name,
            description: payload.description,
            status: targetStatus,
            isActive: formData.isVisible,
            image: finalImage,
            displayOrder: payload.displayOrder
          }) : null)
        }

        // Save to custom categories (ensure it's persisted even if originally an API category)
        const storedCustom = getStoredCustomCategories()
        let foundInCustom = false
        const updatedCustom = storedCustom.map(c => {
          const isMatch = (
            c.id === editingCategory.id ||
            c.rawId === catId ||
            c._id === catId ||
            (c.name && c.name.toLowerCase() === editingCategory.name?.toLowerCase()) ||
            getCanonicalCategoryKey(c.name) === canonicalKey
          )
          if (isMatch) {
            foundInCustom = true
            return {
              ...c,
              name: payload.name,
              description: payload.description,
              status: targetStatus,
              isActive: formData.isVisible,
              image: finalImage
            }
          }
          return c
        })
        if (!foundInCustom) {
          updatedCustom.push({
            id: catId || editingCategory.id,
            rawId: catId || editingCategory.rawId,
            _id: catId || editingCategory._id,
            name: payload.name,
            slug: payload.slug,
            description: payload.description,
            subcatsCount: editingCategory.subcatsCount || 0,
            productsCount: editingCategory.productsCount || 0,
            status: targetStatus,
            isActive: formData.isVisible,
            image: finalImage,
            displayOrder: payload.displayOrder,
            checked: false
          })
        }
        saveCustomCategories(updatedCustom)

        try {
          localStorage.setItem(
            'zyvora_all_categories',
            JSON.stringify(updatedCategories.map(c => ({ _id: c._id || c.id || c.rawId, id: c.id || c._id, name: c.name })))
          )
          window.dispatchEvent(new CustomEvent('zyvora_categories_updated'))
        } catch (e) {}

        setSuccessToast('Category updated successfully.')
        setTimeout(() => setSuccessToast(''), 4000)
        handleResetForm()
        setEditingCategory(null)
        setIsAdding(false)

        // Refresh live from database
        try {
          await fetchCategories()
        } catch {}
      } catch (err) {
        console.error('Failed to update category:', err)
        const errorMsg = err?.response?.data?.message || err?.message || 'Failed to update category.'
        setFormError(errorMsg)
      } finally {
        setFormLoading(false)
      }
    } else {
      // Add mode: Call POST /api/superadmin/categories
      try {
        setFormLoading(true)
        const finalImage = formData.imagePreview || ''
        const payload = {
          name: formData.name.trim(),
          slug: formData.name.trim().toLowerCase().replace(/\s+/g, '-'),
          description: formData.description ? formData.description.trim() : '',
          isActive: formData.isVisible,
          displayOrder: toSafeNumber(formData.displayOrder)
        }

        let createdRes = null
        try {
          createdRes = await createCategory(createCategoryFormData(payload, formData.imageFile))
        } catch (apiErr) {
          console.error('Backend createCategory error:', apiErr)
          const errorMsg = apiErr?.response?.data?.message || apiErr?.response?.data?.error || apiErr?.message || 'Failed to save category in database.'
          setFormError(errorMsg)
          setFormLoading(false)
          return
        }

        const backendItem = createdRes?.category || createdRes?.data?.category ||
          createdRes?.data?.data || createdRes?.data || createdRes?.message?.category ||
          createdRes?.result || createdRes
        const generatedId = backendItem?._id || backendItem?.id || `cat-custom-${Date.now()}`
        const finalName = backendItem?.name || backendItem?.categoryName || payload.name
        const finalSlug = backendItem?.slug || payload.slug
        const savedImage = backendItem?.image ? getFullImageUrl(backendItem.image) : finalImage

        const newCat = {
          id: generatedId,
          rawId: generatedId,
          _id: generatedId,
          name: finalName,
          slug: finalSlug,
          description: backendItem?.description || payload.description,
          subcatsCount: 0,
          productsCount: 0,
          status: targetStatus,
          isActive: formData.isVisible,
          image: savedImage,
          displayOrder: payload.displayOrder,
          checked: false,
          rawData: backendItem
        }

        // Save override for newly created category
        const overrideData = {
          image: savedImage,
          name: finalName,
          description: newCat.description,
          status: targetStatus,
          isActive: formData.isVisible
        }
        saveCategoryOverride(generatedId, overrideData)
        saveCategoryOverride(finalName, overrideData)
        const canonicalKey = getCanonicalCategoryKey(finalName)
        if (canonicalKey) saveCategoryOverride(canonicalKey, overrideData)

        // Persist to custom categories
        const storedCustom = getStoredCustomCategories()
        const updatedCustom = [newCat, ...storedCustom.filter(c => c.name.toLowerCase() !== newCat.name.toLowerCase() && c.id !== newCat.id)]
        saveCustomCategories(updatedCustom)

        setCategoriesList(prev => {
          const nextList = [newCat, ...prev.filter(c => c.name.toLowerCase() !== newCat.name.toLowerCase() && c.id !== newCat.id)]
          try {
            localStorage.setItem(
              'zyvora_all_categories',
              JSON.stringify(nextList.map(c => ({ _id: c._id || c.id || c.rawId, id: c.id || c._id, name: c.name })))
            )
          } catch (e) {}
          return nextList
        })

        try {
          window.dispatchEvent(new CustomEvent('zyvora_categories_updated', { detail: newCat }))
        } catch (e) {}

        setSuccessToast('Category created and saved to database successfully.')
        setTimeout(() => setSuccessToast(''), 4000)

        handleResetForm()
        setEditingCategory(null)
        setIsAdding(false)

        // Live refresh from MongoDB database
        try {
          await fetchCategories()
        } catch {}
      } catch (err) {
        console.error('Failed to create category:', err)
        const errorMsg = err?.response?.data?.message || err?.message || 'Failed to create category.'
        setFormError(errorMsg)
      } finally {
        setFormLoading(false)
      }
    }
  }

  // Live fetch category by ID
  const handleViewCategory = async (category) => {
    if (!category) return
    const viewReqId = ++categoryViewRequestRef.current
    const catId = toSafeString(category.rawId || category._id || category.id)

    const safeCat = {
      ...category,
      id: toSafeString(category.id || category._id || category.rawId),
      rawId: catId,
      _id: toSafeString(category._id || category.id || category.rawId),
      name: normalizeCategoryName(toSafeString(category.name || category.categoryName, 'Unnamed Category')),
      slug: toSafeString(category.slug, ''),
      description: toSafeString(category.description, ''),
      status: toSafeString(category.status, 'active') === 'inactive' ? 'inactive' : 'active',
      image: toSafeString(category.image, ''),
    }

    const liveSubcats = getCategorySubcatsCount(safeCat)
    const liveProducts = getCategoryProductsCount(safeCat)
    setViewedParentCategory(null)
    setViewedCategory({
      ...safeCat,
      subcatsCount: liveSubcats,
      subCategoryCount: liveSubcats,
      productsCount: liveProducts,
      productCount: liveProducts
    })
    setExpandedSubcatId(null)
    setAssociatedProdPage(1)
    setAssociatedProdSearch('')
    setAssociatedProdStatusFilter('all')

    if (!catId || typeof catId === 'number' || (typeof catId === 'string' && catId.startsWith('cat-'))) {
      return
    }

    try {
      setCategoryDetailsLoading(true)
      const res = await getCategoryById(catId)
      if (viewReqId !== categoryViewRequestRef.current) return
      const data = res?.data?.category || res?.category || res?.data || res?.message?.category || res?.message || res

      if (data && typeof data === 'object') {
        const rawId = toSafeString(data._id || data.id || safeCat.id)
        const rawName = normalizeCategoryName(toSafeString(data.name || data.categoryName || safeCat.name))
        const rawSlug = toSafeString(data.slug, safeCat.slug || rawName.toLowerCase().replace(/\s+/g, '-'))
        const rawDesc = toSafeString(data.description, safeCat.description || '')
        const rawStatus = typeof data.isActive === 'boolean'
          ? (data.isActive ? 'active' : 'inactive')
          : (data.status ? toSafeString(data.status).toLowerCase() : safeCat.status)
        const rawImg = data.image || data.imageUrl || data.categoryImage || safeCat.image

        setViewedCategory(prev => {
          const updated = {
            ...(prev || safeCat),
            id: rawId,
            _id: rawId,
            rawId: rawId,
            name: rawName,
            slug: rawSlug,
            description: rawDesc,
            status: rawStatus,
            isActive: rawStatus === 'active',
            image: rawImg ? getFullImageUrl(rawImg) : safeCat.image,
            subCategoryCount: toSafeNumber(data.subCategoryCount ?? data.subcategoriesCount ?? prev?.subCategoryCount, safeCat.subCategoryCount),
            productCount: toSafeNumber(data.productCount ?? data.productsCount ?? prev?.productCount, safeCat.productCount),
            rawData: data
          }
          const finalSub = getCategorySubcatsCount(updated)
          const finalProd = getCategoryProductsCount(updated)
          return {
            ...updated,
            subcatsCount: finalSub,
            subCategoryCount: finalSub,
            productsCount: finalProd,
            productCount: finalProd
          }
        })
      }
    } catch (err) {
      if (viewReqId !== categoryViewRequestRef.current) return
      console.warn('Failed to fetch full category by ID:', err?.message || err)
    } finally {
      if (viewReqId === categoryViewRequestRef.current) {
        setCategoryDetailsLoading(false)
      }
    }
  }

  const handleOpenEdit = async (category) => {
    setEditingCategory(category)
    const catId = category.rawId || category._id || category.id

    setFormData({
      name: category.name || category.categoryName || '',
      description: category.description || category.rawData?.description || '',
      isVisible: typeof category.isActive === 'boolean' ? category.isActive : (category.status === 'active'),
      imageFile: null,
      imagePreview: category.image || '',
      imageName: '',
      displayOrder: toSafeNumber(category.displayOrder ?? category.rawData?.displayOrder, 0)
    })
    setFormError('')
    setIsAdding(true)

    if (catId && typeof catId !== 'number' && !catId.toString().startsWith('cat-')) {
      try {
        const res = await getCategoryById(catId)
        const data = res?.data?.category || res?.category || res?.data || res
        if (data && typeof data === 'object') {
          setFormData(prev => ({
            ...prev,
            name: data.name || data.categoryName || prev.name || '',
            description: data.description !== undefined ? data.description : (prev.description || ''),
            isVisible: typeof data.isActive === 'boolean'
              ? data.isActive
              : (data.status ? String(data.status).toLowerCase() !== 'inactive' : prev.isVisible),
            imagePreview: data.image ? getFullImageUrl(data.image) : (prev.imagePreview || ''),
            displayOrder: toSafeNumber(data.displayOrder ?? data.sortOrder ?? prev.displayOrder, 0)
          }))
        }
      } catch (err) {
        console.warn('Could not fetch category by ID for edit:', err?.message || err)
      }
    }
  }

  // Activate / Deactivate Category (PATCH /api/superadmin/categories/:id/status)
  const handleToggleCategoryStatus = async (categoryOrId) => {
    const category = typeof categoryOrId === 'object'
      ? categoryOrId
      : categoriesList.find(c => c.id === categoryOrId || c.rawId === categoryOrId || c._id === categoryOrId)

    if (!category) return

    const catId = category.rawId || category._id || category.id
    const isCurrentlyActive = category.status === 'active' || category.isActive === true
    const nextIsActive = !isCurrentlyActive
    const nextStatus = nextIsActive ? 'active' : 'inactive'

    // Optimistic UI update: immediately flip status so toggle responds instantly
    setCategoriesList(prev => prev.map(c => {
      if (c.id === category.id || c.rawId === catId || c._id === catId) {
        return { ...c, status: nextStatus, isActive: nextIsActive }
      }
      return c
    }))

    if (viewedCategory && (viewedCategory.id === category.id || viewedCategory.rawId === catId || viewedCategory._id === catId)) {
      setViewedCategory(prev => prev ? ({ ...prev, status: nextStatus, isActive: nextIsActive }) : null)
    }

    // Also update custom categories in localStorage if present
    try {
      const storedCustom = getStoredCustomCategories()
      if (storedCustom && storedCustom.length > 0) {
        const updatedCustom = storedCustom.map(c => {
          if (c.id === category.id || c.rawId === catId || c._id === catId) {
            return { ...c, status: nextStatus, isActive: nextIsActive }
          }
          return c
        })
        saveCustomCategories(updatedCustom)
      }
    } catch (e) {
      console.warn('Failed to update custom category in localStorage:', e)
    }

    try {
      setStatusUpdatingId(catId)

      if (catId && typeof catId !== 'number' && !catId.toString().startsWith('cat-')) {
        const res = await updateCategoryStatus(catId, nextIsActive)
        try {
          localStorage.removeItem(CATEGORY_OVERRIDES_KEY)
        } catch {}
        const successMsg = typeof res?.message === 'string'
          ? res.message
          : (typeof res?.data?.message === 'string'
              ? res.data.message
              : (nextIsActive ? 'Category activated successfully.' : 'Category deactivated successfully.'))
        setSuccessToast(toSafeString(successMsg, nextIsActive ? 'Category activated successfully.' : 'Category deactivated successfully.'))
        setTimeout(() => setSuccessToast(''), 4000)
      } else {
        const successMsg = nextIsActive ? 'Category activated successfully.' : 'Category deactivated successfully.'
        setSuccessToast(successMsg)
        setTimeout(() => setSuccessToast(''), 4000)
      }
      await fetchCategories()
    } catch (err) {
      console.error('Failed to update category status:', err)
      // Rollback optimistic update on error
      setCategoriesList(prev => prev.map(c => {
        if (c.id === category.id || c.rawId === catId || c._id === catId) {
          return { ...c, status: category.status, isActive: category.isActive }
        }
        return c
      }))
      if (viewedCategory && (viewedCategory.id === category.id || viewedCategory.rawId === catId || viewedCategory._id === catId)) {
        setViewedCategory(prev => prev ? ({ ...prev, status: category.status, isActive: category.isActive }) : null)
      }
      const errorMsg = typeof err?.response?.data?.message === 'string'
        ? err.response.data.message
        : (typeof err?.message === 'string' ? err.message : 'Failed to update category status.')
      setFetchError(toSafeString(errorMsg, 'Failed to update category status.'))
      setTimeout(() => setFetchError(null), 5000)
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const handleToggleSubcatStatus = async (id) => {
    const current = subcategoriesData.find(sc => String(sc.id) === String(id))
    if (!current) return
    const nextStatus = current.status === 'active' ? 'inactive' : 'active'
    setSubcatError('')
    try {
      if (current._id && /^[0-9a-fA-F]{24}$/.test(String(current._id))) {
        if (isParentCategoryItem(current)) {
          await updateSuperAdminParentCategoryVisibility(current._id, nextStatus === 'active')
        } else {
          await updateSuperAdminSubcategoryStatus(current._id, nextStatus === 'active')
        }
      }
      setSubcategoriesData(prev => prev.map(sc =>
        String(sc.id) === String(id) ? { ...sc, status: nextStatus } : sc
      ))
      setViewedParentCategory(prev =>
        prev && String(prev.id) === String(id) ? { ...prev, status: nextStatus } : prev
      )
    } catch (error) {
      setSubcatError(error?.response?.data?.message || error?.message || 'Failed to update sub-category status.')
    }
  }

  const handleViewParentCategory = async (parentCat) => {
    if (!parentCat) return
    setSubcatError('')
    setParentSubcatSearch('')
    setParentSubcatStatusFilter('all')
    setViewedParentCategory(parentCat)

    const parentId = parentCat._id || parentCat.id
    if (!parentId || !/^[0-9a-fA-F]{24}$/.test(String(parentId))) return

    setParentSubcatLoading(true)
    try {
      const [parentRes, subcatsRes] = await Promise.allSettled([
        getSuperAdminParentCategoryById(parentId),
        getSuperAdminParentCategorySubcategories(parentId, { limit: 100 })
      ])

      if (parentRes?.status === 'fulfilled' && parentRes.value) {
        const source =
          parentRes.value?.parentCategory ||
          parentRes.value?.data?.parentCategory ||
          parentRes.value?.data ||
          parentRes.value
        if (source && typeof source === 'object') {
          const formattedParent = formatSubcategoryItem({
            ...source,
            mainCategoryId: source.mainCategoryId || source.categoryId || viewedCategory?.rawId || viewedCategory?.id,
            parentCategoryId: null,
            recordType: 'parent'
          }, 0, viewedCategory || { name: parentCat.parentCategory })
          setViewedParentCategory(formattedParent)
          setSubcategoriesData(prev => prev.map(item =>
            String(item.id) === String(parentCat.id) || String(item._id) === String(parentId)
              ? formattedParent
              : item
          ))
        }
      }

      if (subcatsRes?.status === 'fulfilled' && subcatsRes.value) {
        const fetchedSubcats = extractSubcategoriesList(subcatsRes.value)
          .map((item, idx) => formatSubcategoryItem({
            ...item,
            mainCategoryId: item.mainCategoryId || item.categoryId || viewedCategory?.rawId || viewedCategory?.id,
            parentCategoryId: item.parentCategoryId || parentId,
            recordType: 'subcategory'
          }, idx, viewedCategory || { name: parentCat.parentCategory }))

        setSubcategoriesData(prev => {
          const others = prev.filter(item =>
            String(item.parentCategoryId || '') !== String(parentId) ||
            !/^[0-9a-fA-F]{24}$/.test(String(item._id || ''))
          )
          const merged = [...fetchedSubcats, ...others]
          return merged.filter((item, idx, rows) =>
            rows.findIndex(c => String(c._id || c.id) === String(item._id || item.id)) === idx
          )
        })
      }
    } catch (err) {
      setSubcatError(err?.response?.data?.message || err?.message || 'Failed to load parent category details.')
    } finally {
      setParentSubcatLoading(false)
    }
  }

  const handleDeleteSubcategory = async (subcategory) => {
    if (!window.confirm('Are you sure you want to delete this sub-category?')) return
    setSubcatError('')
    try {
      if (subcategory._id && /^[0-9a-fA-F]{24}$/.test(String(subcategory._id))) {
        if (isParentCategoryItem(subcategory)) {
          await deleteSuperAdminParentCategory(subcategory._id)
        } else {
          await deleteSuperAdminSubcategory(subcategory._id)
        }
      }
      setSubcategoriesData(prev => prev.filter(item => String(item.id) !== String(subcategory.id)))
      if (viewedParentCategory && String(viewedParentCategory.id) === String(subcategory.id)) {
        setViewedParentCategory(null)
      }
      if (isParentCategoryItem(subcategory)) {
        setCategoriesList(prev => prev.map(category =>
          String(category.rawId || category._id || category.id) === String(viewedCategory?.rawId || viewedCategory?._id || viewedCategory?.id)
            ? {
                ...category,
                subcatsCount: Math.max(0, toSafeNumber(category.subcatsCount) - 1),
                subCategoryCount: Math.max(0, toSafeNumber(category.subCategoryCount) - 1)
              }
            : category
        ))
        setViewedCategory(prev => prev ? ({ ...prev, subcatsCount: Math.max(0, toSafeNumber(prev.subcatsCount) - 1) }) : null)
      }
    } catch (error) {
      setSubcatError(error?.response?.data?.message || error?.message || 'Failed to delete sub-category.')
    }
  }

  const handleEditSubcategory = async (subcategory) => {
    setSubcatError('')
    let source = subcategory
    if (subcategory._id && /^[0-9a-fA-F]{24}$/.test(String(subcategory._id))) {
      setSubcatLoading(true)
      try {
        const response = isParentCategoryItem(subcategory)
          ? await getSuperAdminParentCategoryById(subcategory._id)
          : await getSuperAdminSubcategoryById(subcategory._id)
        source = response?.parentCategory || response?.subcategory ||
          response?.data?.parentCategory || response?.data?.subcategory || response?.data || response
      } catch (error) {
        setSubcatError(error?.response?.data?.message || error?.message || 'Failed to load sub-category details.')
        setSubcatLoading(false)
        return
      }
      setSubcatLoading(false)
    }
    setEditingSubcat(subcategory)
    setSubcatFormData({
      name: toSafeString(source.name || source.subcategoryName || subcategory.name),
      imagePreview: toSafeString(source.image || source.imageUrl || subcategory.image),
      imageFile: null,
      isVisible: source.isVisible ?? source.isActive ??
        !['inactive', 'hidden', 'false'].includes(String(source.status || subcategory.status || 'active').toLowerCase()),
      parentCategoryId: (() => {
        const mainCategory = source.mainCategoryId || source.categoryId
        const mainId = typeof mainCategory === 'object' ? mainCategory?._id || mainCategory?.id : mainCategory
        const parentId = typeof source.parentCategoryId === 'object'
          ? source.parentCategoryId?._id || source.parentCategoryId?.id
          : source.parentCategoryId || subcategory.parentCategoryId
        return mainId && parentId && String(mainId) !== String(parentId) ? String(parentId) : ''
      })(),
      displayOrder: toSafeNumber(source.displayOrder ?? source.sortOrder ?? subcategory.displayOrder, 0)
    })
    setIsAddingSubcat(true)
  }

  const handleToggleProductStatus = (id) => {
    setProductsData(prev => prev.map(p => {
      if (p.id === id) {
        const nextStatus = p.status === 'active' ? 'inactive' : 'active'
        return { ...p, status: nextStatus }
      }
      return p
    }))
  }

  const handleDeleteConfirm = async () => {
    if (!deletingCategoryId) return

    const categoryToDelete = categoriesList.find((c) => c.id === deletingCategoryId || c.rawId === deletingCategoryId || c._id === deletingCategoryId)
    const catId = categoryToDelete?.rawId || categoryToDelete?._id || categoryToDelete?.id || deletingCategoryId

    // Clean up persistent overrides
    const catKeys = [
      deletingCategoryId,
      catId,
      categoryToDelete?.name,
      categoryToDelete?.name && getCanonicalCategoryKey(categoryToDelete.name)
    ].filter(Boolean)
    catKeys.forEach(k => removeCategoryOverride(k))

    setDeleteLoading(true)
    setDeleteError('')

    const isValidMongoId = typeof catId === 'string' && /^[0-9a-fA-F]{24}$/.test(catId)

    if (isValidMongoId) {
      try {
        const res = await deleteCategory(catId)

        // Remove from local state
        setCategoriesList(prev => prev.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId))

        // Remove from custom local storage
        const storedCustom = getStoredCustomCategories()
        saveCustomCategories(storedCustom.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId))

        const successMsg = typeof res?.message === 'string'
          ? res.message
          : (typeof res?.data?.message === 'string'
              ? res.data.message
              : 'Category deleted successfully.')
        setSuccessToast(toSafeString(successMsg, 'Category deleted successfully.'))
        setTimeout(() => setSuccessToast(''), 4000)

        if (viewedCategory && (viewedCategory.id === deletingCategoryId || viewedCategory.rawId === catId || viewedCategory._id === catId)) {
          setViewedCategory(null)
        }

        setDeletingCategoryId(null)
        await fetchCategories()
      } catch (err) {
        console.error('Failed to delete category:', err)
        const errMsg = err?.response?.data?.message || err?.message || ''
        const isNotFound = err?.response?.status === 404 || errMsg.toLowerCase().includes('not found')

        if (isNotFound) {
          // If already deleted from backend, remove immediately from UI & local storage and refresh list
          setCategoriesList(prev => prev.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId))
          const storedCustom = getStoredCustomCategories()
          saveCustomCategories(storedCustom.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId))

          if (viewedCategory && (viewedCategory.id === deletingCategoryId || viewedCategory.rawId === catId || viewedCategory._id === catId)) {
            setViewedCategory(null)
          }

          setDeletingCategoryId(null)
          setSuccessToast('Category removed from listing.')
          setTimeout(() => setSuccessToast(''), 4000)
          await fetchCategories()
        } else {
          setDeleteError(errMsg || 'Cannot delete category. Products are associated with this category.')
        }
      } finally {
        setDeleteLoading(false)
      }
    } else {
      // Fallback for custom/mock items
      setCategoriesList(prev => {
        const nextList = prev.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId)
        try {
          localStorage.setItem(
            'zyvora_all_categories',
            JSON.stringify(nextList.map(c => ({ _id: c._id || c.id || c.rawId, id: c.id || c._id, name: c.name })))
          )
          window.dispatchEvent(new CustomEvent('zyvora_categories_updated'))
        } catch (e) {}
        return nextList
      })
      const storedCustom = getStoredCustomCategories()
      saveCustomCategories(storedCustom.filter(c => c.id !== deletingCategoryId && c.rawId !== catId && c._id !== catId))

      setSuccessToast('Category deleted successfully.')
      setTimeout(() => setSuccessToast(''), 4000)
      if (viewedCategory && (viewedCategory.id === deletingCategoryId || viewedCategory.rawId === catId || viewedCategory._id === catId)) {
        setViewedCategory(null)
      }
      setDeletingCategoryId(null)
      setDeleteLoading(false)
    }
  }

  const [selectedCategoryIds, setSelectedCategoryIds] = useState(new Set())
  const [bulkCatDeleteLoading, setBulkCatDeleteLoading] = useState(false)
  const [selectedSubcatIds, setSelectedSubcatIds] = useState(new Set())
  const [bulkSubcatDeleteLoading, setBulkSubcatDeleteLoading] = useState(false)

  const handleBulkDeleteCategories = async () => {
    const ids = Array.from(selectedCategoryIds)
    if (!ids.length) return
    setBulkCatDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      for (const rowKey of ids) {
        const catObj = categoriesList.find(c => String(c.rawId || c._id || c.id) === rowKey)
        const catId = catObj?.rawId || catObj?._id || catObj?.id || rowKey
        const isMongo = typeof catId === 'string' && /^[0-9a-fA-F]{24}$/.test(catId)
        try {
          if (isMongo) await deleteCategory(catId)
          successCount++
        } catch (err) {
          if (err?.response?.status === 404) successCount++
          else failCount++
        }
      }
      if (successCount > 0) {
        setSelectedCategoryIds(new Set())
        await fetchCategories()
        setSuccessToast(`${successCount} categor${successCount === 1 ? 'y' : 'ies'} deleted successfully.`)
        setTimeout(() => setSuccessToast(''), 4000)
      }
      if (failCount > 0) {
        setDeleteError(`${failCount} categor${failCount === 1 ? 'y' : 'ies'} could not be deleted.`)
      }
    } finally {
      setBulkCatDeleteLoading(false)
    }
  }

  const handleBulkDeleteSubcategories = async () => {
    const ids = Array.from(selectedSubcatIds)
    if (!ids.length) return
    setBulkSubcatDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      const deletedSet = new Set()
      for (const key of ids) {
        const subcat = subcategoriesData.find(s => String(s.id || s._id) === key)
        if (!subcat) continue
        try {
          if (subcat._id && /^[0-9a-fA-F]{24}$/.test(String(subcat._id))) {
            if (isParentCategoryItem(subcat)) await deleteSuperAdminParentCategory(subcat._id)
            else await deleteSuperAdminSubcategory(subcat._id)
          }
          deletedSet.add(String(subcat.id || subcat._id))
          successCount++
        } catch {
          failCount++
        }
      }
      if (deletedSet.size > 0) {
        setSubcategoriesData(prev => prev.filter(item => !deletedSet.has(String(item.id || item._id))))
        setSelectedSubcatIds(new Set())
      }
      if (failCount > 0) {
        setSubcatError(`${failCount} sub-categor${failCount === 1 ? 'y' : 'ies'} could not be deleted.`)
      }
      if (successCount > 0) {
        setSuccessToast(`${successCount} sub-categor${successCount === 1 ? 'y' : 'ies'} deleted successfully.`)
        setTimeout(() => setSuccessToast(''), 4000)
      }
    } finally {
      setBulkSubcatDeleteLoading(false)
    }
  }

  // Sub-category form submit handler
  const handleSubcatSubmit = async (e) => {
    e.preventDefault()
    if (!subcatFormData.name.trim()) {
      setSubcatError('Category name is required.')
      return
    }

    const categoryId = viewedCategory?.rawId || viewedCategory?._id || viewedCategory?.id
    const isBackendSubcategory = Boolean(categoryId && /^[0-9a-fA-F]{24}$/.test(String(categoryId)))
    const subcategoryId = editingSubcat?._id || editingSubcat?.id
    const targetStatus = subcatFormData.isVisible ? 'active' : 'inactive'
    const editingParent = Boolean(editingSubcat && isParentCategoryItem(editingSubcat))
    const creatingParent = !editingSubcat && !subcatFormData.parentCategoryId
    const isParentCategory = editingParent || creatingParent
    const parentCategoryId = String(subcatFormData.parentCategoryId || '')

    if (isBackendSubcategory && (!editingSubcat || /^[0-9a-fA-F]{24}$/.test(String(subcategoryId)))) {
      if (!isParentCategory && !parentCategoryId && !editingSubcat) {
        setSubcatError('Select a parent category for this subcategory.')
        return
      }
      setSubcatLoading(true)
      setSubcatError('')
      try {
        const values = {
          name: subcatFormData.name.trim(),
          slug: subcatFormData.name.trim().toLowerCase().replace(/\s+/g, '-'),
          displayOrder: toSafeNumber(subcatFormData.displayOrder),
          isVisible: Boolean(subcatFormData.isVisible),
          ...(isParentCategory
            ? { mainCategoryId: String(categoryId) }
            : {
              mainCategoryId: String(categoryId),
              ...(parentCategoryId ? { parentCategoryId } : {})
            })
        }
        if (isParentCategory && subcatFormData.imagePreview && !subcatFormData.imagePreview.startsWith('data:')) {
          values.image = subcatFormData.imagePreview
        }
        const payload = createCategoryFormData(values, subcatFormData.imageFile)
        const response = isParentCategory
          ? (editingParent
            ? await updateSuperAdminParentCategory(subcategoryId, payload)
            : await createSuperAdminParentCategory(payload))
          : (editingSubcat
            ? await updateSuperAdminSubcategory(subcategoryId, payload)
            : await createSuperAdminSubcategory(payload))
        const item = response?.parentCategory || response?.subcategory ||
          response?.data?.parentCategory || response?.data?.subcategory || response?.data || response
        const savedSubcategory = formatSubcategoryItem({
          ...values,
          ...(item && typeof item === 'object' ? item : {}),
          _id: item?._id || item?.id || subcategoryId || `subcategory-${Date.now()}`,
          mainCategoryId: item?.mainCategoryId || item?.categoryId || categoryId,
          parentCategoryId: isParentCategory ? null : (item?.parentCategoryId || parentCategoryId),
          recordType: isParentCategory ? 'parent' : 'subcategory'
        }, 0, viewedCategory)

        setSubcategoriesData(prev => editingSubcat
          ? prev.map(sc => String(sc.id) === String(editingSubcat.id) ? savedSubcategory : sc)
          : [savedSubcategory, ...prev]
        )
        if (editingSubcat && viewedParentCategory && String(viewedParentCategory.id) === String(editingSubcat.id)) {
          setViewedParentCategory(savedSubcategory)
        }
        if (isParentCategory && !editingSubcat) {
          setCategoriesList(prev => prev.map(category =>
            String(category.rawId || category._id || category.id) === String(categoryId)
              ? {
                  ...category,
                  subcatsCount: toSafeNumber(category.subcatsCount) + 1,
                  subCategoryCount: toSafeNumber(category.subCategoryCount) + 1
                }
              : category
          ))
          setViewedCategory(prev => prev ? ({ ...prev, subcatsCount: toSafeNumber(prev.subcatsCount) + 1 }) : null)
        }
        setIsAddingSubcat(false)
        setEditingSubcat(null)
        setSubcatFormData({ name: '', imagePreview: '', isVisible: true, parentCategoryId: '', displayOrder: 0 })
      } catch (error) {
        setSubcatError(error?.response?.data?.message || error?.message || 'Failed to save sub-category.')
      } finally {
        setSubcatLoading(false)
      }
      return
    }

    if (editingSubcat) {
      let updatedEditedItem = null
      const updatedSubcats = subcategoriesData.map(sc => {
        if (sc.id === editingSubcat.id) {
          updatedEditedItem = {
            ...sc,
            name: subcatFormData.name.trim(),
            parentCategoryId: subcatFormData.parentCategoryId || '',
            displayOrder: toSafeNumber(subcatFormData.displayOrder),
            status: targetStatus,
            image: subcatFormData.imagePreview || sc.image
          }
          return updatedEditedItem
        }
        return sc
      })
      setSubcategoriesData(updatedSubcats)
      if (updatedEditedItem && viewedParentCategory && String(viewedParentCategory.id) === String(editingSubcat.id)) {
        setViewedParentCategory(updatedEditedItem)
      }
      try {
        localStorage.setItem('zyvora_subcategoriesData', JSON.stringify(updatedSubcats))
      } catch (err) {
        console.warn('Failed to persist subcategory update:', err)
      }
    } else {
      const selectedParentCategory = subcategoriesData.find(item =>
        String(item._id || item.id) === String(subcatFormData.parentCategoryId)
      )
      const newSub = {
        id: `subcategory-${Date.now()}`,
        parentCategory: selectedParentCategory?.name || (viewedCategory ? viewedCategory.name : ''),
        categoryId: viewedCategory ? (viewedCategory.rawId || viewedCategory.id) : '',
        parentCategoryId: subcatFormData.parentCategoryId || '',
        name: subcatFormData.name.trim(),
        displayOrder: toSafeNumber(subcatFormData.displayOrder),
        productsCount: 0,
        status: targetStatus,
        image: subcatFormData.imagePreview || 'https://via.placeholder.com/150',
        createdDate: new Date().toISOString().split('T')[0]
      }
      const updatedSubcats = [newSub, ...subcategoriesData]
      setSubcategoriesData(updatedSubcats)
      try {
        localStorage.setItem('zyvora_subcategoriesData', JSON.stringify(updatedSubcats))
      } catch (err) {
        console.warn('Failed to persist new subcategory:', err)
      }

      // Increment subcatsCount in categories list dynamically
      if (!subcatFormData.parentCategoryId) {
        setCategoriesList(categoriesList.map(c => {
          if (viewedCategory && (c.id === viewedCategory.id || getCanonicalCategoryKey(c.name) === getCanonicalCategoryKey(viewedCategory.name))) {
            return { ...c, subcatsCount: (Number(c.subcatsCount) || 0) + 1 }
          }
          return c
        }))
        if (viewedCategory) {
          setViewedCategory(prev => ({ ...prev, subcatsCount: (Number(prev.subcatsCount) || 0) + 1 }))
        }
      }
    }

    setIsAddingSubcat(false)
    setEditingSubcat(null)
  }

  // Product form submit handler
  const handleProductSubmit = (e) => {
    e.preventDefault()
    if (!productFormData.name.trim()) return

    const targetStatus = productFormData.isVisible ? 'active' : 'inactive'
    const expandedSub = subcategoriesData.find(sc => sc.id === expandedSubcatId)

    if (editingProduct) {
      const updatedProducts = productsData.map(p => {
        if (p.id === editingProduct.id) {
          return {
            ...p,
            name: productFormData.name.trim(),
            price: parseFloat(productFormData.price) || 0,
            stock: parseInt(productFormData.stock) || 0,
            status: targetStatus
          }
        }
        return p
      })
      setProductsData(updatedProducts)
      try {
        localStorage.setItem('zyvora_productsData', JSON.stringify(updatedProducts))
      } catch (err) {
        console.warn('Failed to persist product update:', err)
      }
    } else {
      const newProd = {
        id: Date.now(),
        subcatName: expandedSub ? expandedSub.name : '',
        parentCategory: viewedCategory ? viewedCategory.name : '',
        name: productFormData.name.trim(),
        price: parseFloat(productFormData.price) || 0,
        stock: parseInt(productFormData.stock) || 0,
        status: targetStatus
      }
      const updatedProducts = [newProd, ...productsData]
      setProductsData(updatedProducts)
      try {
        localStorage.setItem('zyvora_productsData', JSON.stringify(updatedProducts))
      } catch (err) {
        console.warn('Failed to persist new product:', err)
      }

      // Increment products count in subcategory & category dynamically
      setSubcategoriesData(subcategoriesData.map(sc => {
        if (sc.id === expandedSubcatId) {
          return { ...sc, productsCount: (Number(sc.productsCount) || 0) + 1 }
        }
        return sc
      }))
      setCategoriesList(categoriesList.map(c => {
        if (viewedCategory && (c.id === viewedCategory.id || getCanonicalCategoryKey(c.name) === getCanonicalCategoryKey(viewedCategory.name))) {
          return { ...c, productsCount: (Number(c.productsCount) || 0) + 1 }
        }
        return c
      }))
      if (viewedCategory) {
        setViewedCategory(prev => ({ ...prev, productsCount: (Number(prev.productsCount) || 0) + 1 }))
      }
    }

    setIsAddingProduct(false)
    setEditingProduct(null)
  }

  const filteredCategories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return categoriesList.filter((cat) => {
      const matchesStatus = statusFilter === 'all' ? true : cat.status === statusFilter
      if (!matchesStatus) return false
      if (!query) return true
      return (
        toSafeString(cat.name).toLowerCase().includes(query) ||
        toSafeString(cat.slug).toLowerCase().includes(query) ||
        toSafeString(cat.description).toLowerCase().includes(query)
      )
    })
  }, [categoriesList, statusFilter, searchQuery])

  const totalCatItems = filteredCategories.length
  const pageLimit = Math.max(1, Number(categoryItemsPerPage) || 10)
  const totalCatPages = Math.max(1, Math.ceil(totalCatItems / pageLimit) || 1)
  const catStartIndex = (Math.min(categoryPage, totalCatPages) - 1) * pageLimit
  const paginatedCategories = filteredCategories.slice(catStartIndex, catStartIndex + pageLimit)

  // Clamp current page when total pages shrink
  useEffect(() => {
    if (categoryPage > totalCatPages && totalCatPages > 0) {
      setCategoryPage(totalCatPages)
    }
  }, [totalCatPages, categoryPage])

  // Full Screen Image Lightbox Modal
  const renderFullscreenLightbox = () => {
    if (!fullscreenImage) return null
    return (
      <div
        className="fullscreen-image-modal"
        onClick={() => { setFullscreenImage(null); setZoomLevel(1); }}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.90)',
          backdropFilter: 'blur(8px)',
          zIndex: 99999,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px',
        }}
      >
        {/* Top Header Bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: '20px',
            left: '24px',
            right: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            color: '#ffffff',
            zIndex: 100000
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#f8fafc' }}>
              {fullscreenImage.title || 'Category Image'}
            </h3>
            <span style={{ fontSize: '12px', color: '#94a3b8' }}>Full Screen Image View</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setZoomLevel(prev => (prev >= 2.5 ? 1 : prev + 0.5))}
              style={{
                background: 'rgba(255, 255, 255, 0.15)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#ffffff',
                borderRadius: '8px',
                padding: '8px 14px',
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
              title={zoomLevel > 1 ? "Reset Zoom" : "Zoom In"}
            >
              {zoomLevel > 1 ? <ZoomOut style={{ width: '16px', height: '16px' }} /> : <ZoomIn style={{ width: '16px', height: '16px' }} />}
              <span>{Math.round(zoomLevel * 100)}%</span>
            </button>

            <button
              type="button"
              onClick={() => { setFullscreenImage(null); setZoomLevel(1); }}
              style={{
                background: 'rgba(255, 255, 255, 0.2)',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                color: '#ffffff',
                borderRadius: '8px',
                padding: '8px 12px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="Close Full Screen (Esc)"
            >
              <X style={{ width: '20px', height: '20px' }} />
            </button>
          </div>
        </div>

        {/* Center Image Container */}
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: '92vw',
            maxHeight: '82vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
            borderRadius: '12px'
          }}
        >
          <img
            src={fullscreenImage.url}
            alt={fullscreenImage.title}
            style={{
              maxWidth: '90vw',
              maxHeight: '80vh',
              objectFit: 'contain',
              borderRadius: '8px',
              transform: `scale(${zoomLevel})`,
              transition: 'transform 0.2s ease-out',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)'
            }}
            onError={(e) => { e.target.src = 'https://via.placeholder.com/600x400' }}
          />
        </div>
      </div>
    )
  }

  // Floating Toast Notification
  const renderToastNotification = () => {
    if (!successToast) return null
    return (
      <div
        className="custom-toast-notification"
        style={{
          position: 'fixed',
          top: '24px',
          right: '24px',
          backgroundColor: '#10b981',
          color: '#ffffff',
          padding: '12px 20px',
          borderRadius: '8px',
          boxShadow: '0 10px 25px -3px rgba(16, 185, 129, 0.4), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          zIndex: 99999,
          fontWeight: '600',
          fontSize: '14px',
        }}
      >
        <CheckCircle2 style={{ width: '18px', height: '18px' }} />
        <span>{toSafeString(successToast)}</span>
        <button
          type="button"
          onClick={() => setSuccessToast('')}
          style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', marginLeft: '6px', padding: 0 }}
        >
          <X style={{ width: '16px', height: '16px' }} />
        </button>
      </div>
    )
  }

  const renderSubcatModal = () => {
    if (!isAddingSubcat || !viewedCategory) return null
    return (
      <div className="modal-overlay" onClick={() => !subcatLoading && setIsAddingSubcat(false)}>
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <h3 className="modal-title">
            {subcatFormData.parentCategoryId
              ? (editingSubcat ? 'Edit Subcategory' : 'Add Subcategory')
              : (editingSubcat ? 'Edit Parent Category' : 'Add Parent Category')}
          </h3>
          <form onSubmit={handleSubcatSubmit}>
            {subcatError && <div role="alert" style={{ color: '#b91c1c', fontSize: '13px' }}>{subcatError}</div>}
            <div className="modal-field">
              <label className="modal-label">Main Category</label>
              <input type="text" className="modal-input" value={toSafeString(viewedCategory.name)} disabled />
            </div>
            {(subcatFormData.parentCategoryId || editingSubcat?.parentCategoryId) && (
              <div className="modal-field">
                <label className="modal-label">Parent Category</label>
                <select
                  className="modal-input"
                  value={subcatFormData.parentCategoryId}
                  onChange={(e) => setSubcatFormData(prev => ({ ...prev, parentCategoryId: e.target.value }))}
                  required
                >
                  <option value="">Select parent category</option>
                  {subcategoriesData.filter(parent =>
                    isParentCategoryItem(parent) &&
                    String(parent.categoryId || viewedCategory.rawId || viewedCategory.id) === String(viewedCategory.rawId || viewedCategory.id)
                  ).map(parent => (
                    <option key={parent.id} value={parent._id || parent.id}>{toSafeString(parent.name)}</option>
                  ))}
                </select>
              </div>
            )}
            <div className="modal-field">
              <label className="modal-label">{subcatFormData.parentCategoryId ? 'Subcategory Name' : 'Parent Category Name'}</label>
              <input
                type="text"
                placeholder={subcatFormData.parentCategoryId ? 'Enter subcategory name' : 'Enter parent category name'}
                className="modal-input"
                value={subcatFormData.name}
                onChange={(e) => setSubcatFormData({ ...subcatFormData, name: e.target.value })}
                required
              />
            </div>
            <div className="modal-field">
              <label className="modal-label">Display Order</label>
              <input
                type="number"
                min="0"
                step="1"
                className="modal-input"
                value={subcatFormData.displayOrder}
                onChange={(e) => setSubcatFormData(prev => ({ ...prev, displayOrder: e.target.value }))}
              />
            </div>
            <div className="modal-field">
              <label className="modal-label">Image (Optional)</label>
              <input
                type="file"
                ref={subcatFileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files[0]
                  if (file) {
                    const reader = new FileReader()
                    reader.onloadend = () => setSubcatFormData(prev => ({ ...prev, imageFile: file, imagePreview: reader.result }))
                    reader.readAsDataURL(file)
                  }
                }}
              />
              {subcatFormData.imagePreview ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <img src={subcatFormData.imagePreview} alt="Preview" style={{ width: '80px', height: '60px', borderRadius: '6px', objectFit: 'cover' }} />
                  <button type="button" className="btn-cancel-red" style={{ padding: '4px 8px', fontSize: '11px' }} onClick={() => setSubcatFormData(prev => ({ ...prev, imagePreview: '' }))}>Remove</button>
                </div>
              ) : (
                <div className="image-upload-box" style={{ height: '100px' }} onClick={() => subcatFileInputRef.current && subcatFileInputRef.current.click()}>
                  <Upload className="upload-icon-cloud" style={{ width: '20px', height: '20px' }} />
                  <span className="upload-primary-text" style={{ fontSize: '11px' }}>Upload Image</span>
                </div>
              )}
            </div>
            <div className="modal-field">
              <label className="modal-label">Visibility</label>
              <div
                className={`status-toggle-container ${subcatFormData.isVisible ? 'active' : ''}`}
                onClick={() => setSubcatFormData(prev => ({ ...prev, isVisible: !prev.isVisible }))}
              >
                <div className="status-toggle-pill">
                  <span className="status-toggle-text">{subcatFormData.isVisible ? 'Visible' : 'Hidden'}</span>
                </div>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="modal-btn cancel-btn" onClick={() => setIsAddingSubcat(false)} disabled={subcatLoading}>Cancel</button>
              <button type="submit" className="modal-btn submit-btn" disabled={subcatLoading}>{subcatLoading ? 'Saving…' : editingSubcat ? 'Save' : 'Add'}</button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // 0. RENDER VIEW PARENT CATEGORY DETAILS PAGE
  if (viewedCategory && viewedParentCategory && !isAdding) {
    const parentId = String(viewedParentCategory._id || viewedParentCategory.id)
    const isParentActive = toSafeString(viewedParentCategory.status, 'active') === 'active'
    const parentSubcategories = subcategoriesData.filter(item =>
      String(item.parentCategoryId || '') === parentId
    )
    const filteredParentSubcategories = parentSubcategories
      .filter(item => {
        const matchesSearch = toSafeString(item.name).toLowerCase().includes(parentSubcatSearch.toLowerCase())
        const matchesStatus = parentSubcatStatusFilter === 'all' ? true : item.status === parentSubcatStatusFilter
        return matchesSearch && matchesStatus
      })
      .sort((a, b) => toSafeNumber(a.displayOrder) - toSafeNumber(b.displayOrder))

    return (
      <div className="view-category-details" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div className="form-workspace-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              className="back-circle-btn"
              aria-label="Back to category details"
              onClick={() => setViewedParentCategory(null)}
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
            <h2 style={{ margin: 0 }}>View Parent Category Details</h2>
          </div>
          <button
            type="button"
            className="edit-profile-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px' }}
            onClick={() => handleEditSubcategory(viewedParentCategory)}
          >
            <Edit style={{ width: '15px', height: '15px' }} />
            <span>Edit Parent Category</span>
          </button>
        </div>

        {/* Parent Category Summary Banner */}
        <div className={`category-banner-card ${isParentActive ? 'active' : 'inactive'}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            <div
              className="category-banner-img-container"
              onClick={() => setFullscreenImage({ url: toSafeString(viewedParentCategory.image), title: toSafeString(viewedParentCategory.name) })}
              title="Click to view image in full screen"
            >
              <img
                src={toSafeString(viewedParentCategory.image)}
                alt={toSafeString(viewedParentCategory.name)}
                className="category-banner-img"
                onError={(e) => { e.target.src = 'https://via.placeholder.com/120x80' }}
              />
              <div className="img-fullscreen-overlay">
                <Maximize2 style={{ width: '22px', height: '22px', color: '#ffffff' }} />
              </div>
            </div>
            <div className="category-banner-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--text-muted, #64748b)', fontWeight: '600' }}>Parent Category Details</div>
                <span style={{ fontSize: '11px', background: 'var(--primary-soft, #ede9fe)', padding: '2px 8px', borderRadius: '6px', color: 'var(--primary-dark, #6d28d9)', fontWeight: '600', border: '1px solid var(--primary-light, #d8c2ff)' }}>
                  Main Category: {toSafeString(viewedCategory.name)}
                </span>
                {parentSubcatLoading && (
                  <Loader2 className="spinning-loader" style={{ width: '14px', height: '14px', color: 'var(--primary-color, #8b5cf6)' }} />
                )}
              </div>
              <span className="category-banner-name" style={{ fontSize: '22px', fontWeight: '800' }}>{toSafeString(viewedParentCategory.name)}</span>
              <div style={{ display: 'flex', gap: '20px', marginTop: '12px', flexWrap: 'wrap' }}>
                <span className="category-banner-subcats" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong>Total Subcategories:</strong> {parentSubcategories.length}
                </span>
                <span className="category-banner-subcats" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong>Display Order:</strong> {toSafeNumber(viewedParentCategory.displayOrder)}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '12px' }}>
            <span
              className={`admin-status-badge clickable ${isParentActive ? 'active' : 'inactive-orange'}`}
              style={{ padding: '6px 16px', fontSize: '13px', cursor: 'pointer' }}
              onClick={() => handleToggleSubcatStatus(viewedParentCategory.id)}
              title="Click to toggle visibility"
            >
              {isParentActive ? 'Visible' : 'Hidden'}
            </span>
          </div>
        </div>

        {/* Subcategories Table under this Parent Category */}
        <div className="dashboard-card-panel" style={{ marginTop: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #f1f3f4', paddingBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--text-dark)' }}>
              Subcategories under {toSafeString(viewedParentCategory.name)}
            </h3>
            <button
              type="button"
              className="edit-profile-btn"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px' }}
              onClick={() => {
                setSubcatError('')
                setEditingSubcat(null)
                setSubcatFormData({
                  name: '',
                  imagePreview: '',
                  imageFile: null,
                  isVisible: true,
                  parentCategoryId: parentId,
                  displayOrder: 0
                })
                setIsAddingSubcat(true)
              }}
            >
              <Plus style={{ width: '16px', height: '16px' }} />
              Add Subcategory
            </button>
          </div>

          {subcatError && (
            <div role="alert" style={{ marginBottom: '14px', padding: '10px 12px', borderRadius: '7px', color: '#b91c1c', background: '#fef2f2', fontSize: '13px' }}>
              {subcatError}
            </div>
          )}

          <div className="table-filter-bar" style={{ marginBottom: '20px' }}>
            <div className="table-search-wrapper" style={{ width: '280px' }}>
              <Search />
              <input
                type="text"
                placeholder="Search subcategories..."
                value={parentSubcatSearch}
                onChange={(e) => setParentSubcatSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <select
                className="status-select"
                value={parentSubcatStatusFilter}
                onChange={(e) => setParentSubcatStatusFilter(e.target.value)}
              >
                <option value="all">Visibility: All</option>
                <option value="active">Visible</option>
                <option value="inactive">Hidden</option>
              </select>
            </div>
          </div>

          <div className="admins-table-wrapper">
            <table className="admins-table">
              <thead>
                <tr>
                  <th style={{ width: '60px', textAlign: 'center' }}>Sr.No.</th>
                  <th>Subcategory Name</th>
                  <th>Display Order</th>
                  <th>Visibility</th>
                  <th style={{ width: '130px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {parentSubcatLoading && filteredParentSubcategories.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                      Loading subcategories...
                    </td>
                  </tr>
                ) : filteredParentSubcategories.length > 0 ? (
                  filteredParentSubcategories.map((item, idx) => (
                    <tr key={item.id}>
                      <td style={{ textAlign: 'center', fontWeight: '500', color: '#64748b' }}>{idx + 1}</td>
                      <td style={{ fontWeight: '700' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {Boolean(toSafeString(item.image)) && (
                            <img
                              src={toSafeString(item.image)}
                              alt={toSafeString(item.name)}
                              style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover', cursor: 'pointer' }}
                              title="Click to view full screen"
                              onClick={() => setFullscreenImage({ url: toSafeString(item.image), title: toSafeString(item.name) })}
                              onError={(e) => { e.target.src = 'https://via.placeholder.com/32' }}
                            />
                          )}
                          <span>{toSafeString(item.name)}</span>
                        </div>
                      </td>
                      <td>{toSafeNumber(item.displayOrder)}</td>
                      <td>
                        <span
                          className={`admin-status-badge clickable ${item.status === 'active' ? 'active' : 'inactive-orange'}`}
                          onClick={() => handleToggleSubcatStatus(item.id)}
                          title="Click to toggle visibility"
                        >
                          {item.status === 'active' ? 'Visible' : 'Hidden'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="action-icon-group">
                          <button
                            type="button"
                            className="btn-action-icon view-details"
                            title="Edit Subcategory"
                            onClick={() => handleEditSubcategory(item)}
                          >
                            <Edit style={{ width: '15px', height: '15px' }} />
                          </button>
                          <button
                            type="button"
                            className="btn-action-icon delete-record"
                            title="Delete Subcategory"
                            onClick={() => handleDeleteSubcategory(item)}
                          >
                            <Trash2 style={{ width: '15px', height: '15px' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                      No subcategories found under this parent category.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {renderSubcatModal()}
        {renderFullscreenLightbox()}
        {renderToastNotification()}
      </div>
    )
  }

  // 1. RENDER VIEW CATEGORY DETAILS WITH EXPANDABLE SUB-CATEGORIES & ASSOCIATED PRODUCTS
  if (viewedCategory && !isAdding) {
    const isCatActive = toSafeString(viewedCategory.status, 'active') === 'active'
    const catCanonicalKey = getCanonicalCategoryKey(toSafeString(viewedCategory.name))
    const catIdStr = toSafeString(viewedCategory._id || viewedCategory.id || viewedCategory.rawId).toLowerCase()

    // Get subcategories filtered for this category
    const rawSubcats = subcategoriesData.filter(sc =>
      isParentCategoryItem(sc) &&
      sc.parentCategory &&
      getCanonicalCategoryKey(toSafeString(sc.parentCategory)) === catCanonicalKey
    )
    const filteredSubcats = rawSubcats.filter(sc => {
      const matchesSearch = toSafeString(sc.name).toLowerCase().includes(subcatSearch.toLowerCase())
      const matchesStatus = subcatStatusFilter === 'all' ? true : sc.status === subcatStatusFilter
      return matchesSearch && matchesStatus
    }).sort((a, b) => {
      if (subcatSort === 'displayOrder') return a.displayOrder - b.displayOrder
      if (subcatSort === 'newest') return String(b.id).localeCompare(String(a.id))
      if (subcatSort === 'oldest') return a.id - b.id
      if (subcatSort === 'alpha') return toSafeString(a.name).localeCompare(toSafeString(b.name))
      return 0
    })

    // Sub-category Pagination
    const totalSubcatItems = filteredSubcats.length
    const totalSubcatPages = Math.ceil(totalSubcatItems / subcatItemsPerPage) || 1
    const subcatStartIndex = (subcatPage - 1) * subcatItemsPerPage
    const paginatedSubcats = filteredSubcats.slice(subcatStartIndex, subcatStartIndex + subcatItemsPerPage)

    // Lookup map for resolving unpopulated subCategoryId/subcategoryId references
    const subcatLookup = new Map(Object.entries(subcategoriesById || {}))
    subcategoriesData.forEach((sc) => {
      if (!sc || typeof sc !== 'object') return
      const scId = toSafeString(sc._id ?? sc.id, '').trim()
      const scName = toSafeString(sc.name ?? sc.subcategoryName ?? sc.title, '').trim()
      if (scId && scName) subcatLookup.set(scId, scName)
    })

    const resolveAssocSubcategoryName = (p) => {
      const subObjCandidates = [p?.subCategoryId, p?.subcategoryId, p?.subCategory, p?.subcategory]
      for (const candidate of subObjCandidates) {
        if (candidate && typeof candidate === 'object') {
          const nestedName = toSafeString(
            candidate.name ?? candidate.subcategoryName ?? candidate.title ?? candidate.categoryName,
            ''
          ).trim()
          if (nestedName) return nestedName
        }
      }
      const directName = toSafeString(
        p?.subCategoryName ?? p?.subcategoryName ?? p?.subcatName,
        ''
      ).trim()
      if (directName) return directName

      for (const candidate of subObjCandidates) {
        const refId = toSafeString(getReferenceId(candidate), '').trim()
        if (refId && subcatLookup.has(refId)) {
          return subcatLookup.get(refId)
        }
        if (typeof candidate === 'string') {
          const trimmed = candidate.trim()
          if (trimmed && !/^[0-9a-fA-F]{24}$/.test(trimmed)) {
            return trimmed
          }
        }
      }
      return 'General'
    }

    // Associated Products for this category
    const seenProdIds = new Set()
    const categoryAssociatedProducts = []

    // 1. From liveProductsList (backend products + custom products created in ProductManagement)
    liveProductsList.forEach((p, idx) => {
      const pCatObj = typeof p.categoryId === 'object' && p.categoryId !== null
        ? p.categoryId
        : (typeof p.mainCategoryId === 'object' && p.mainCategoryId !== null ? p.mainCategoryId : null)
      const pCatName = (
        pCatObj?.name ||
        pCatObj?.categoryName ||
        (typeof p.category === 'object' ? p.category?.name : p.category) ||
        p.categoryName ||
        ''
      ).trim()
      const pCatId = toSafeString(
        pCatObj?._id ||
        pCatObj?.id ||
        (typeof p.categoryId === 'string' ? p.categoryId : '') ||
        (typeof p.mainCategoryId === 'string' ? p.mainCategoryId : '')
      ).toLowerCase()

      const matches =
        (pCatName && getCanonicalCategoryKey(pCatName) === catCanonicalKey) ||
        (catIdStr && pCatId && pCatId === catIdStr)

      if (matches) {
        const prodId = toSafeString(p._id || p.id || `live-${idx}`)
        if (!seenProdIds.has(prodId)) {
          seenProdIds.add(prodId)
          const pName = toSafeString(p.productName || p.name, 'Product')
          const pImg = (Array.isArray(p.images) && p.images[0]) || p.image || ''
          categoryAssociatedProducts.push({
            id: prodId,
            name: pName,
            sku: toSafeString(p.sku || p.SKU, 'N/A'),
            price: toSafeNumber(p.basePrice ?? p.price ?? p.regularPrice ?? p.salePrice, 0),
            stock: toSafeNumber(p.stockQuantity ?? p.stock ?? p.quantity, 0),
            status: typeof p.isActive === 'boolean' ? (p.isActive ? 'active' : 'inactive') : (toSafeString(p.status, 'active') === 'inactive' ? 'inactive' : 'active'),
            image: pImg ? getFullImageUrl(pImg) : CATEGORY_FALLBACK_IMG,
            subcatName: resolveAssocSubcategoryName(p),
          })
        }
      }
    })

    // 2. From mock/local productsData
    productsData.forEach((p, idx) => {
      const pParentCat = toSafeString(p.parentCategory, '')
      const matches = (pParentCat && getCanonicalCategoryKey(pParentCat) === catCanonicalKey) ||
        rawSubcats.some(sc => toSafeString(sc.name).toLowerCase() === toSafeString(p.subcatName).toLowerCase())

      if (matches) {
        const prodId = toSafeString(p.id || `mock-${idx}`)
        if (!seenProdIds.has(prodId)) {
          seenProdIds.add(prodId)
          categoryAssociatedProducts.push({
            id: prodId,
            name: toSafeString(p.name, 'Product'),
            sku: toSafeString(p.sku, `SKU-${prodId}`),
            price: toSafeNumber(p.price, 0),
            stock: toSafeNumber(p.stock, 0),
            status: toSafeString(p.status, 'active') === 'inactive' ? 'inactive' : 'active',
            image: p.image ? getFullImageUrl(p.image) : 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&q=80&w=100&h=100',
            subcatName: toSafeString(p.subcatName, 'General'),
          })
        }
      }
    })

    const filteredAssocProducts = categoryAssociatedProducts.filter(p => {
      const matchSearch = toSafeString(p.name).toLowerCase().includes(associatedProdSearch.toLowerCase()) ||
                          toSafeString(p.sku).toLowerCase().includes(associatedProdSearch.toLowerCase())
      const matchStatus = associatedProdStatusFilter === 'all' ? true : p.status === associatedProdStatusFilter
      return matchSearch && matchStatus
    })

    const totalAssocItems = filteredAssocProducts.length
    const totalAssocPages = Math.ceil(totalAssocItems / associatedProdItemsPerPage) || 1
    const assocStartIndex = (associatedProdPage - 1) * associatedProdItemsPerPage
    const paginatedAssocProducts = filteredAssocProducts.slice(assocStartIndex, assocStartIndex + associatedProdItemsPerPage)

    return (
      <div className="view-category-details" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Header navigation back circle button */}
        <div className="form-workspace-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              className="back-circle-btn"
              aria-label="Back to categories list"
              onClick={() => {
                setViewedParentCategory(null)
                setViewedCategory(null)
                setExpandedSubcatId(null)
              }}
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
            <h2 style={{ margin: 0 }}>View Category Details</h2>
          </div>
          <button
            type="button"
            className="edit-profile-btn"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px' }}
            onClick={() => handleOpenEdit(viewedCategory)}
          >
            <Edit style={{ width: '15px', height: '15px' }} />
            <span>Edit Category</span>
          </button>
        </div>

        {/* Top Banner Category Details Card */}
        <div className={`category-banner-card ${isCatActive ? 'active' : 'inactive'}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
            <div
              className="category-banner-img-container"
              onClick={() => setFullscreenImage({ url: toSafeString(viewedCategory.image), title: toSafeString(viewedCategory.name) })}
              title="Click to view image in full screen"
            >
              <img
                src={toSafeString(viewedCategory.image)}
                alt={toSafeString(viewedCategory.name)}
                className="category-banner-img"
                onError={(e) => { e.target.src = 'https://via.placeholder.com/120x80' }}
              />
              <div className="img-fullscreen-overlay">
                <Maximize2 style={{ width: '22px', height: '22px', color: '#ffffff' }} />
              </div>
            </div>
            <div className="category-banner-info">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--text-muted, #64748b)', fontWeight: '600' }}>Category Details</div>
                {Boolean(toSafeString(viewedCategory.slug)) && (
                  <span style={{ fontSize: '11px', background: 'var(--primary-soft, #ede9fe)', padding: '2px 8px', borderRadius: '6px', color: 'var(--primary-dark, #6d28d9)', fontWeight: '600', border: '1px solid var(--primary-light, #d8c2ff)' }}>
                    slug: {toSafeString(viewedCategory.slug)}
                  </span>
                )}
                {categoryDetailsLoading && (
                  <Loader2 className="spinning-loader" style={{ width: '14px', height: '14px', color: 'var(--primary-color, #8b5cf6)' }} />
                )}
                <button
                  type="button"
                  onClick={() => setFullscreenImage({ url: toSafeString(viewedCategory.image), title: toSafeString(viewedCategory.name) })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '11px',
                    fontWeight: '600',
                    background: '#ffffff',
                    border: '1px solid var(--primary-light, #d8c2ff)',
                    borderRadius: '6px',
                    padding: '3px 10px',
                    color: 'var(--primary-dark, #6d28d9)',
                    cursor: 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  }}
                  title="View category image full screen"
                >
                  <Maximize2 style={{ width: '12px', height: '12px', color: 'var(--primary-color, #8b5cf6)' }} />
                  <span>Full Screen Image</span>
                </button>
              </div>
              <span className="category-banner-name" style={{ fontSize: '22px', fontWeight: '800' }}>{toSafeString(viewedCategory.name)}</span>
              {Boolean(toSafeString(viewedCategory.description)) && (
                <p style={{ fontSize: '13px', color: '#546e7a', margin: '4px 0 0 0' }}>{toSafeString(viewedCategory.description)}</p>
              )}
              <div style={{ display: 'flex', gap: '20px', marginTop: '12px' }}>
                <span className="category-banner-subcats" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong>Total Sub-Categories:</strong> {toSafeNumber(getCategorySubcatsCount(viewedCategory))}
                </span>
                <span className="category-banner-subcats" style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <strong>Total Products:</strong> {Math.max(toSafeNumber(getCategoryProductsCount(viewedCategory)), categoryAssociatedProducts.length).toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '12px' }}>
            <span
              className={`admin-status-badge clickable ${isCatActive ? 'active' : 'inactive-orange'}`}
              style={{
                padding: '6px 16px',
                fontSize: '13px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
              onClick={() => !statusUpdatingId && handleToggleCategoryStatus(viewedCategory)}
              title="Click to toggle status"
            >
              {statusUpdatingId === (viewedCategory.rawId || viewedCategory.id) && (
                <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
              )}
              {isCatActive ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>

        {/* Sub-categories Table Section */}
        <div className="dashboard-card-panel" style={{ marginTop: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #f1f3f4', paddingBottom: '16px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--text-dark)' }}>Parent Category Details</h3>
            <button
              className="edit-profile-btn"
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', fontSize: '13px' }}
              onClick={() => {
                setSubcatError('')
                setSubcatFormData({ name: '', imagePreview: '', isVisible: true, parentCategoryId: '', displayOrder: 0 })
                setEditingSubcat(null)
                setIsAddingSubcat(true)
              }}
            >
              <Plus style={{ width: '16px', height: '16px' }} />
              Add Parent Category
            </button>
          </div>

          {subcatError && (
            <div role="alert" style={{ marginBottom: '14px', padding: '10px 12px', borderRadius: '7px', color: '#b91c1c', background: '#fef2f2', fontSize: '13px' }}>
              {subcatError}
            </div>
          )}

          {/* Filters Bar for Sub-categories */}
          <div className="table-filter-bar" style={{ marginBottom: '20px' }}>
            <div className="table-search-wrapper" style={{ width: '280px' }}>
              <Search />
              <input
                type="text"
                placeholder="Search parent categories..."
                value={subcatSearch}
                onChange={(e) => setSubcatSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <select className="status-select" value={subcatStatusFilter} onChange={(e) => setSubcatStatusFilter(e.target.value)}>
                <option value="all">Status: All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <select className="status-select" value={subcatSort} onChange={(e) => setSubcatSort(e.target.value)}>
                <option value="displayOrder">Sort: Display order</option>
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="alpha">Sort: A-Z</option>
              </select>
            </div>
          </div>

          <BulkDeleteBar
            selectedCount={selectedSubcatIds.size}
            itemLabel="sub-category"
            pluralLabel="sub-categories"
            loading={bulkSubcatDeleteLoading}
            onDeleteConfirm={handleBulkDeleteSubcategories}
            onClear={() => setSelectedSubcatIds(new Set())}
          />

          {/* Sub-categories Table */}
          <div className="admins-table-wrapper">
            <table className="admins-table">
              <thead>
                <tr>
                  <th style={{ width: '48px', textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      className="table-bulk-checkbox"
                      aria-label="Select all sub-categories on this page"
                      checked={paginatedSubcats.length > 0 && paginatedSubcats.every(sc => selectedSubcatIds.has(String(sc.id || sc._id)))}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setSelectedSubcatIds(prev => {
                          const next = new Set(prev)
                          paginatedSubcats.forEach(sc => {
                            const key = String(sc.id || sc._id || '')
                            if (!key) return
                            if (checked) next.add(key)
                            else next.delete(key)
                          })
                          return next
                        })
                      }}
                    />
                  </th>
                  <th style={{ width: '60px', textAlign: 'center' }}>Expand</th>
                  <th>Parent Category Name</th>
                  <th>Subcategories</th>
                  <th>Visibility</th>
                  <th>Display Order</th>
                  <th style={{ minWidth: '210px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {subcatListLoading && paginatedSubcats.length === 0 ? (
                  <tr><td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>Loading sub-categories…</td></tr>
                ) : paginatedSubcats.length > 0 ? (
                  paginatedSubcats.map(sc => {
                    const isExpanded = expandedSubcatId === sc.id
                    const subcatRowKey = String(sc.id || sc._id || '')

                    // Filter products for this subcat
                    const rawProducts = productsData.filter(p => 
                      (toSafeString(p.subcatName).toLowerCase() === toSafeString(sc.name).toLowerCase()) && 
                      (!p.parentCategory || getCanonicalCategoryKey(toSafeString(p.parentCategory)) === catCanonicalKey)
                    )
                    const filteredProducts = rawProducts.filter(p => {
                      const matchesSearch = toSafeString(p.name).toLowerCase().includes(prodSearch.toLowerCase())
                      const matchesStatus = prodStatusFilter === 'all' ? true : p.status === prodStatusFilter
                      return matchesSearch && matchesStatus
                    })

                    // Products Pagination inside expanded view
                    const totalProdItems = filteredProducts.length
                    const totalProdPages = Math.ceil(totalProdItems / prodItemsPerPage) || 1
                    const prodStartIndex = (prodPage - 1) * prodItemsPerPage
                    const paginatedProducts = filteredProducts.slice(prodStartIndex, prodStartIndex + prodItemsPerPage)

                    return (
                      <React.Fragment key={sc.id}>
                        <tr>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              className="table-bulk-checkbox"
                              aria-label={`Select ${toSafeString(sc.name) || 'sub-category'}`}
                              checked={selectedSubcatIds.has(subcatRowKey)}
                              onChange={() => {
                                if (!subcatRowKey) return
                                setSelectedSubcatIds(prev => {
                                  const next = new Set(prev)
                                  if (next.has(subcatRowKey)) next.delete(subcatRowKey)
                                  else next.add(subcatRowKey)
                                  return next
                                })
                              }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="table-action-btn"
                              style={{ transform: isExpanded ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s ease', margin: 'auto' }}
                              onClick={() => {
                                setExpandedSubcatId(isExpanded ? null : sc.id)
                                setProdPage(1)
                                setProdSearch('')
                                setProdStatusFilter('all')
                              }}
                            >
                              <ChevronRight style={{ width: '18px', height: '18px' }} />
                            </button>
                          </td>
                          <td style={{ fontWeight: '700' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <img
                                src={toSafeString(sc.image)}
                                alt={toSafeString(sc.name)}
                                style={{ width: '32px', height: '32px', borderRadius: '4px', objectFit: 'cover', cursor: 'pointer' }}
                                title="Click to view full screen"
                                onClick={() => setFullscreenImage({ url: toSafeString(sc.image), title: `${toSafeString(viewedCategory.name)} - ${toSafeString(sc.name)}` })}
                                onError={(e) => { e.target.src = 'https://via.placeholder.com/32' }}
                              />
                              <div>
                                <span
                                  className="table-link-name"
                                  style={{ cursor: 'pointer' }}
                                  onClick={() => handleViewParentCategory(sc)}
                                >
                                  {toSafeString(sc.name)}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <button
                              type="button"
                              aria-label={`View subcategories under ${toSafeString(sc.name)}`}
                              onClick={() => setSelectedParentForModal(sc)}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: 'inherit',
                                font: 'inherit',
                                padding: 0,
                                cursor: 'pointer'
                              }}
                            >
                              {subcategoriesData.filter(item =>
                                String(getReferenceId(item.parentCategoryId || item.parentCategory) || '') ===
                                  String(getReferenceId(sc._id || sc.id) || '')
                              ).length}
                            </button>
                          </td>
                          <td>
                            <span
                              className={`admin-status-badge clickable ${sc.status === 'active' ? 'active' : 'inactive-orange'}`}
                              onClick={() => handleToggleSubcatStatus(sc.id)}
                              title="Click to toggle status"
                            >
                              {sc.status === 'active' ? 'Visible' : 'Hidden'}
                            </span>
                          </td>
                          <td>{toSafeNumber(sc.displayOrder)}</td>
                          <td style={{ textAlign: 'center' }}>
                            <div className="action-icon-group">
                              <button
                                type="button"
                                className="btn-outline-purple"
                                title="Add subcategory under this parent category"
                                onClick={() => {
                                  setSubcatError('')
                                  setEditingSubcat(null)
                                  setSubcatFormData({
                                    name: '',
                                    imagePreview: '',
                                    imageFile: null,
                                    isVisible: true,
                                    parentCategoryId: String(sc._id || sc.id),
                                    displayOrder: 0
                                  })
                                  setIsAddingSubcat(true)
                                }}
                              >
                                <Plus style={{ width: '13px', height: '13px' }} />
                                Add Subcategory
                              </button>
                              <button
                                type="button"
                                className="btn-action-icon view-details"
                                title="View Parent Category Details"
                                onClick={() => handleViewParentCategory(sc)}
                              >
                                <Eye style={{ width: '15px', height: '15px' }} />
                              </button>
                              <button
                                type="button"
                                className="btn-action-icon view-details"
                                title="Edit Parent Category"
                                onClick={() => handleEditSubcategory(sc)}
                              >
                                <Edit style={{ width: '15px', height: '15px' }} />
                              </button>
                              <button
                                className="btn-action-icon delete-record"
                                title="Delete Parent Category"
                                onClick={() => handleDeleteSubcategory(sc)}
                              >
                                <Trash2 style={{ width: '15px', height: '15px' }} />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Expanded products row details */}
                        {isExpanded && (
                          <tr>
                            <td colSpan="7" style={{ backgroundColor: '#f8fafc', padding: '24px', borderBottom: '1px solid #cfd8dc' }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-dark)' }}>Products under {toSafeString(sc.name)}</h4>
                                  <button
                                    className="edit-profile-btn"
                                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px' }}
                                    onClick={() => {
                                      setProductFormData({ name: '', price: '', stock: '', isVisible: true })
                                      setEditingProduct(null)
                                      setIsAddingProduct(true)
                                    }}
                                  >
                                    <Plus style={{ width: '14px', height: '14px' }} />
                                    Add Product
                                  </button>
                                </div>

                                {/* Product Filter bar */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                  <div className="table-search-wrapper" style={{ width: '220px' }}>
                                    <Search style={{ width: '14px', height: '14px' }} />
                                    <input
                                      type="text"
                                      placeholder="Search Product..."
                                      value={prodSearch}
                                      onChange={(e) => setProdSearch(e.target.value)}
                                      style={{ padding: '6px 10px 6px 32px', fontSize: '12px' }}
                                    />
                                  </div>
                                  <div>
                                    <select className="status-select" value={prodStatusFilter} onChange={(e) => setProdStatusFilter(e.target.value)} style={{ padding: '6px 12px', fontSize: '12px' }}>
                                      <option value="all">Status: All</option>
                                      <option value="active">Active</option>
                                      <option value="inactive">Inactive</option>
                                    </select>
                                  </div>
                                </div>

                                {/* Products inside sub-category nested table */}
                                <div className="admins-table-wrapper" style={{ border: '1px solid var(--border-light, #e2e8f0)', borderRadius: '10px' }}>
                                  <table className="admins-table" style={{ background: '#ffffff' }}>
                                    <thead>
                                      <tr>
                                        <th>Product Name</th>
                                        <th>Price</th>
                                        <th>Stock</th>
                                        <th>Status</th>
                                        <th style={{ width: '120px', textAlign: 'center' }}>Actions</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {paginatedProducts.length > 0 ? (
                                        paginatedProducts.map(p => (
                                          <tr key={p.id}>
                                            <td style={{ fontWeight: '600' }}>{toSafeString(p.name)}</td>
                                            <td>₹{toSafeNumber(p.price).toLocaleString()}</td>
                                            <td>{toSafeNumber(p.stock)} units</td>
                                            <td>
                                              <span
                                                className={`admin-status-badge clickable ${p.status === 'active' ? 'active' : 'inactive-orange'}`}
                                                style={{ fontSize: '10px', padding: '2px 8px' }}
                                                onClick={() => handleToggleProductStatus(p.id)}
                                                title="Click to toggle status"
                                              >
                                                {p.status === 'active' ? 'Active' : 'Inactive'}
                                              </span>
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                              <div className="action-icon-group">
                                                <button
                                                  className="btn-action-icon view-details"
                                                  title="Edit Product"
                                                  onClick={() => {
                                                    setEditingProduct(p)
                                                    setProductFormData({ name: toSafeString(p.name), price: toSafeString(p.price), stock: toSafeString(p.stock), isVisible: p.status === 'active' })
                                                    setIsAddingProduct(true)
                                                  }}
                                                >
                                                  <Edit style={{ width: '14px', height: '14px' }} />
                                                </button>
                                                <button
                                                  className="btn-action-icon delete-record"
                                                  title="Delete Product"
                                                  onClick={() => {
                                                    if (window.confirm("Are you sure you want to delete this product?")) {
                                                      setProductsData(productsData.filter(item => item.id !== p.id))
                                                      setSubcategoriesData(subcategoriesData.map(sub => {
                                                        if (sub.id === sc.id) {
                                                          return { ...sub, productsCount: Math.max(0, toSafeNumber(sub.productsCount) - 1) }
                                                        }
                                                        return sub
                                                      }))
                                                      setCategoriesList(categoriesList.map(c => {
                                                        if (toSafeString(c.name) === toSafeString(viewedCategory.name)) {
                                                          return { ...c, productsCount: Math.max(0, toSafeNumber(c.productsCount) - 1) }
                                                        }
                                                        return c
                                                      }))
                                                      setViewedCategory(prev => ({ ...prev, productsCount: Math.max(0, toSafeNumber(prev.productsCount) - 1) }))
                                                    }
                                                  }}
                                                >
                                                  <Trash2 style={{ width: '14px', height: '14px' }} />
                                                </button>
                                              </div>
                                            </td>
                                          </tr>
                                        ))
                                      ) : (
                                        <tr>
                                          <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#94a3b8', fontSize: '12px' }}>No products found in this sub-category.</td>
                                        </tr>
                                      )}
                                    </tbody>
                                  </table>
                                </div>

                                {/* Expanded Products Table Footer & Pagination */}
                                {totalProdItems > 0 && (
                                  <TablePagination
                                    currentPage={prodPage}
                                    totalPages={totalProdPages}
                                    totalItems={totalProdItems}
                                    itemsPerPage={prodItemsPerPage}
                                    onPageChange={setProdPage}
                                    onItemsPerPageChange={(nextLimit) => {
                                      setProdItemsPerPage(nextLimit)
                                      setProdPage(1)
                                    }}
                                    compact
                                    style={{ borderTop: 'none', paddingTop: 0 }}
                                  />
                                )}

                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                      No sub-categories found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Sub-categories Table Footer & Pagination */}
          <TablePagination
            currentPage={subcatPage}
            totalPages={totalSubcatPages}
            totalItems={totalSubcatItems}
            itemsPerPage={subcatItemsPerPage}
            onPageChange={setSubcatPage}
            onItemsPerPageChange={(nextLimit) => {
              setSubcatItemsPerPage(nextLimit)
              setSubcatPage(1)
            }}
          />
        </div>

        {/* Associated Products Section */}
        <div className="dashboard-card-panel" style={{ marginTop: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #f1f3f4', paddingBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: 'var(--text-dark)' }}>
                Associated Products
              </h3>
              <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                All products assigned under {toSafeString(viewedCategory.name)} ({totalAssocItems} products)
              </p>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', fontWeight: '700', background: 'var(--primary-soft, #ede9fe)', color: 'var(--primary-dark, #6d28d9)', border: '1px solid var(--primary-light, #d8c2ff)', padding: '4px 12px', borderRadius: '12px' }}>
                {totalAssocItems} Products
              </span>
            </div>
          </div>

          {/* Filters Bar for Associated Products */}
          <div className="table-filter-bar" style={{ marginBottom: '20px' }}>
            <div className="table-search-wrapper" style={{ width: '280px' }}>
              <Search />
              <input
                type="text"
                placeholder="Search Associated Product..."
                value={associatedProdSearch}
                onChange={(e) => { setAssociatedProdSearch(e.target.value); setAssociatedProdPage(1); }}
              />
            </div>
            <div style={{ display: 'flex', gap: '12px' }}>
              <select className="status-select" value={associatedProdStatusFilter} onChange={(e) => { setAssociatedProdStatusFilter(e.target.value); setAssociatedProdPage(1); }}>
                <option value="all">Status: All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Associated Products Table */}
          <div className="admins-table-wrapper">
            <table className="admins-table">
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>Image</th>
                  <th>Product Name</th>
                  <th>SKU</th>
                  <th>Sub-Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {paginatedAssocProducts.length > 0 ? (
                  paginatedAssocProducts.map(p => (
                    <tr key={p.id}>
                      <td>
                        <img
                          src={p.image}
                          alt={toSafeString(p.name)}
                          style={{ width: '36px', height: '36px', borderRadius: '6px', objectFit: 'cover', cursor: 'pointer' }}
                          title="Click to view full screen"
                          onClick={() => setFullscreenImage({ url: p.image, title: toSafeString(p.name) })}
                          onError={(e) => { e.target.src = 'https://via.placeholder.com/36' }}
                        />
                      </td>
                      <td style={{ fontWeight: '700', color: '#1e293b' }}>
                        {toSafeString(p.name)}
                      </td>
                      <td style={{ fontSize: '12px', color: '#64748b' }}>
                        {toSafeString(p.sku)}
                      </td>
                      <td>
                        <span style={{ fontSize: '11px', background: '#f1f5f9', padding: '3px 8px', borderRadius: '4px', color: '#475569', fontWeight: '600' }}>
                          {toSafeString(p.subcatName, 'General')}
                        </span>
                      </td>
                      <td style={{ fontWeight: '600', color: '#0f172a' }}>
                        ₹{toSafeNumber(p.price).toLocaleString()}
                      </td>
                      <td>
                        <span style={{ fontWeight: '600', color: toSafeNumber(p.stock) > 0 ? '#10b981' : '#ef4444' }}>
                          {toSafeNumber(p.stock)} units
                        </span>
                      </td>
                      <td>
                        <span className={`admin-status-badge ${p.status === 'active' ? 'active' : 'inactive-orange'}`}>
                          {p.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: '#94a3b8' }}>
                      No associated products found for this category.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Associated Products Pagination */}
          {totalAssocItems > 0 && (
            <TablePagination
              currentPage={associatedProdPage}
              totalPages={totalAssocPages}
              totalItems={totalAssocItems}
              itemsPerPage={associatedProdItemsPerPage}
              onPageChange={setAssociatedProdPage}
              onItemsPerPageChange={(nextLimit) => {
                setAssociatedProdItemsPerPage(nextLimit)
                setAssociatedProdPage(1)
              }}
              itemLabel="Products"
            />
          )}
        </div>

        {selectedParentForModal && !isAddingSubcat && (
          <div className="modal-overlay" onClick={() => setSelectedParentForModal(null)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h3 className="modal-title">Subcategories under {toSafeString(selectedParentForModal.name)}</h3>
              <div className="modal-field">
                <label className="modal-label">Main Category</label>
                <input type="text" className="modal-input" value={toSafeString(viewedCategory.name)} disabled />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
                <button
                  type="button"
                  className="edit-profile-btn"
                  onClick={() => {
                    setSubcatError('')
                    setEditingSubcat(null)
                    setSubcatFormData({
                      name: '',
                      imagePreview: '',
                      isVisible: true,
                      parentCategoryId: String(selectedParentForModal._id || selectedParentForModal.id),
                      displayOrder: 0
                    })
                    setIsAddingSubcat(true)
                  }}
                >
                  <Plus style={{ width: '15px', height: '15px' }} />
                  Add Subcategory
                </button>
              </div>
              {subcatError && <div role="alert" style={{ color: '#b91c1c', fontSize: '13px', marginBottom: '12px' }}>{subcatError}</div>}
              <div className="admins-table-wrapper">
                <table className="admins-table">
                  <thead>
                    <tr>
                      <th>Subcategory</th>
                      <th>Display Order</th>
                      <th>Visibility</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subcategoriesData.filter(item =>
                      String(getReferenceId(item.parentCategoryId || item.parentCategory) || '') ===
                        String(getReferenceId(selectedParentForModal._id || selectedParentForModal.id) || '')
                    ).length ? subcategoriesData.filter(item =>
                      String(getReferenceId(item.parentCategoryId || item.parentCategory) || '') ===
                        String(getReferenceId(selectedParentForModal._id || selectedParentForModal.id) || '')
                    ).sort((a, b) => a.displayOrder - b.displayOrder).map(item => (
                      <tr key={item.id}>
                        <td>{toSafeString(item.name)}</td>
                        <td>{toSafeNumber(item.displayOrder)}</td>
                        <td>
                          <span
                            className={`admin-status-badge clickable ${item.status === 'active' ? 'active' : 'inactive-orange'}`}
                            onClick={() => handleToggleSubcatStatus(item.id)}
                          >
                            {item.status === 'active' ? 'Visible' : 'Hidden'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div className="action-icon-group">
                            <button type="button" className="btn-action-icon view-details" title="Edit subcategory" onClick={() => handleEditSubcategory(item)}>
                              <Edit style={{ width: '15px', height: '15px' }} />
                            </button>
                            <button type="button" className="btn-action-icon delete-record" title="Delete subcategory" onClick={() => handleDeleteSubcategory(item)}>
                              <Trash2 style={{ width: '15px', height: '15px' }} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )) : (
                      <tr><td colSpan="4" style={{ textAlign: 'center', padding: '22px', color: '#64748b' }}>No subcategories yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="modal-actions">
                <button type="button" className="modal-btn cancel-btn" onClick={() => setSelectedParentForModal(null)}>Close</button>
              </div>
            </div>
          </div>
        )}

        {/* Nested Add/Edit Parent Category or Subcategory modal */}
        {renderSubcatModal()}

        {/* Nested Add/Edit Product modal popup */}
        {isAddingProduct && (
          <div className="modal-overlay" onClick={() => setIsAddingProduct(false)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h3 className="modal-title">{editingProduct ? 'Edit Product' : 'Add Product'}</h3>
              <form onSubmit={handleProductSubmit}>
                <div className="modal-field">
                  <label className="modal-label">Parent Category</label>
                  <input type="text" className="modal-input" value={toSafeString(viewedCategory.name)} disabled />
                </div>
                <div className="modal-field">
                  <label className="modal-label">Parent Sub-Category</label>
                  <input type="text" className="modal-input" value={toSafeString(subcategoriesData.find(sc => sc.id === expandedSubcatId)?.name)} disabled />
                </div>
                <div className="modal-field">
                  <label className="modal-label">Product Name</label>
                  <input
                    type="text"
                    placeholder="Enter Product Name"
                    className="modal-input"
                    value={productFormData.name}
                    onChange={(e) => setProductFormData({ ...productFormData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="modal-field">
                  <label className="modal-label">Price (₹)</label>
                  <input
                    type="number"
                    placeholder="Enter Price"
                    className="modal-input"
                    value={productFormData.price}
                    onChange={(e) => setProductFormData({ ...productFormData, price: e.target.value })}
                    required
                  />
                </div>
                <div className="modal-field">
                  <label className="modal-label">Stock</label>
                  <input
                    type="number"
                    placeholder="Enter Stock Quantity"
                    className="modal-input"
                    value={productFormData.stock}
                    onChange={(e) => setProductFormData({ ...productFormData, stock: e.target.value })}
                    required
                  />
                </div>
                <div className="modal-field">
                  <label className="modal-label">Status</label>
                  <div
                    className={`status-toggle-container ${productFormData.isVisible ? 'active' : ''}`}
                    onClick={() => setProductFormData(prev => ({ ...prev, isVisible: !prev.isVisible }))}
                  >
                    <div className="status-toggle-pill">
                      <span className="status-toggle-text">{productFormData.isVisible ? 'Active' : 'Inactive'}</span>
                    </div>
                  </div>
                </div>
                <div className="modal-actions">
                  <button type="button" className="modal-btn cancel-btn" onClick={() => setIsAddingProduct(false)}>Cancel</button>
                  <button type="submit" className="modal-btn submit-btn">{editingProduct ? 'Save' : 'Add'}</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Fullscreen Lightbox & Toast Modal */}
        {renderFullscreenLightbox()}
        {renderToastNotification()}
      </div>
    )
  }

  // 2. RENDER ADD / EDIT CATEGORY FORM VIEW
  if (isAdding) {
    return (
      <div className="admin-form-panel">
        <div className="form-workspace-header">
          <button
            className="back-circle-btn"
            aria-label="Back to categories list"
            onClick={() => {
              setIsAdding(false)
              setEditingCategory(null)
            }}
          >
            <ArrowLeft style={{ width: '18px', height: '18px' }} />
          </button>
          <h2>{editingCategory ? 'Edit Category' : 'Add Category'}</h2>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Form Error Banner */}
          {formError && (
            <div style={{
              backgroundColor: '#ffebee',
              color: '#c62828',
              padding: '12px 16px',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '14px',
              border: '1px solid #ffcdd2'
            }}>
              <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
              <span>{toSafeString(formError)}</span>
            </div>
          )}

          {/* Card 1: Category Details */}
          <div className="form-section-card" style={{ margin: 0, padding: '24px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '700', marginBottom: '20px', borderBottom: '1px solid #f1f3f4', paddingBottom: '10px' }}>Category Details</h3>

            <div className="form-fields-grid" style={{ marginBottom: '20px' }}>
              <div className="form-field-item" style={{ gridColumn: 'span 2' }}>
                <label htmlFor="cat-name">Category Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  id="cat-name"
                  type="text"
                  placeholder="e.g. Electronics, Fashion, Mobiles"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-field-item">
                <label htmlFor="cat-display-order">Display Order</label>
                <input
                  id="cat-display-order"
                  type="number"
                  min="0"
                  step="1"
                  value={formData.displayOrder}
                  onChange={(e) => setFormData({ ...formData, displayOrder: e.target.value })}
                />
              </div>

              <div className="form-field-item" style={{ gridColumn: 'span 2' }}>
                <label htmlFor="cat-desc">Description</label>
                <textarea
                  id="cat-desc"
                  placeholder="Enter category description..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-light, #cfd8dc)',
                    fontSize: '14px',
                    fontFamily: 'inherit',
                    resize: 'vertical'
                  }}
                />
              </div>
            </div>

            {/* Category Image Uploader */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-dark)', marginBottom: '8px', display: 'block' }}>
                Category Image <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={handleImageChange}
              />

              {formData.imagePreview ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <img
                    src={formData.imagePreview}
                    alt="Preview"
                    onClick={handleImageClick}
                    title="Click to change image"
                    style={{ width: '150px', height: '100px', borderRadius: '12px', objectFit: 'cover', border: '1px solid #cfd8dc', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {formData.imageName && (
                      <span style={{ fontSize: '12px', color: '#607d8b' }}>{formData.imageName}</span>
                    )}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn-outline-purple"
                        style={{ padding: '8px 14px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                        onClick={handleImageClick}
                      >
                        <Upload style={{ width: '14px', height: '14px' }} />
                        Change Image
                      </button>
                      <button
                        type="button"
                        className="btn-cancel-red"
                        style={{ padding: '8px 14px', fontSize: '12px', cursor: 'pointer' }}
                        onClick={() => {
                          if (fileInputRef.current) fileInputRef.current.value = ''
                          setFormData(prev => ({ ...prev, imageFile: null, imagePreview: '', imageName: '' }))
                        }}
                      >
                        Remove Image
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className="image-upload-box"
                  style={{
                    height: '140px',
                    cursor: 'pointer',
                    ...(formError.toLowerCase().includes('image') ? { borderColor: '#ef4444' } : {}),
                  }}
                  onClick={handleImageClick}
                >
                  <Upload className="upload-icon-cloud" />
                  <span className="upload-primary-text" style={{ fontSize: '13px' }}>
                    Upload Category Image <span style={{ color: '#ef4444' }}>*</span>
                  </span>
                </div>
              )}
              {formError.toLowerCase().includes('image') && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#ef4444', marginTop: '6px', fontWeight: 500 }}>
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  Category image is required.
                </span>
              )}
            </div>

            {/* Visibility Slider toggle */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
              <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-dark)' }}>Visibility</span>
              <div
                className={`status-toggle-container ${formData.isVisible ? 'active' : ''}`}
                onClick={() => setFormData(prev => ({ ...prev, isVisible: !prev.isVisible }))}
              >
                <div className="status-toggle-pill">
                  <span className="status-toggle-text">
                    {formData.isVisible ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Form Action buttons */}
          <div className="form-actions-row" style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="btn-reset-white"
              disabled={formLoading}
              onClick={() => {
                setIsAdding(false)
                setEditingCategory(null)
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-save-green"
              disabled={formLoading}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', opacity: formLoading ? 0.7 : 1 }}
            >
              {formLoading && <Loader2 className="spinning-loader" style={{ width: '16px', height: '16px' }} />}
              {editingCategory ? 'Save Changes' : (formLoading ? 'Creating Category...' : 'Create Category')}
            </button>
          </div>

        </form>
      </div>
    )
  }

  // 3. DEFAULT LIST VIEW
  const stats = [
    { id: 'total-cats', label: 'Total Categories', value: summary?.totalCategories ?? '—', icon: LayoutGrid, background: '#ffecb3', color: '#3b82f6', filterVal: 'all' },
    { id: 'total-prods', label: 'Total Products', value: summary?.totalProducts ?? '—', icon: Package, background: '#b2dfdb', color: '#3b82f6', filterVal: 'products' },
    { id: 'active-cats', label: 'Active Categories', value: summary?.activeCategories ?? '—', icon: CheckSquare, background: '#c8e6c9', color: '#2ecc71', filterVal: 'active' },
    { id: 'inactive-cats', label: 'Inactive Categories', value: summary?.inactiveCategories ?? '—', icon: AlertTriangle, background: '#ffcdd2', color: '#f43f5e', filterVal: 'inactive' }
  ]

  return (
    <div className="category-management-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Success Notification Banner */}
      {successToast && (
        <div className="custom-toast-notification" style={{
          backgroundColor: '#e8f5e9',
          color: '#2e7d32',
          padding: '12px 16px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '14px',
          border: '1px solid #c8e6c9',
          boxShadow: '0 4px 12px rgba(46, 125, 50, 0.12)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 style={{ width: '18px', height: '18px', color: '#2e7d32' }} />
            <span><strong>Success:</strong> {toSafeString(successToast)}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessToast('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#2e7d32', padding: 0 }}
          >
            <X style={{ width: '16px', height: '16px' }} />
          </button>
        </div>
      )}

      {/* Title Header with Add Category and Refresh buttons */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', marginBottom: '4px' }}>Categories</h1>
          <p style={{ color: '#607d8b', fontSize: '13px' }}>
            Manage all Categories available on the platform.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn-reset-white"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 16px', borderRadius: '8px', fontSize: '13px', cursor: 'pointer' }}
            onClick={handleManualRefresh}
            disabled={loading}
            title="Refresh Categories"
          >
            <RefreshCw style={{ width: '15px', height: '15px', animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            <span>Refresh</span>
          </button>
          <button
            className="edit-profile-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}
            onClick={() => {
              setEditingCategory(null)
              handleResetForm()
              setIsAdding(true)
            }}
          >
            <Plus style={{ width: '16px', height: '16px' }} />
            Add New Category
          </button>
        </div>
      </div>

      {/* Error / Warning Notice */}
      {fetchError && (
        <div style={{
          backgroundColor: '#ffebee',
          color: '#c62828',
          padding: '12px 16px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '14px',
          border: '1px solid #ffcdd2',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
            <span><strong>Notice:</strong> {toSafeString(fetchError).includes('jwt expired') ? 'Login session expired (jwt expired). Showing fallback categories. Please log in again to sync live data.' : toSafeString(fetchError)}</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setFetchError(null)}
              style={{
                backgroundColor: '#fff',
                color: '#c62828',
                border: '1px solid #c62828',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={fetchCategories}
              style={{
                backgroundColor: '#c62828',
                color: '#fff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Stats Cards Row */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {stats.map((stat) => {
          const Icon = stat.icon
          const isActive = stat.filterVal === 'products' ? false : statusFilter === stat.filterVal
          return (
            <div
              key={stat.id}
              className={`stat-card clickable ${isActive ? 'active-filter' : ''}`}
              onClick={() => {
                if (stat.filterVal !== 'products') {
                  setStatusFilter(stat.filterVal)
                  setCategoryPage(1)
                }
              }}
              title={`Click to filter by ${stat.label}`}
            >
              <div className="stat-icon-wrapper">
                <Icon />
              </div>
              <div className="stat-label">{stat.label}</div>
              <div className="stat-value">
                {typeof stat.value === 'number' ? stat.value.toLocaleString() : toSafeString(stat.value, '—')}
              </div>
            </div>
          )
        })}
      </div>

      {/* Categories table card */}
      <div className="dashboard-card-panel">
        {/* Table Filters */}
        <div className="table-filter-bar">
          <div className="table-search-wrapper">
            <Search />
            <input
              type="text"
              placeholder="Search Category..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCategoryPage(1)
              }}
            />
          </div>

          <div>
            <select
              className="status-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCategoryPage(1)
              }}
            >
              <option value="all">Select Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedCategoryIds.size}
          itemLabel="category"
          pluralLabel="categories"
          loading={bulkCatDeleteLoading}
          onDeleteConfirm={handleBulkDeleteCategories}
          onClear={() => setSelectedCategoryIds(new Set())}
        />

        {/* Categories Table */}
        <div className="admins-table-wrapper">
          <table className="admins-table">
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all categories on this page"
                    checked={paginatedCategories.length > 0 && paginatedCategories.every(cat => selectedCategoryIds.has(String(cat.rawId || cat._id || cat.id)))}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setSelectedCategoryIds(prev => {
                        const next = new Set(prev)
                        paginatedCategories.forEach(cat => {
                          const key = String(cat.rawId || cat._id || cat.id || '')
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
                <th>Category Image</th>
                <th>Category Name</th>
                <th>Display Order</th>
                <th>Sub-categories</th>
                <th>Products</th>
                <th>Status</th>
                <th style={{ width: '150px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '48px', color: '#607d8b' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
                      <Loader2 className="spinning-loader" style={{ width: '32px', height: '32px', color: 'var(--primary-teal, #00897b)' }} />
                      <span style={{ fontSize: '14px', fontWeight: '500' }}>Fetching categories...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedCategories.length > 0 ? (
                paginatedCategories.map((cat, idx) => {
                  const catRowKey = String(cat.rawId || cat._id || cat.id || '')
                  return (
                  <tr key={cat.id || idx}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select ${toSafeString(cat.name) || 'category'}`}
                        checked={selectedCategoryIds.has(catRowKey)}
                        onChange={() => {
                          if (!catRowKey) return
                          setSelectedCategoryIds(prev => {
                            const next = new Set(prev)
                            if (next.has(catRowKey)) next.delete(catRowKey)
                            else next.add(catRowKey)
                            return next
                          })
                        }}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: '500', color: '#64748b' }}>
                      {cat.serialNumber ?? (catStartIndex + idx + 1)}
                    </td>
                    <td>
                      <img
                        src={cat.image || CATEGORY_FALLBACK_IMG}
                        alt={cat.name}
                        className="product-thumbnail-img"
                        style={{ cursor: cat.image ? 'pointer' : 'default' }}
                        title={cat.image ? 'Click to view full screen' : 'No category image'}
                        onClick={() => cat.image && setFullscreenImage({ url: toSafeString(cat.image), title: toSafeString(cat.name) })}
                        onError={handleFallbackImgError}
                      />
                    </td>
                    <td style={{ fontWeight: '700' }}>
                      <span
                        className="table-link-name"
                        onClick={() => handleViewCategory(cat)}
                      >
                        {toSafeString(cat.name)}
                      </span>
                    </td>
                    <td>{toSafeNumber(cat.displayOrder)}</td>
                    <td>{toSafeNumber(cat.subCategoryCount).toLocaleString()}</td>
                    <td>{toSafeNumber(cat.productCount).toLocaleString()}</td>
                    <td>
                      <span
                        className={`admin-status-badge clickable ${cat.status === 'active' ? 'active' : 'inactive-orange'}`}
                        onClick={() => !statusUpdatingId && handleToggleCategoryStatus(cat)}
                        title="Click to toggle status"
                        style={{
                          opacity: statusUpdatingId === (cat.rawId || cat.id) ? 0.6 : 1,
                          cursor: statusUpdatingId === (cat.rawId || cat.id) ? 'wait' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}
                      >
                        {statusUpdatingId === (cat.rawId || cat.id) && (
                          <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} />
                        )}
                        {cat.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-icon-group">
                        {/* Eye details view button */}
                        <button
                          className="btn-action-icon view-details"
                          title="View Category Details"
                          onClick={() => handleViewCategory(cat)}
                        >
                          <Eye style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Edit details form button */}
                        <button
                          className="btn-action-icon view-details"
                          title="Edit Category"
                          onClick={() => handleOpenEdit(cat)}
                        >
                          <Edit style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Delete category button */}
                        <button
                          className="btn-action-icon delete-record"
                          title="Delete Category"
                          onClick={() => setDeletingCategoryId(cat.id)}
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
                  <td colSpan="9" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                    No categories found matching criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Categories Table Footer & Pagination */}
        <TablePagination
          currentPage={categoryPage}
          totalPages={totalCatPages}
          totalItems={totalCatItems}
          itemsPerPage={categoryItemsPerPage}
          onPageChange={setCategoryPage}
          onItemsPerPageChange={(nextLimit) => {
            setCategoryItemsPerPage(nextLimit)
            setCategoryPage(1)
          }}
          loading={loading}
          extraText={selectedCategoryIds.size > 0 ? `${selectedCategoryIds.size} selected` : ''}
          style={{ borderTop: 'none', paddingTop: '16px' }}
        />
      </div>

      {/* Delete Confirmation Modal Overlay */}
      {deletingCategoryId && (
        <div
          className="modal-overlay"
          onClick={() => {
            if (!deleteLoading) {
              setDeleteError('')
              setDeletingCategoryId(null)
            }
          }}
        >
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">Delete Category</div>
            <div className="delete-modal-subtitle">Are you sure you want to delete this category? This action cannot be undone.</div>

            {deleteError && (
              <div style={{
                margin: '12px 0 6px',
                padding: '10px 14px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                borderRadius: '8px',
                color: '#dc2626',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                textAlign: 'left',
                lineHeight: '1.4'
              }}>
                <AlertCircle style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                <span>{toSafeString(deleteError)}</span>
              </div>
            )}

            <div className="delete-modal-buttons" style={{ marginTop: deleteError ? '14px' : '20px' }}>
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => {
                  setDeleteError('')
                  setDeletingCategoryId(null)
                }}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  opacity: deleteLoading ? 0.7 : 1,
                  cursor: deleteLoading ? 'not-allowed' : 'pointer'
                }}
              >
                {deleteLoading && <Loader2 style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                {deleteLoading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Screen Image Lightbox Modal */}
      {renderFullscreenLightbox()}

      {/* Floating Toast Notification */}
      {renderToastNotification()}
    </div>
  )
}

export default CategoryManagement
