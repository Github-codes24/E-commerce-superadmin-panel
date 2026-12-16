import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  Image as ImageIcon,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import {
  createSuperAdminBrand,
  deleteSuperAdminBrand,
  getSuperAdminBrandById,
  getSuperAdminBrands,
  updateSuperAdminBrand,
  updateSuperAdminBrandStatus
} from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import './BrandManagement.css'

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp'])
const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp'])
const MAX_LIMIT = 100

const unwrap = (response) => response?.data?.data ?? response?.data ?? response

const extractBrandRecord = (response) => {
  const data = unwrap(response)
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (data.brand && typeof data.brand === 'object') return data.brand
    if (data.item && typeof data.item === 'object') return data.item
    return data
  }
  return response?.brand ?? null
}

const rowsFrom = (response) => {
  const data = unwrap(response)
  if (Array.isArray(data)) return data
  return (
    data?.brands ||
    data?.items ||
    data?.results ||
    data?.docs ||
    response?.brands ||
    response?.data?.brands ||
    []
  )
}

const paginationFrom = (response, fallbackCount, currentPage, currentLimit) => {
  const data = unwrap(response)
  const p =
    response?.pagination ||
    response?.data?.pagination ||
    response?.meta ||
    response?.data?.meta ||
    (!Array.isArray(data) ? data?.pagination || data?.meta : null) ||
    {}

  const totalItems = Number(
    p?.totalItems ??
      p?.total ??
      p?.totalCount ??
      p?.count ??
      (!Array.isArray(data) ? data?.totalItems ?? data?.total ?? data?.totalCount : undefined) ??
      fallbackCount
  )
  const safeTotalItems = Number.isFinite(totalItems) && totalItems >= 0 ? totalItems : fallbackCount
  const limit = Math.min(
    Math.max(Number(p?.limit ?? p?.perPage ?? currentLimit) || 10, 1),
    MAX_LIMIT
  )
  const totalPages = Math.max(
    Number(p?.totalPages ?? p?.pages) || Math.ceil(safeTotalItems / limit) || 1,
    1
  )
  const page = Math.min(Math.max(Number(p?.page ?? p?.currentPage ?? currentPage) || 1, 1), totalPages)

  return { page, limit, totalItems: safeTotalItems, totalPages }
}

const brandId = (brand) => brand?._id || brand?.id

const resolveBrandLogoUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  const clean = rawUrl.trim()
  if (!clean) return ''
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

const brandLogo = (brand) => {
  const raw =
    brand?.logoUrl ||
    (typeof brand?.logo === 'string' ? brand.logo : brand?.logo?.url) ||
    brand?.imageUrl ||
    (typeof brand?.image === 'string' ? brand.image : brand?.image?.url) ||
    ''
  return resolveBrandLogoUrl(raw)
}

const isBrandActive = (brand) => {
  if (typeof brand?.isActive === 'boolean') return brand.isActive
  if (typeof brand?.active === 'boolean') return brand.active
  const normalized = String(brand?.status ?? '').trim().toLowerCase()
  if (!normalized) return true
  return !['inactive', 'inactive (false)', 'disabled', 'false', '0', 'off', 'no'].includes(normalized)
}

const formatBrandApiError = (error, fallback = 'The brand request failed.') => {
  const status = error?.response?.status
  const serverMessage = error?.response?.data?.message || error?.response?.data?.error
  if (status === 409) {
    return serverMessage || 'A brand with this name already exists.'
  }
  if (status === 400) {
    return serverMessage || 'Invalid brand request or unsupported file format.'
  }
  if (status === 401 || status === 403) {
    return serverMessage || 'Unauthorized access. Please log in with Super Admin permissions.'
  }
  if (status === 404) {
    return serverMessage || 'Brand not found.'
  }
  return serverMessage || error?.message || fallback
}

const showAppToast = (text, type = 'success') => {
  if (!text) return
  window.dispatchEvent(
    new CustomEvent('app:toast', {
      detail: { text, type }
    })
  )
}

const isSupportedLogoFile = (file) => {
  if (!file) return false
  const mime = String(file.type || '').toLowerCase()
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || ''
  return ALLOWED_IMAGE_MIME_TYPES.has(mime) || ALLOWED_IMAGE_EXTENSIONS.has(ext)
}

const emptyDraft = {
  name: '',
  searchTerm: '',
  displayOrder: 0,
  isActive: true,
  logoUrl: '',
  logoFile: null
}

