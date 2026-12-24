import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  Search,
  ChevronDown,
  Plus,
  Eye,
  Edit,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'
import {
  getAllCommissions,
  getCommissionById,
  createCommission,
  updateCommission,
  deleteCommission,
  getAllCategories,
} from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './CommissionManagement.css'

/* ─────────────────────────────────────────
   Fallback Initial Commissions
───────────────────────────────────────── */
const FALLBACK_COMMISSIONS = [
  { _id: '1', id: 1, srNo: 1, category: 'Fashion', rate: '8%', vendors: 42, status: 'ACTIVE' },
  { _id: '2', id: 2, srNo: 2, category: 'Test Category one', rate: '10%', vendors: 0, status: 'ACTIVE' },
  { _id: '3', id: 3, srNo: 3, category: 'Test Accessories', rate: '5%', vendors: 0, status: 'INACTIVE' },
  { _id: '4', id: 4, srNo: 4, category: 'Mobile by kajal', rate: '12%', vendors: 1, status: 'INACTIVE' },
  { _id: '5', id: 5, srNo: 5, category: 'Furniture', rate: '12%', vendors: 3, status: 'ACTIVE' },
  { _id: '6', id: 6, srNo: 6, category: 'Electronics Items', rate: '7%', vendors: 1, status: 'ACTIVE' },
  { _id: '7', id: 7, srNo: 7, category: 'Mobiles', rate: '15%', vendors: 2, status: 'ACTIVE' },
]

export const SYSTEM_DEFAULT_CATEGORIES = [
  { _id: 'cat_fashion', id: 'cat_fashion', name: 'Fashion' },
  { _id: 'cat_test_category_one', id: 'cat_test_category_one', name: 'Test Category one' },
  { _id: 'cat_test_accessories', id: 'cat_test_accessories', name: 'Test Accessories' },
  { _id: 'cat_mobile_by_kajal', id: 'cat_mobile_by_kajal', name: 'Mobile by kajal' },
  { _id: 'cat_furniture', id: 'cat_furniture', name: 'Furniture' },
  { _id: 'cat_electronics_items', id: 'cat_electronics_items', name: 'Electronics Items' },
  { _id: 'cat_mobiles', id: 'cat_mobiles', name: 'Mobiles' },
]

// Safe string/error extractors so non-primitive API fields never trigger React Error #31 or string method TypeErrors
const toSafeString = (val, fallback = '') => {
  if (val === null || val === undefined) return fallback
  if (typeof val === 'string') return val
  if (typeof val === 'number' || typeof val === 'boolean') return String(val)
  if (typeof val === 'object') {
    const candidateKeys = ['name', 'categoryName', 'title', 'label', 'message', 'msg', 'error', 'slug', 'text', 'value', 'en']
    for (const key of candidateKeys) {
      if (val[key] !== undefined && val[key] !== null) {
        const nested = toSafeString(val[key], '')
        if (nested) return nested
      }
    }
    return fallback
  }
  return String(val)
}

const toSafeErrorMessage = (err, fallback = 'Something went wrong.') => {
  if (!err) return fallback
  if (typeof err === 'string') return err
  const respData = err?.response?.data
  const errList = Array.isArray(respData?.errors)
    ? respData.errors
    : (Array.isArray(respData?.data) ? respData.data : null)
  if (errList && errList.length > 0) {
    const details = errList.map((entry) => toSafeString(entry, '')).filter(Boolean)
    if (details.length > 0) return details.join(', ')
  }
  return toSafeString(respData?.message ?? respData?.error ?? err?.message, fallback)
}

const extractCommissionsList = (res) => {
  if (!res) return []
  if (Array.isArray(res)) return res.filter((item) => item && typeof item === 'object')
  const candidates = [
    res?.data?.commissions,
    res?.data?.data?.commissions,
    res?.commissions,
    res?.message?.commissions,
    res?.data?.items,
    res?.items,
    res?.data?.results,
    res?.results,
    res?.data?.data,
    res?.data,
    res?.message?.data,
    res?.message,
  ]
  const found = candidates.find(Array.isArray)
  return found ? found.filter((item) => item && typeof item === 'object') : []
}

const normalizeCategoryOptions = (list) => {
  if (!Array.isArray(list)) return []
  const out = []
  list.forEach((c, idx) => {
    if (!c) return
    if (typeof c === 'string') {
      const clean = c.trim()
      if (clean) out.push({ _id: `cat-${idx}`, id: `cat-${idx}`, name: clean })
      return
    }
    if (typeof c === 'object') {
      const name = toSafeString(c.name ?? c.categoryName ?? c.title, '').trim()
      if (name) {
        const idVal = toSafeString(c._id ?? c.id, `cat-${name.toLowerCase().replace(/\s+/g, '-')}`)
        out.push({ _id: idVal, id: idVal, name })
      }
    }
  })
  return out
}