export default function BrandManagement() {
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadingEdit, setLoadingEdit] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [pageError, setPageError] = useState('')
  const [formError, setFormError] = useState('')

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 1
  })

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [originalBrand, setOriginalBrand] = useState(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [previewUrl, setPreviewUrl] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const fileInputRef = useRef(null)
  const loadSeqRef = useRef(0)

  useEffect(() => {
    const trimmed = searchInput.trim()
    if (trimmed === searchQuery) return undefined
    const timer = setTimeout(() => {
      setSearchQuery(trimmed)
      setCurrentPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput, searchQuery])

  useEffect(() => () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const loadBrands = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setLoading(true)
    setPageError('')
    try {
      const safeLimit = Math.min(Math.max(Number(itemsPerPage) || 10, 1), MAX_LIMIT)
      const response = await getSuperAdminBrands({
        page: currentPage,
        limit: safeLimit,
        ...(searchQuery ? { search: searchQuery } : {}),
        ...(statusFilter !== 'All' ? { status: statusFilter } : {})
      })
      if (seq !== loadSeqRef.current) return
      if (response?.success === false) {
        throw new Error(response.message || 'Could not load brands.')
      }

      const list = rowsFrom(response)
      setBrands(list)
      setPagination(paginationFrom(response, list.length, currentPage, safeLimit))
    } catch (requestError) {
      if (seq !== loadSeqRef.current) return
      setPageError(formatBrandApiError(requestError, 'Failed to load brands.'))
      setBrands([])
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false)
      }
    }
  }, [currentPage, itemsPerPage, searchQuery, statusFilter])

  useEffect(() => {
    loadBrands()
  }, [loadBrands])

  const resetFormState = () => {
    setModalOpen(false)
    setEditingId('')
    setOriginalBrand(null)
    setDraft(emptyDraft)
    setPreviewUrl('')
    setFormError('')
    setLoadingEdit(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const openCreateModal = () => {
    setFormError('')
    setEditingId('')
    setOriginalBrand(null)
    setDraft({ ...emptyDraft, displayOrder: pagination.totalItems || 0 })
    setPreviewUrl('')
    setModalOpen(true)
  }

  const openEditModal = async (brand) => {
    const id = String(brandId(brand) || '').trim()
    if (!id) {
      setPageError('Invalid brand ID.')
      return
    }

    setFormError('')
    setPageError('')
    setEditingId(id)
    setOriginalBrand(null)
    setDraft(emptyDraft)
    setPreviewUrl('')
    setModalOpen(true)
    setLoadingEdit(true)

    try {
      const response = await getSuperAdminBrandById(id)
      if (response?.success === false) {
        throw new Error(response.message || 'Could not load brand details.')
      }

      const fetched = extractBrandRecord(response)
      if (!fetched || typeof fetched !== 'object') {
        throw new Error('Brand details were not returned by the server.')
      }

      const existingLogo = brandLogo(fetched)
      const normalized = {
        name: String(fetched.name || fetched.brandName || '').trim(),
        searchTerm: String(fetched.searchTerm || '').trim(),
        displayOrder: Number(fetched.displayOrder ?? 0),
        isActive: isBrandActive(fetched),
        logoUrl: existingLogo
      }

      setOriginalBrand(normalized)
      setDraft({
        ...normalized,
        logoFile: null
      })
      setPreviewUrl(existingLogo)
    } catch (requestError) {
      const msg = formatBrandApiError(requestError, 'Could not fetch brand details.')
      setPageError(msg)
      showAppToast(msg, 'error')
      resetFormState()
      if (requestError?.response?.status === 404) {
        loadBrands()
      }
    } finally {
      setLoadingEdit(false)
    }
  }

  const closeForm = () => {
    if (saving) return
    resetFormState()
  }

  const handleLogoChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!isSupportedLogoFile(file)) {
      setFormError('Please upload a valid PNG, JPG, or WEBP image file.')
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      return
    }

    setFormError('')
    setDraft((current) => ({ ...current, logoFile: file }))
    setPreviewUrl(URL.createObjectURL(file))
  }

  const saveBrand = async (event) => {
    event.preventDefault()
    if (saving || loadingEdit) return

    const trimmedName = draft.name.trim()
    const trimmedSearchTerm = draft.searchTerm.trim()
    const orderNum = Number(draft.displayOrder)

    if (!trimmedName) {
      setFormError('Brand name is required.')
      return
    }
    if (!Number.isInteger(orderNum) || orderNum < 0) {
      setFormError('Display order must be a non-negative whole number.')
      return
    }
    if (draft.logoFile && !isSupportedLogoFile(draft.logoFile)) {
      setFormError('Logo must be a PNG, JPG, or WEBP image.')
      return
    }

    let payload
    if (editingId) {
      if (!originalBrand) {
        setFormError('Original brand details could not be verified. Please reopen Edit.')
        return
      }
      if (!trimmedSearchTerm && originalBrand.searchTerm) {
        setFormError('Search term cannot be empty.')
        return
      }

      payload = new FormData()
      let hasChanges = false

      if (trimmedName !== originalBrand.name) {
        payload.append('name', trimmedName)
        hasChanges = true
      }
      if (trimmedSearchTerm && trimmedSearchTerm !== originalBrand.searchTerm) {
        payload.append('searchTerm', trimmedSearchTerm)
        hasChanges = true
      }
      if (orderNum !== Number(originalBrand.displayOrder)) {
        payload.append('displayOrder', String(orderNum))
        hasChanges = true
      }
      if (Boolean(draft.isActive) !== Boolean(originalBrand.isActive)) {
        payload.append('isActive', String(Boolean(draft.isActive)))
        hasChanges = true
      }
      if (draft.logoFile) {
        payload.append('logo', draft.logoFile)
        hasChanges = true
      }

      if (!hasChanges) {
        showAppToast('No changes were made.', 'success')
        resetFormState()
        return
      }
    } else {
      if (!draft.logoFile) {
        setFormError('Please upload a PNG, JPG, or WEBP brand logo.')
        return
      }
      const effectiveSearchTerm = trimmedSearchTerm || trimmedName
      if (!effectiveSearchTerm) {
        setFormError('Search term is required.')
        return
      }

      payload = new FormData()
      payload.append('logo', draft.logoFile)
      payload.append('name', trimmedName)
      payload.append('searchTerm', effectiveSearchTerm)
      payload.append('displayOrder', String(orderNum))
      payload.append('isActive', String(Boolean(draft.isActive)))
    }

    setSaving(true)
    setFormError('')
    try {
      const response = editingId
        ? await updateSuperAdminBrand(editingId, payload)
        : await createSuperAdminBrand(payload)

      if (response?.success === false) {
        throw new Error(response.message || 'Could not save this brand.')
      }

      const successText =
        response?.message || (editingId ? 'Brand updated successfully.' : 'Brand created successfully.')
      resetFormState()
      showAppToast(successText, 'success')
      await loadBrands()
    } catch (requestError) {
      setFormError(formatBrandApiError(requestError, 'Could not save this brand.'))
    } finally {
      setSaving(false)
    }
  }

  const toggleBrandStatus = async (brand) => {
    const id = String(brandId(brand) || '').trim()
    if (!id || busyId === id) return

    const currentActive = isBrandActive(brand)
    const nextActive = !currentActive
    const previousBrands = brands

    setBusyId(id)
    setPageError('')

    // Optimistic UI update
    setBrands((current) =>
      current.map((item) => {
        if (String(brandId(item) || '') !== id) return item
        return {
          ...item,
          isActive: nextActive,
          active: nextActive,
          status: nextActive ? 'Active' : 'Inactive'
        }
      })
    )

    try {
      const response = await updateSuperAdminBrandStatus(id, nextActive)
      if (response?.success === false) {
        throw new Error(response.message || 'Could not update brand status.')
      }

      const updated = extractBrandRecord(response)
      if (updated && typeof updated === 'object' && brandId(updated)) {
        setBrands((current) =>
          current.map((item) => (String(brandId(item) || '') === id ? { ...item, ...updated } : item))
        )
      }

      showAppToast(
        response?.message || `Brand ${nextActive ? 'activated' : 'deactivated'} successfully.`,
        'success'
      )

      if (statusFilter !== 'All') {
        await loadBrands()
      }
    } catch (requestError) {
      // Revert UI on API failure
      setBrands(previousBrands)
      const msg = formatBrandApiError(requestError, 'Failed to update brand status.')
      setPageError(msg)
      showAppToast(msg, 'error')
    } finally {
      setBusyId('')
    }
  }

  const confirmDeleteBrand = async () => {
    if (!deleteTarget || deleting) return
    const id = String(brandId(deleteTarget) || '').trim()
    if (!id) {
      setPageError('Invalid brand ID.')
      setDeleteTarget(null)
      return
    }

    setDeleting(true)
    setPageError('')
    try {
      const response = await deleteSuperAdminBrand(id)
      if (response?.success === false) {
        throw new Error(response.message || 'Could not delete this brand.')
      }

      setDeleteTarget(null)
      showAppToast(response?.message || 'Brand deleted successfully.', 'success')

      if (brands.length === 1 && currentPage > 1) {
        setCurrentPage((page) => Math.max(1, page - 1))
      } else {
        await loadBrands()
      }
    } catch (requestError) {
      const msg = formatBrandApiError(requestError, 'Failed to delete brand.')
      setPageError(msg)
      showAppToast(msg, 'error')
      setDeleteTarget(null)
      if (requestError?.response?.status === 404) {
        await loadBrands()
      }
    } finally {
      setDeleting(false)
    }
  }

  const effectiveLimit = pagination.limit || itemsPerPage

  return (
    <main className="brand-admin-page">
      <header className="brand-admin-heading">
        <div>
          <span className="brand-admin-eyebrow">STORE CONTENT</span>
          <h1>Brand Management</h1>
          <p>Manage storefront brands, logos, display order, and active visibility.</p>
        </div>
        <button type="button" className="brand-admin-primary" onClick={openCreateModal}>
          <Plus size={17} /> Add Brand
        </button>
      </header>

      {pageError && (
        <div className="brand-admin-error" role="alert">
          <div className="brand-admin-error-content">
            <AlertCircle size={17} />
            <span>{pageError}</span>
          </div>
          <div className="brand-admin-error-actions">
            <button type="button" className="brand-admin-retry-btn" onClick={loadBrands}>
              <RefreshCw size={14} /> Retry
            </button>
            <button
              type="button"
              className="brand-admin-dismiss-btn"
              onClick={() => setPageError('')}
              aria-label="Dismiss error"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      <section className="brand-admin-panel">
        <div className="brand-admin-toolbar">
          <div>
            <h2>Brands</h2>
            <p>
              {pagination.totalItems} configured brand{pagination.totalItems === 1 ? '' : 's'}
            </p>
          </div>

          <div className="brand-admin-controls">
            <label className="brand-admin-search">
              <Search size={16} />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search by brand or search term"
                aria-label="Search brands"
              />
              {searchInput && (
                <button
                  type="button"
                  className="brand-admin-clear-search"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </label>

            <select
              className="status-select brand-admin-status-filter"
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value)
                setCurrentPage(1)
              }}
              aria-label="Filter by brand status"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="admins-table-wrapper">
          <table className="admins-table brand-admin-table">
            <thead>
              <tr>
                <th style={{ width: '72px', textAlign: 'center' }}>Sr. No.</th>
                <th style={{ width: '100px' }}>Logo</th>
                <th>Brand Name</th>
                <th>Search Term</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Display Order</th>
                <th style={{ width: '170px', textAlign: 'center' }}>Status</th>
                <th style={{ width: '120px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="brand-admin-table-empty">
                    <div className="brand-admin-loading-inline" role="status">
                      <LoaderCircle size={18} className="brand-admin-spinner" />
                      <span>Loading brands…</span>
                    </div>
                  </td>
                </tr>
              ) : brands.length > 0 ? (
                brands.map((brand, index) => {
                  const id = String(brandId(brand) || `brand-${index}`)
                  const active = isBrandActive(brand)
                  const name = brand.name || brand.brandName || 'Unnamed brand'
                  const term = brand.searchTerm || name
                  const logoSrc = brandLogo(brand)
                  const isBusy = busyId === id
                  const serialNo = (pagination.page - 1) * effectiveLimit + index + 1

                  return (
                    <tr key={id}>
                      <td style={{ textAlign: 'center', fontWeight: 500 }}>{serialNo}</td>
                      <td>
                        <div className="brand-admin-table-logo">
                          {logoSrc ? (
                            <img
                              src={logoSrc}
                              alt={`${name} logo`}
                              onError={(event) => {
                                event.currentTarget.style.display = 'none'
                              }}
                            />
                          ) : (
                            <ImageIcon size={22} aria-hidden="true" />
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="brand-admin-name-cell">{name}</span>
                      </td>
                      <td>
                        <span className="brand-admin-term-cell">{term}</span>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 600 }}>
                        {Number(brand.displayOrder ?? 0)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="brand-admin-status-cell">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={active}
                            aria-label={`${active ? 'Deactivate' : 'Activate'} ${name}`}
                            disabled={isBusy}
                            onClick={() => toggleBrandStatus(brand)}
                            className={`brand-status-switch ${active ? 'active' : 'inactive'}`}
                          >
                            <span className="brand-status-switch-thumb" />
                          </button>
                          <span className={`brand-admin-status ${active ? 'active' : 'inactive'}`}>
                            {active ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="brand-admin-table-actions">
                          <button
                            type="button"
                            onClick={() => openEditModal(brand)}
                            disabled={isBusy}
                            title={`Edit ${name}`}
                            aria-label={`Edit ${name}`}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="danger"
                            onClick={() => setDeleteTarget(brand)}
                            disabled={isBusy}
                            title={`Delete ${name}`}
                            aria-label={`Delete ${name}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="7" className="brand-admin-table-empty">
                    {searchQuery || statusFilter !== 'All'
                      ? 'No brands match your search or status filter.'
                      : 'No brands configured yet. Click "Add Brand" to create one.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          itemsPerPage={effectiveLimit}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(Math.min(Math.max(Number(nextLimit) || 10, 1), MAX_LIMIT))
            setCurrentPage(1)
          }}
          loading={loading}
          itemLabel="Brands"
          pageSizeOptions={[5, 10, 20, 50, 100]}
        />
      </section>

      {modalOpen && (
        <div
          className="brand-admin-overlay"
          onMouseDown={(event) => event.target === event.currentTarget && closeForm()}
        >
          <section
            className="brand-admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="brand-form-title"
          >
            <header>
              <div>
                <h2 id="brand-form-title">{editingId ? 'Edit Brand' : 'Add Brand'}</h2>
                <p>
                  {editingId
                    ? 'Update only the fields you want to change. Existing logo is kept unless replaced.'
                    : 'Upload a PNG, JPG, or WEBP logo and set display details.'}
                </p>
              </div>
              <button type="button" onClick={closeForm} aria-label="Close" disabled={saving}>
                <X size={19} />
              </button>
            </header>

            {loadingEdit ? (
              <div className="brand-admin-modal-loading" role="status">
                <LoaderCircle size={22} className="brand-admin-spinner" />
                <span>Loading brand details…</span>
              </div>
            ) : (
              <form onSubmit={saveBrand}>
                <label className="brand-admin-upload">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                    onChange={handleLogoChange}
                  />
                  {previewUrl ? (
                    <div className="brand-admin-upload-preview">
                      <img src={previewUrl} alt="Brand logo preview" />
                      <span className="brand-admin-upload-hint">
                        {draft.logoFile ? draft.logoFile.name : 'Click to replace logo (PNG, JPG, WEBP)'}
                      </span>
                    </div>
                  ) : (
                    <>
                      <Upload size={20} />
                      <span>Upload brand logo (PNG, JPG, or WEBP)</span>
                    </>
                  )}
                </label>

                <div className="brand-admin-form-grid">
                  <label>
                    Brand name *
                    <input
                      value={draft.name}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, name: event.target.value }))
                      }
                      maxLength={80}
                      placeholder="e.g. Nike"
                      required
                    />
                  </label>

                  <label>
                    Product search term {editingId ? '*' : ''}
                    <input
                      value={draft.searchTerm}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, searchTerm: event.target.value }))
                      }
                      placeholder={editingId ? 'Product search term' : 'Defaults to brand name'}
                      maxLength={100}
                    />
                  </label>

                  <label>
                    Display order
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={draft.displayOrder}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, displayOrder: event.target.value }))
                      }
                    />
                  </label>

                  <label className="brand-admin-checkbox">
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, isActive: event.target.checked }))
                      }
                    />
                    Active on customer homepage
                  </label>
                </div>

                {formError && (
                  <div className="brand-admin-error" role="alert">
                    <div className="brand-admin-error-content">
                      <AlertCircle size={16} />
                      <span>{formError}</span>
                    </div>
                  </div>
                )}

                <footer>
                  <button
                    type="button"
                    className="brand-admin-secondary"
                    onClick={closeForm}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="brand-admin-primary" disabled={saving}>
                    {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Brand'}
                  </button>
                </footer>
              </form>
            )}
          </section>
        </div>
      )}

      {deleteTarget && (
        <div
          className="brand-admin-overlay"
          onMouseDown={(event) => event.target === event.currentTarget && !deleting && setDeleteTarget(null)}
        >
          <div
            className="delete-modal-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-brand-title"
          >
            <h3 id="delete-brand-title" className="delete-modal-title">
              Delete Brand
            </h3>
            <p className="delete-modal-subtitle">
              Are you sure you want to delete &ldquo;{deleteTarget.name || deleteTarget.brandName || 'this brand'}&rdquo;?
              This action cannot be undone.
            </p>
            <div className="delete-modal-buttons">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={confirmDeleteBrand}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