function CommissionManagement() {
  const [commissionsList, setCommissionsList] = useState([])
  const [categoriesList, setCategoriesList] = useState(() => {
    try {
      const allSaved = localStorage.getItem('zyvora_all_categories')
      if (allSaved) {
        const parsed = normalizeCategoryOptions(JSON.parse(allSaved))
        if (parsed.length > 0) return parsed
      }
    } catch {}
    return SYSTEM_DEFAULT_CATEGORIES
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [isApiLoaded, setIsApiLoaded] = useState(false)
  const commFetchSeqRef = useRef(0)
  const viewFetchSeqRef = useRef(0)

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  // Pagination state from API
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [paginationInfo, setPaginationInfo] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  })

  // Views & Modals State
  const [viewedItem, setViewedItem] = useState(null)
  const [viewLoading, setViewLoading] = useState(false)
  const [viewError, setViewError] = useState(null)
  const [isAdding, setIsAdding] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [deletingItem, setDeletingItem] = useState(null)
  const [deletingLoading, setDeletingLoading] = useState(false)
  const [deleteError, setDeleteError] = useState(null)

  // Form submission states
  const [formSubmitting, setFormSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage(prev => (prev?.text === text ? null : prev))
    }, 4000)
  }

  // Reset accidental contaminated prices on mount
  useEffect(() => {
    try {
      localStorage.removeItem('commission_benchmark_price')
      const stored = JSON.parse(localStorage.getItem('commission_product_prices') || '{}')
      if (stored['electronic items'] === 5901) delete stored['electronic items']
      if (stored['fashion'] === 5901) delete stored['fashion']
      localStorage.setItem('commission_product_prices', JSON.stringify(stored))
    } catch {}
  }, [])

  // Form states
  const [formData, setFormData] = useState({
    categoryId: '',
    category: '',
    rate: '',
    productPrice: '1000',
    vendors: '0',
    status: 'ACTIVE',
  })

  // Helper to format raw commission record from API
  const formatCommissionItem = (item, index, pageOffset = 0) => {
    const safeItem = item && typeof item === 'object' ? item : {}
    const rawId = toSafeString(safeItem._id ?? safeItem.id, `comm-${index}`)
    const rawCategoryObj = typeof safeItem.category === 'object' && safeItem.category !== null
      ? safeItem.category
      : (typeof safeItem.categoryId === 'object' && safeItem.categoryId !== null ? safeItem.categoryId : null)
    const rawCategory = (
      toSafeString(rawCategoryObj?.name ?? rawCategoryObj?.categoryName ?? rawCategoryObj?.title, '').trim() ||
      toSafeString(safeItem.category, '').trim() ||
      toSafeString(safeItem.categoryName, '').trim() ||
      'General'
    )

    let rawRate = '0%'
    let numRate = 0
    if (safeItem.rate !== undefined && safeItem.rate !== null) {
      const rawRateVal = typeof safeItem.rate === 'object'
        ? (safeItem.rate.percentage ?? safeItem.rate.value ?? safeItem.rate.rate)
        : safeItem.rate
      numRate = typeof rawRateVal === 'number'
        ? rawRateVal
        : parseFloat(toSafeString(rawRateVal, '0').replace('%', ''))
      if (!Number.isFinite(numRate)) numRate = 0
      rawRate = `${numRate}%`
    }

    const rawVendors = Array.isArray(safeItem.vendors)
      ? safeItem.vendors.length
      : (Number.isFinite(Number(safeItem.vendors ?? safeItem.vendorCount))
          ? Number(safeItem.vendors ?? safeItem.vendorCount)
          : 0)

    const statusStr = toSafeString(safeItem.status, '').trim().toUpperCase()
    const rawStatus = statusStr
      ? (statusStr === 'INACTIVE' || statusStr === 'FALSE' ? 'INACTIVE' : 'ACTIVE')
      : (safeItem.isActive === false ? 'INACTIVE' : 'ACTIVE')

    const parsedProductPrice = Number(safeItem.productPrice ?? safeItem.price ?? 0)
    const productPrice = Number.isFinite(parsedProductPrice) ? parsedProductPrice : 0
    const parsedCommissionPrice = safeItem.commissionPrice !== undefined && safeItem.commissionPrice !== null
      ? Number(safeItem.commissionPrice)
      : ((productPrice * numRate) / 100)
    const commissionPrice = Number.isFinite(parsedCommissionPrice) ? parsedCommissionPrice : 0

    const resolvedCategoryId = typeof safeItem.categoryId === 'object' && safeItem.categoryId !== null
      ? toSafeString(safeItem.categoryId._id ?? safeItem.categoryId.id, '')
      : toSafeString(safeItem.categoryId, '')

    const resolvedSrNo = Number(safeItem.serialNumber)

    return {
      _id: safeItem._id ? toSafeString(safeItem._id, '') : (safeItem.id ? toSafeString(safeItem.id, '') : ''),
      id: rawId,
      srNo: Number.isFinite(resolvedSrNo) && resolvedSrNo > 0 ? resolvedSrNo : (pageOffset + index + 1),
      categoryId: resolvedCategoryId,
      category: rawCategory,
      rate: rawRate,
      rawRateNumber: numRate,
      productPrice,
      commissionPrice,
      vendors: rawVendors,
      status: rawStatus,
      createdAt: safeItem.createdAt,
      updatedAt: safeItem.updatedAt,
    }
  }

  // Fetch Categories for selection (synchronized with Category Management & Backend)
  const fetchCategories = useCallback(async () => {
    try {
      let apiCats = []
      try {
        const res = await getAllCategories({ page: 1, limit: 1000 })
        if (res?.message && typeof res.message === 'object') {
          if (Array.isArray(res.message.categories)) apiCats = res.message.categories
          else if (Array.isArray(res.message.data)) apiCats = res.message.data
          else if (Array.isArray(res.message)) apiCats = res.message
        }
        if (apiCats.length === 0 && res?.data && typeof res.data === 'object') {
          if (Array.isArray(res.data.categories)) apiCats = res.data.categories
          else if (Array.isArray(res.data.data)) apiCats = res.data.data
          else if (Array.isArray(res.data)) apiCats = res.data
        }
        if (apiCats.length === 0) {
          if (Array.isArray(res?.categories)) apiCats = res.categories
          else if (Array.isArray(res?.data)) apiCats = res.data
          else if (Array.isArray(res)) apiCats = res
        }
      } catch (apiErr) {
        console.warn('API fetch categories warning for commission management:', apiErr?.message)
      }

      const mergedMap = new Map()

      if (apiCats.length > 0) {
        apiCats.forEach(c => {
          if (!c || typeof c !== 'object') return
          const name = toSafeString(c.name ?? c.categoryName ?? c.title, '').trim()
          if (name) {
            const catIdVal = toSafeString(c._id ?? c.id, `cat-${name.toLowerCase().replace(/\s+/g, '-')}`)
            mergedMap.set(name.toLowerCase(), {
              _id: catIdVal,
              id: catIdVal,
              name
            })
          }
        })
      } else {
        SYSTEM_DEFAULT_CATEGORIES.forEach(c => {
          const name = (c.name || '').trim()
          if (name) {
            mergedMap.set(name.toLowerCase(), {
              _id: c._id || c.id,
              id: c.id || c._id,
              name
            })
          }
        })
      }

      const finalCategories = Array.from(mergedMap.values())
      setCategoriesList(finalCategories)
    } catch (err) {
      console.warn('Could not fetch categories for commission management:', err)
      setCategoriesList(SYSTEM_DEFAULT_CATEGORIES)
    }
  }, [])

  // Fetch Commissions from API: GET /api/super-admin/commissions
  const fetchCommissions = useCallback(async () => {
    const seq = ++commFetchSeqRef.current
    try {
      setLoading(true)
      setError(null)

      const params = {}
      if (currentPage) params.page = currentPage
      if (itemsPerPage) params.limit = itemsPerPage
      if (searchQuery.trim()) params.search = searchQuery.trim()
      if (statusFilter && (statusFilter === 'ACTIVE' || statusFilter === 'INACTIVE')) {
        params.status = statusFilter
      }

      const res = await getAllCommissions(params)
      if (seq !== commFetchSeqRef.current) return

      if (res && res.success === false) {
        throw new Error(toSafeString(res.message, 'Failed to fetch commissions.'))
      }

      const rawList = extractCommissionsList(res)
      const pageOffset = (currentPage - 1) * itemsPerPage
      const formatted = rawList.map((item, idx) => formatCommissionItem(item, idx, pageOffset))
      setCommissionsList(formatted)

      const paginationObj =
        res?.pagination ||
        res?.data?.pagination ||
        res?.data?.data?.pagination ||
        res?.meta ||
        res?.data?.meta ||
        null
      const limitVal = Number(paginationObj?.limit ?? paginationObj?.perPage) || itemsPerPage
      const serverPaginated = Boolean(paginationObj && typeof paginationObj === 'object' && formatted.length <= limitVal)
      setIsApiLoaded(serverPaginated)

      const rawTotal = paginationObj?.total ?? paginationObj?.totalCommissions ?? paginationObj?.totalItems ?? paginationObj?.totalCount
      const totalCalculated = rawTotal !== undefined && rawTotal !== null && Number.isFinite(Number(rawTotal))
        ? Number(rawTotal)
        : formatted.length
      const totalPagesVal = Number(paginationObj?.totalPages ?? paginationObj?.pages) || Math.max(1, Math.ceil(totalCalculated / limitVal))

      setPaginationInfo({
        total: totalCalculated,
        page: Number(paginationObj?.page || paginationObj?.currentPage) || currentPage,
        limit: limitVal,
        totalPages: totalPagesVal,
        hasNextPage: paginationObj?.hasNextPage !== undefined ? !!paginationObj.hasNextPage : currentPage < totalPagesVal,
        hasPreviousPage: paginationObj?.hasPreviousPage !== undefined ? !!paginationObj.hasPreviousPage : currentPage > 1,
      })
    } catch (err) {
      if (seq !== commFetchSeqRef.current) return
      console.error('Failed to fetch commissions:', err)
      const errorMsg = toSafeErrorMessage(err, 'Failed to fetch commissions.')
      setError(errorMsg)
      setCommissionsList([])
      setIsApiLoaded(false)
    } finally {
      if (seq === commFetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [currentPage, itemsPerPage, searchQuery, statusFilter])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter])

  // Clear selection when navigating pages
  useEffect(() => {
    setSelectedCommissionIds(new Set())
  }, [currentPage])

  useEffect(() => {
    fetchCommissions()
    fetchCategories()

    // Listen for category updates from CategoryManagement or other tabs
    const handleCategoryUpdate = () => {
      fetchCategories()
    }
    window.addEventListener('zyvora_categories_updated', handleCategoryUpdate)
    window.addEventListener('storage', handleCategoryUpdate)
    return () => {
      window.removeEventListener('zyvora_categories_updated', handleCategoryUpdate)
      window.removeEventListener('storage', handleCategoryUpdate)
    }
  }, [fetchCommissions, fetchCategories])

  // Open modal triggers
  const handleOpenView = async (item) => {
    if (!item || typeof item !== 'object') return
    const seq = ++viewFetchSeqRef.current
    setViewedItem(item)
    setViewError(null)

    const id = toSafeString(item._id || item.id, '').trim()
    if (id && !id.startsWith('temp-')) {
      try {
        setViewLoading(true)
        const res = await getCommissionById(id)
        if (seq !== viewFetchSeqRef.current) return
        const detail =
          res?.data?.commission ||
          res?.commission ||
          res?.data?.data ||
          (res?.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : null) ||
          (res && typeof res === 'object' && (res._id || res.id) ? res : null)
        if (detail && typeof detail === 'object') {
          const formatted = formatCommissionItem(detail, item.srNo ? item.srNo - 1 : 0, 0)
          setViewedItem(formatted)
        }
      } catch (err) {
        if (seq !== viewFetchSeqRef.current) return
        console.error('Failed to fetch commission by ID:', err)
        const errorMsg = toSafeErrorMessage(err, 'Failed to fetch full commission details.')
        setViewError(errorMsg)
      } finally {
        if (seq === viewFetchSeqRef.current) {
          setViewLoading(false)
        }
      }
    }
  }

  const handleOpenAdd = () => {
    fetchCategories()
    setFormError(null)
    setFormData({
      categoryId: '',
      category: '',
      rate: '',
      productPrice: '1000',
      vendors: '0',
      status: 'ACTIVE',
    })
    setIsAdding(true)
  }

  const handleOpenEdit = (item) => {
    if (!item || typeof item !== 'object') return
    setFormError(null)
    setEditingItem(item)

    const safeCatName = toSafeString(item.category, '')
    let foundCatId = toSafeString(item.categoryId, '')
    if (!foundCatId && safeCatName) {
      const match = categoriesList.find(c => toSafeString(c?.name, '').toLowerCase() === safeCatName.toLowerCase())
      if (match) foundCatId = toSafeString(match._id || match.id, '')
    }

    setFormData({
      categoryId: foundCatId || safeCatName || '',
      category: safeCatName,
      rate: toSafeString(item.rate, '0').replace('%', ''),
      productPrice: String(item.productPrice ?? 1000),
      vendors: item.vendors !== undefined ? String(item.vendors) : '0',
      status: toSafeString(item.status, 'ACTIVE').toUpperCase() === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
    })
  }

  // Submit operations (Create Commission: POST /api/super-admin/commissions)
  const handleAddSubmit = async (e) => {
    e.preventDefault()
    setFormError(null)

    // Determine categoryId and category name
    let catId = formData.categoryId
    let catName = formData.category

    if (!catName && catId) {
      const match = categoriesList.find(c => String(c._id || c.id) === String(catId))
      if (match) catName = match.name || match.title
    } else if (!catId && catName) {
      const match = categoriesList.find(c => (c.name || '').toLowerCase() === catName.toLowerCase())
      if (match) catId = match._id || match.id
    }

    if (!catName && !catId) {
      setFormError('Please select a category from the dropdown.')
      return
    }

    if (!catName && catId) catName = catId
    if (!catId && catName) catId = `cat-${catName.toLowerCase().replace(/\s+/g, '-')}`

    const cleanRate = parseFloat(String(formData.rate).replace('%', ''))
    if (isNaN(cleanRate) || cleanRate < 0) {
      setFormError('Please enter a valid rate percentage.')
      return
    }

    try {
      setFormSubmitting(true)
      const cleanProductPrice = parseFloat(formData.productPrice) || 0
      const res = await createCommission({
        categoryId: catId,
        category: catName,
        rate: cleanRate,
        ...(cleanProductPrice > 0 ? { productPrice: cleanProductPrice } : {}),
        status: formData.status || 'ACTIVE',
      })
      showToast(toSafeString(res?.message, `Commission for "${catName}" added successfully.`), 'success')
      setIsAdding(false)
      await fetchCommissions()
    } catch (err) {
      console.error('Failed to create commission:', err)
      const errorMsg = toSafeErrorMessage(err, 'Failed to create commission.')
      setFormError(errorMsg)
      showToast(errorMsg, 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  // Submit operations (Update Commission: PUT /api/super-admin/commissions/:id)
  const handleEditSubmit = async (e) => {
    e.preventDefault()
    setFormError(null)

    const commissionId = editingItem?._id || editingItem?.id

    let catId = formData.categoryId
    let catName = formData.category

    if (!catName && catId) {
      const match = categoriesList.find(c => String(c._id || c.id) === String(catId))
      if (match) catName = match.name || match.title
    } else if (!catId && catName) {
      const match = categoriesList.find(c => (c.name || '').toLowerCase() === catName.toLowerCase())
      if (match) catId = match._id || match.id
    }

    if (!catName && !catId) {
      setFormError('Please select a category from the dropdown.')
      return
    }

    if (!catName && catId) catName = catId
    if (!catId && catName) catId = `cat-${catName.toLowerCase().replace(/\s+/g, '-')}`

    const cleanRate = parseFloat(String(formData.rate).replace('%', ''))
    if (isNaN(cleanRate) || cleanRate < 0) {
      setFormError('Please enter a valid rate percentage.')
      return
    }

    try {
      setFormSubmitting(true)
      const cleanProductPrice = parseFloat(formData.productPrice) || 0
      const res = await updateCommission(commissionId, {
        categoryId: catId,
        category: catName,
        rate: cleanRate,
        ...(cleanProductPrice > 0 ? { productPrice: cleanProductPrice } : {}),
        status: formData.status || 'ACTIVE',
      })
      showToast(toSafeString(res?.message, 'Commission updated successfully.'), 'success')
      setEditingItem(null)
      await fetchCommissions()
    } catch (err) {
      console.error('Failed to update commission:', err)
      const errorMsg = toSafeErrorMessage(err, 'Failed to update commission.')
      setFormError(errorMsg)
      showToast(errorMsg, 'error')
    } finally {
      setFormSubmitting(false)
    }
  }

  const [selectedCommissionIds, setSelectedCommissionIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  // Delete operation (DELETE /api/super-admin/commissions/:id)
  const handleConfirmDelete = async () => {
    if (!deletingItem) return
    setDeleteError(null)

    const id = deletingItem._id || deletingItem.id

    if (id && !String(id).startsWith('temp-')) {
      try {
        setDeletingLoading(true)
        const res = await deleteCommission(id)
        console.log('Delete commission response:', res)

        try {
          const storedCustom = JSON.parse(localStorage.getItem('custom_commissions_list') || '[]')
          const updatedCustom = storedCustom.filter(c => String(c._id || c.id) !== String(id))
          localStorage.setItem('custom_commissions_list', JSON.stringify(updatedCustom))
        } catch {}

        showToast(toSafeString(res?.message, 'Commission deleted successfully.'), 'success')
        setDeletingItem(null)
        fetchCommissions()
      } catch (err) {
        console.error('Failed to delete commission:', err)
        const errorMsg = toSafeErrorMessage(err, 'Failed to delete commission.')
        setDeleteError(errorMsg)
      } finally {
        setDeletingLoading(false)
      }
    } else {
      try {
        const storedCustom = JSON.parse(localStorage.getItem('custom_commissions_list') || '[]')
        const updatedCustom = storedCustom.filter(c => String(c._id || c.id) !== String(id))
        localStorage.setItem('custom_commissions_list', JSON.stringify(updatedCustom))
      } catch {}

      setCommissionsList(
        commissionsList.filter((item) =>
          item._id ? item._id !== deletingItem._id : item.id !== deletingItem.id
        )
      )
      setDeletingItem(null)
      showToast('Commission deleted successfully.', 'success')
    }
  }

  const handleBulkDeleteCommissions = async () => {
    const ids = Array.from(selectedCommissionIds)
    if (!ids.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      const deletedSet = new Set()
      for (const id of ids) {
        if (String(id).startsWith('temp-')) {
          deletedSet.add(String(id))
          successCount++
          continue
        }
        try {
          await deleteCommission(id)
          deletedSet.add(String(id))
          successCount++
        } catch {
          failCount++
        }
      }
      if (deletedSet.size > 0) {
        try {
          const storedCustom = JSON.parse(localStorage.getItem('custom_commissions_list') || '[]')
          localStorage.setItem(
            'custom_commissions_list',
            JSON.stringify(storedCustom.filter(c => !deletedSet.has(String(c._id || c.id))))
          )
        } catch {}
        setCommissionsList(prev => prev.filter(item => !deletedSet.has(String(item._id || item.id))))
        setSelectedCommissionIds(new Set())
        fetchCommissions()
      }
      if (successCount > 0) {
        showToast(`${successCount} commission${successCount === 1 ? '' : 's'} deleted successfully.`, 'success')
      }
      if (failCount > 0) {
        showToast(`${failCount} commission${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  // Filtering (Search query & status if filtering client-side)
  const filteredList = commissionsList.filter((item) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      toSafeString(item?.category, '').toLowerCase().includes(q) ||
      toSafeString(item?.rate, '').toLowerCase().includes(q)

    const matchesStatus =
      !statusFilter ||
      toSafeString(item?.status, '').toUpperCase() === statusFilter.toUpperCase()

    return matchesSearch && matchesStatus
  })

  // Pagination calculation
  const totalItems = isApiLoaded ? (paginationInfo.total || filteredList.length) : filteredList.length
  const totalPages = isApiLoaded
    ? (paginationInfo.totalPages || Math.ceil(totalItems / itemsPerPage) || 1)
    : (Math.ceil(filteredList.length / itemsPerPage) || 1)
  const startIndex = (currentPage - 1) * itemsPerPage

  // Backend already handles pagination & search when API paginated cleanly
  const displayList = isApiLoaded
    ? filteredList
    : filteredList.slice(startIndex, startIndex + itemsPerPage)

  const formatDate = (dateStr) => {
    const safeDate = toSafeString(dateStr, '').trim()
    if (!safeDate) return 'N/A'
    try {
      const d = new Date(safeDate)
      if (Number.isNaN(d.getTime())) return safeDate
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    } catch {
      return safeDate || 'N/A'
    }
  }

  return (
    <div className="commission-management-view">
      {/* Title Header */}
      <div className="commission-title-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>Commission Management</h1>
            <p>Manage category commission rates and vendor percentages</p>
          </div>
          <button
            className="commission-refresh-btn"
            onClick={() => fetchCommissions()}
            title="Refresh Commission Data"
            disabled={loading}
          >
            <RotateCw className={loading ? 'spin-icon' : ''} style={{ width: '16px', height: '16px' }} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error Banner if API call failed */}
      {error && (
        <div className="commission-error-banner">
          <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <strong>API Notice:</strong> {error}
          </div>
          <button className="commission-retry-btn" onClick={() => fetchCommissions()}>
            Retry
          </button>
        </div>
      )}

      {/* Main card container */}
      <div className="dashboard-card-panel commission-main-card">
        {/* Table Filters Row */}
        <div className="table-filter-bar commission-filters-bar">
          <div className="table-search-wrapper" style={{ width: '280px' }}>
            <Search />
            <input
              type="text"
              placeholder="Search category or rate..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>

          <div className="filter-actions-right">
            <div className="orders-select-wrapper">
              <select
                className="status-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
              <ChevronDown className="select-chevron" />
            </div>

            <button className="add-commission-green-btn" onClick={handleOpenAdd}>
              <Plus style={{ width: '16px', height: '16px' }} />
              Add Commission
            </button>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedCommissionIds.size}
          itemLabel="commission"
          pluralLabel="commissions"
          loading={bulkDeleteLoading}
          onDeleteConfirm={handleBulkDeleteCommissions}
          onClear={() => setSelectedCommissionIds(new Set())}
        />

        {/* Table wrapper */}
        <div className="admins-table-wrapper commission-table-wrapper">
          <table className="admins-table commission-table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all commissions on this page"
                    checked={displayList.length > 0 && displayList.every(item => selectedCommissionIds.has(String(item._id || item.id)))}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setSelectedCommissionIds(prev => {
                        const next = new Set(prev)
                        displayList.forEach(item => {
                          const key = String(item._id || item.id || '')
                          if (!key) return
                          if (checked) next.add(key)
                          else next.delete(key)
                        })
                        return next
                      })
                    }}
                  />
                </th>
                <th className="col-sr">Sr.No.</th>
                <th className="col-category">Category</th>
                <th className="col-rate">Rate</th>
                <th className="col-price">Product Price</th>
                <th className="col-commission">Commission Price</th>
                <th className="col-vendors">Vendors</th>
                <th className="col-status">Status</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '48px 24px' }}>
                    <div className="commission-loading-state">
                      <RotateCw className="spin-icon" style={{ width: '24px', height: '24px', color: 'var(--primary-color, #8b5cf6)' }} />
                      <span>Loading live commission data...</span>
                    </div>
                  </td>
                </tr>
              ) : displayList.length > 0 ? (
                displayList.map((item, idx) => {
                  const isActive = toSafeString(item.status, '').toUpperCase() === 'ACTIVE'
                  const rawProdPrice = Number(item.productPrice)
                  const itemProdPrice = Number.isFinite(rawProdPrice) && rawProdPrice > 0 ? rawProdPrice : 1000
                  const rawRateNum = item.rawRateNumber !== undefined
                    ? Number(item.rawRateNumber)
                    : parseFloat(toSafeString(item.rate, '0').replace('%', ''))
                  const itemRateNum = Number.isFinite(rawRateNum) ? rawRateNum : 0
                  const rawCommPrice = item.commissionPrice !== undefined ? Number(item.commissionPrice) : NaN
                  const calculatedCommPrice = Number.isFinite(rawCommPrice) ? rawCommPrice : (itemProdPrice * itemRateNum) / 100

                  const commRowKey = toSafeString(item._id || item.id, '')

                  return (
                    <tr key={item._id || item.id || idx}>
                      <td className="col-check">
                        <input
                          type="checkbox"
                          className="table-bulk-checkbox"
                          aria-label={`Select ${item.category || 'commission'}`}
                          checked={selectedCommissionIds.has(commRowKey)}
                          onChange={() => {
                            if (!commRowKey) return
                            setSelectedCommissionIds(prev => {
                              const next = new Set(prev)
                              if (next.has(commRowKey)) next.delete(commRowKey)
                              else next.add(commRowKey)
                              return next
                            })
                          }}
                        />
                      </td>
                      <td className="col-sr" style={{ fontWeight: '500' }}>{toSafeString(item.srNo, String(idx + 1))}</td>
                      <td className="col-category" style={{ fontWeight: '600', color: 'var(--text-dark)' }}>{toSafeString(item.category, 'General')}</td>
                      <td className="col-rate" style={{ fontWeight: '600', color: 'var(--primary-dark, #6d28d9)' }}>{toSafeString(item.rate, '0%')}</td>
                      <td className="col-price" style={{ fontWeight: '600', color: '#334155' }}>
                        ₹{itemProdPrice.toLocaleString('en-IN')}
                      </td>
                      <td className="col-commission">
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            backgroundColor: 'var(--primary-soft, #ede9fe)',
                            color: 'var(--primary-dark, #6d28d9)',
                            fontWeight: '700',
                            fontSize: '13px',
                            border: '1px solid var(--primary-light, #d8c2ff)'
                          }}>
                            ₹{Number(calculatedCommPrice).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          <span style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            ({item.rate} of ₹{itemProdPrice.toLocaleString('en-IN')})
                          </span>
                        </div>
                      </td>
                      <td className="col-vendors" style={{ fontWeight: '500' }}>{item.vendors}</td>
                      <td className="col-status">
                        <span className={`commission-status-badge ${isActive ? 'active' : 'inactive'}`}>
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="col-actions">
                        <div className="commission-actions-row">
                          <button
                            className="commission-action-btn view"
                            onClick={() => handleOpenView(item)}
                            title="View Commission Details"
                            aria-label="View Commission"
                          >
                            <Eye style={{ width: '16px', height: '16px', color: 'var(--primary-color, #8b5cf6)' }} />
                          </button>
                          <button
                            className="commission-action-btn edit"
                            onClick={() => handleOpenEdit(item)}
                            title="Edit Commission"
                            aria-label="Edit Commission"
                          >
                            <Edit style={{ width: '16px', height: '16px', color: 'var(--primary-color, #8b5cf6)' }} />
                          </button>
                          <button
                            className="commission-action-btn delete"
                            onClick={() => setDeletingItem(item)}
                            title="Delete Commission"
                            aria-label="Delete Commission"
                          >
                            <Trash2 style={{ width: '16px', height: '16px', color: '#f44336' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '40px 24px', color: '#90a4ae' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <AlertCircle style={{ width: '28px', height: '28px', color: '#b0bec5' }} />
                      <span style={{ fontSize: '14px', fontWeight: '600' }}>No commission records found.</span>
                      <span style={{ fontSize: '12px' }}>Try adjusting your search query or status filter.</span>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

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
          loading={loading}
          extraText={selectedCommissionIds.size > 0 ? `${selectedCommissionIds.size} selected` : ''}
        />
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className={`commission-toast ${toastMessage.type === 'error' ? 'error' : ''}`}>
          {toastMessage.type === 'error' ? (
            <AlertCircle style={{ width: '18px', height: '18px' }} />
          ) : (
            <CheckCircle2 style={{ width: '18px', height: '18px' }} />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Add / Edit Form Modal Box Overlay */}
      {(isAdding || editingItem) && (
        <div className="modal-overlay" onClick={() => { setIsAdding(false); setEditingItem(null); }}>
          <div className="commission-form-modal-box" onClick={(e) => e.stopPropagation()}>
            {/* Modal Header */}
            <div className="commission-modal-header">
              <h2>{isAdding ? 'Add Commission' : 'Edit Commission'}</h2>
              <button
                className="commission-modal-close"
                onClick={() => { setIsAdding(false); setEditingItem(null); }}
              >
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>

            <form onSubmit={isAdding ? handleAddSubmit : handleEditSubmit} className="commission-modal-form">
              {formError && (
                <div className="commission-form-error">
                  <AlertCircle style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                  <span>{formError}</span>
                </div>
              )}

              <div className="commission-modal-field">
                <label>Category <span style={{ color: '#e53935' }}>*</span></label>
                <select
                  className="commission-modal-select"
                  onFocus={fetchCategories}
                  value={
                    categoriesList.some(c => (c?._id && String(c._id) === String(formData.categoryId)) || (c?.id && String(c.id) === String(formData.categoryId)))
                      ? formData.categoryId
                      : (categoriesList.some(c => toSafeString(c?.name, '').toLowerCase() === toSafeString(formData.category, '').toLowerCase())
                          ? toSafeString(categoriesList.find(c => toSafeString(c?.name, '').toLowerCase() === toSafeString(formData.category, '').toLowerCase())?._id, formData.category)
                          : (formData.category ? '__custom__' : ''))
                  }
                  onChange={(e) => {
                    const selectedVal = e.target.value
                    if (selectedVal === '__custom__') {
                      setFormData({
                        ...formData,
                        categoryId: '',
                        category: ''
                      })
                      return
                    }
                    const selectedCat = categoriesList.find(c =>
                      (c?._id && String(c._id) === String(selectedVal)) ||
                      (c?.id && String(c.id) === String(selectedVal)) ||
                      (toSafeString(c?.name ?? c?.title, '').toLowerCase() === selectedVal.toLowerCase())
                    )
                    setFormData({
                      ...formData,
                      categoryId: selectedCat ? toSafeString(selectedCat._id ?? selectedCat.id, selectedVal) : selectedVal,
                      category: selectedCat ? toSafeString(selectedCat.name ?? selectedCat.title, selectedVal) : selectedVal
                    })
                  }}
                  required
                >
                  <option value="">-- Select Category --</option>
                  {categoriesList.map((cat, cIdx) => {
                    const catName = toSafeString(cat?.name ?? cat?.title, 'Category')
                    const catVal = toSafeString(cat?._id ?? cat?.id, catName || `cat-${cIdx}`)
                    return (
                      <option key={catVal} value={catVal}>
                        {catName}
                      </option>
                    )
                  })}
                  <option value="__custom__">+ Enter Other / Custom Category...</option>
                </select>

                {/* Show custom category input if user selects "+ Enter Other / Custom Category..." */}
                {(!categoriesList.some(c => (c?._id && String(c._id) === String(formData.categoryId)) || (toSafeString(c?.name, '').toLowerCase() === toSafeString(formData.category, '').toLowerCase())) && formData.category !== undefined && formData.categoryId === '') && (
                  <input
                    type="text"
                    style={{ marginTop: '8px' }}
                    placeholder="Enter Custom Category Name (e.g. Handmade Crafts)"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value, categoryId: `cat-${e.target.value.toLowerCase().replace(/\s+/g, '-')}` })}
                    required
                  />
                )}
              </div>

              <div className="commission-modal-row">
                <div className="commission-modal-field flex-1">
                  <label>Rate (%) <span style={{ color: '#e53935' }}>*</span></label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    placeholder="e.g. 10"
                    value={formData.rate}
                    onChange={(e) => setFormData({ ...formData, rate: e.target.value })}
                    required
                  />
                </div>

                <div className="commission-modal-field flex-1">
                  <label>Product Price (₹) <span style={{ color: '#64748b', fontSize: '11px' }}>(Base Price)</span></label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="e.g. 1000"
                    value={formData.productPrice}
                    onChange={(e) => setFormData({ ...formData, productPrice: e.target.value })}
                  />
                </div>

                <div className="commission-modal-field flex-1">
                  <label>Vendors Count</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Enter No. Of Vendors"
                    value={formData.vendors}
                    onChange={(e) => setFormData({ ...formData, vendors: e.target.value })}
                    disabled={isAdding}
                    title={isAdding ? 'Vendors count is dynamically calculated by backend' : ''}
                  />
                </div>
              </div>

              {/* Live Calculation Preview Card */}
              <div style={{
                margin: '10px 0 16px 0',
                padding: '12px 16px',
                background: 'var(--primary-soft, #ede9fe)',
                border: '1px solid var(--primary-light, #d8c2ff)',
                borderRadius: '10px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--primary-dark, #6d28d9)', fontWeight: '700', textTransform: 'uppercase' }}>
                    Calculated Commission Price
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '2px' }}>
                    {formData.rate || 0}% of ₹{Number(formData.productPrice || 1000).toLocaleString('en-IN')} product price
                  </div>
                </div>
                <div style={{ fontSize: '18px', fontWeight: '800', color: 'var(--primary-hover, #7c3aed)' }}>
                  ₹{(((Number(formData.productPrice || 1000)) * (parseFloat(formData.rate) || 0)) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>

              {/* Status Switch Toggle */}
              <div className="commission-modal-field status-toggle-row">
                <label className="toggle-label-text">
                  Status: <strong>{formData.status === 'ACTIVE' ? 'Active' : 'Inactive'}</strong>
                </label>
                <label className="premium-toggle-switch">
                  <input
                    type="checkbox"
                    checked={formData.status === 'ACTIVE'}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        status: e.target.checked ? 'ACTIVE' : 'INACTIVE',
                      })
                    }
                  />
                  <span className="premium-toggle-slider"></span>
                </label>
              </div>

              {/* Action Buttons Cancel / Submit or Save */}
              <div className="commission-modal-buttons">
                <button
                  type="button"
                  className="commission-btn-cancel"
                  onClick={() => { setIsAdding(false); setEditingItem(null); }}
                  disabled={formSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="commission-btn-submit"
                  disabled={formSubmitting}
                  style={{
                    opacity: formSubmitting ? 0.7 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  {formSubmitting ? (
                    <>
                      <RotateCw className="spin-icon" style={{ width: '14px', height: '14px' }} />
                      <span>Saving...</span>
                    </>
                  ) : (
                    isAdding ? 'Add Commission' : 'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Detail Modal Overlay */}
      {viewedItem && (
        <div className="modal-overlay" onClick={() => setViewedItem(null)}>
          <div className="commission-view-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="commission-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2>View Commission Details</h2>
                {viewLoading && (
                  <RotateCw className="spin-icon" style={{ width: '16px', height: '16px', color: 'var(--primary-color, #8b5cf6)' }} />
                )}
              </div>
              <button className="commission-modal-close" onClick={() => setViewedItem(null)}>
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>

            {viewError && (
              <div style={{ padding: '8px 24px', backgroundColor: '#fff3e0', color: '#e65100', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle style={{ width: '14px', height: '14px' }} />
                <span>{viewError}</span>
              </div>
            )}

            <div className="commission-view-content">
              <div className="commission-view-details">
                {Boolean(toSafeString(viewedItem._id)) && (
                  <div className="commission-view-row">
                    <span className="view-label">ID</span>
                    <span className="view-value" style={{ fontFamily: 'monospace', fontSize: '12px', color: '#546e7a' }}>
                      {toSafeString(viewedItem._id)}
                    </span>
                  </div>
                )}
                <div className="commission-view-row">
                  <span className="view-label">Category</span>
                  <span className="view-value" style={{ fontWeight: '700' }}>{toSafeString(viewedItem.category, 'General')}</span>
                </div>
                {Boolean(toSafeString(viewedItem.categoryId)) && (
                  <div className="commission-view-row">
                    <span className="view-label">Category ID</span>
                    <span className="view-value" style={{ fontFamily: 'monospace', fontSize: '12px', color: '#546e7a' }}>
                      {toSafeString(viewedItem.categoryId)}
                    </span>
                  </div>
                )}
                <div className="commission-view-row">
                  <span className="view-label">Rate</span>
                  <span className="view-value" style={{ fontWeight: '700', color: 'var(--primary-dark, #6d28d9)' }}>
                    {toSafeString(viewedItem.rate, '0%')}
                  </span>
                </div>
                <div className="commission-view-row">
                  <span className="view-label">Product Price</span>
                  <span className="view-value" style={{ fontWeight: '700' }}>
                    ₹{(Number.isFinite(Number(viewedItem.productPrice)) && Number(viewedItem.productPrice) > 0 ? Number(viewedItem.productPrice) : 1000).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="commission-view-row">
                  <span className="view-label">Commission Price</span>
                  <span className="view-value" style={{ fontWeight: '800', color: 'var(--primary-dark, #6d28d9)', fontSize: '15px' }}>
                    ₹{(Number.isFinite(Number(viewedItem.commissionPrice))
                      ? Number(viewedItem.commissionPrice)
                      : (((Number(viewedItem.productPrice) || 1000) * (Number(viewedItem.rawRateNumber) || 0)) / 100)
                    ).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    <span style={{ fontSize: '11px', fontWeight: '500', color: '#64748b', marginLeft: '6px' }}>
                      ({toSafeString(viewedItem.rate, '0%')} of Product Price)
                    </span>
                  </span>
                </div>
                <div className="commission-view-row">
                  <span className="view-label">Vendors</span>
                  <span className="view-value">{Number.isFinite(Number(viewedItem.vendors)) ? Number(viewedItem.vendors) : 0} Vendors</span>
                </div>
                {viewedItem.createdAt && (
                  <div className="commission-view-row">
                    <span className="view-label">Created At</span>
                    <span className="view-value">{formatDate(viewedItem.createdAt)}</span>
                  </div>
                )}
                {viewedItem.updatedAt && (
                  <div className="commission-view-row">
                    <span className="view-label">Updated At</span>
                    <span className="view-value">{formatDate(viewedItem.updatedAt)}</span>
                  </div>
                )}
              </div>
              <span className={`commission-status-badge viewed ${(viewedItem.status || '').toLowerCase()}`}>
                {viewedItem.status === 'ACTIVE' ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      {deletingItem && (
        <div className="modal-overlay" onClick={() => { if (!deletingLoading) setDeletingItem(null); }}>
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <h2 className="delete-modal-title">Delete Commission</h2>
            <p className="delete-modal-question">
              Are you sure you want to delete the commission rule for <strong>{deletingItem.category}</strong>?
            </p>

            {deleteError && (
              <div style={{ margin: '12px 0', padding: '8px 12px', backgroundColor: '#ffebee', color: '#c62828', borderRadius: '6px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle style={{ width: '14px', height: '14px', flexShrink: 0 }} />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="delete-modal-actions">
              <button
                className="delete-btn-cancel"
                onClick={() => setDeletingItem(null)}
                disabled={deletingLoading}
              >
                Cancel
              </button>
              <button
                className="delete-btn-confirm"
                onClick={handleConfirmDelete}
                disabled={deletingLoading}
                style={{
                  opacity: deletingLoading ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                {deletingLoading ? (
                  <>
                    <RotateCw className="spin-icon" style={{ width: '14px', height: '14px' }} />
                    <span>Deleting...</span>
                  </>
                ) : (
                  'Delete'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CommissionManagement

