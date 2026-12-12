import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Image, LoaderCircle, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import {
  createSuperAdminBrand,
  deleteSuperAdminBrand,
  getSuperAdminBrands,
  updateSuperAdminBrand,
  updateSuperAdminBrandStatus
} from '../services/superAdminService'
import './BrandManagement.css'

const unwrap = response => response?.data?.data ?? response?.data ?? response
const rowsFrom = response => {
  const data = unwrap(response)
  if (Array.isArray(data)) return data
  return data?.brands || data?.items || data?.results || []
}
const brandId = brand => brand?._id || brand?.id
const brandLogo = brand => brand?.logoUrl || brand?.logo?.url || brand?.logo || brand?.imageUrl || ''
const isBrandActive = brand => {
  if (typeof brand?.isActive === 'boolean') return brand.isActive
  if (typeof brand?.active === 'boolean') return brand.active
  return !['inactive', 'disabled', 'false'].includes(String(brand?.status || '').toLowerCase())
}
const errorMessage = error => error?.response?.data?.message || error?.response?.data?.error || error?.message || 'The brand request failed.'
const emptyDraft = { name: '', searchTerm: '', displayOrder: 0, isActive: true, logoUrl: '', logoFile: null }

export default function BrandManagement() {
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [previewUrl, setPreviewUrl] = useState('')

  useEffect(() => () => {
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const loadBrands = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getSuperAdminBrands()
      if (response?.success === false) throw new Error(response.message || 'Could not load brands.')
      setBrands(rowsFrom(response))
    } catch (requestError) {
      setError(errorMessage(requestError))
      setBrands([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadBrands() }, [loadBrands])

  const visibleBrands = useMemo(() => {
    const term = query.trim().toLowerCase()
    return [...brands]
      .sort((a, b) => Number(a.displayOrder ?? 0) - Number(b.displayOrder ?? 0))
      .filter(brand => !term || String(brand.name || brand.brandName || '').toLowerCase().includes(term))
  }, [brands, query])

  const openForm = brand => {
    setError('')
    setEditingId(brand ? String(brandId(brand) || '') : '')
    setDraft(brand
      ? {
          ...emptyDraft,
          name: brand.name || brand.brandName || '',
          searchTerm: brand.searchTerm || '',
          displayOrder: Number(brand.displayOrder || 0),
          isActive: isBrandActive(brand),
          logoUrl: brandLogo(brand)
        }
      : { ...emptyDraft, displayOrder: brands.length })
    setPreviewUrl(brand ? brandLogo(brand) : '')
    setModalOpen(true)
  }

  const closeForm = () => {
    if (saving) return
    setModalOpen(false)
    setEditingId('')
    setDraft(emptyDraft)
    setPreviewUrl('')
  }

  const handleLogoChange = event => {
    const file = event.target.files?.[0]
    if (!file) return
    setDraft(current => ({ ...current, logoFile: file }))
    setPreviewUrl(URL.createObjectURL(file))
  }

  const saveBrand = async event => {
    event.preventDefault()
    if (saving) return
    const name = draft.name.trim()
    if (!name) {
      setError('Enter a brand name.')
      return
    }
    if (!Number.isInteger(Number(draft.displayOrder)) || Number(draft.displayOrder) < 0) {
      setError('Display order must be a non-negative whole number.')
      return
    }
    if (!editingId && !draft.logoFile) {
      setError('Choose a logo image before creating a brand.')
      return
    }

    const payload = new FormData()
    payload.append('name', name)
    payload.append('searchTerm', draft.searchTerm.trim() || name)
    payload.append('displayOrder', String(Number(draft.displayOrder) || 0))
    payload.append('isActive', String(Boolean(draft.isActive)))
    if (draft.logoFile) payload.append('logo', draft.logoFile)

    setSaving(true)
    setError('')
    try {
      const response = editingId
        ? await updateSuperAdminBrand(editingId, payload)
        : await createSuperAdminBrand(payload)
      if (response?.success === false) throw new Error(response.message || 'Could not save this brand.')
      setModalOpen(false)
      setPreviewUrl('')
      await loadBrands()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const toggleBrand = async brand => {
    const id = brandId(brand)
    if (!id) return
    setBusyId(String(id))
    setError('')
    try {
      const response = await updateSuperAdminBrandStatus(id, !isBrandActive(brand))
      if (response?.success === false) throw new Error(response.message || 'Could not update brand status.')
      await loadBrands()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  const removeBrand = async brand => {
    const id = brandId(brand)
    if (!id || !window.confirm(`Delete ${brand.name || brand.brandName || 'this brand'}?`)) return
    setBusyId(String(id))
    setError('')
    try {
      const response = await deleteSuperAdminBrand(id)
      if (response?.success === false) throw new Error(response.message || 'Could not delete this brand.')
      await loadBrands()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  return (
    <main className="brand-admin-page">
      <header className="brand-admin-heading">
        <div>
          <span className="brand-admin-eyebrow">STORE CONTENT</span>
          <h1>Brand Management</h1>
          <p>Manage the active brands and logos shown in the customer homepage marquee.</p>
        </div>
        <button type="button" className="brand-admin-primary" onClick={() => openForm(null)}>
          <Plus size={17} /> Add Brand
        </button>
      </header>

      {error && <div className="brand-admin-error" role="alert">{error}</div>}

      <section className="brand-admin-panel">
        <div className="brand-admin-toolbar">
          <div>
            <h2>Brands</h2>
            <p>{brands.length} configured brand{brands.length === 1 ? '' : 's'}</p>
          </div>
          <label className="brand-admin-search">
            <Search size={16} />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search brands" />
          </label>
        </div>

        {loading ? (
          <div className="brand-admin-empty" role="status"><LoaderCircle size={18} className="brand-admin-spinner" /> Loading brands…</div>
        ) : visibleBrands.length ? (
          <div className="brand-admin-grid">
            {visibleBrands.map(brand => {
              const id = String(brandId(brand) || brand.name || brand.brandName)
              const active = isBrandActive(brand)
              const name = brand.name || brand.brandName || 'Unnamed brand'
              return (
                <article className="brand-admin-card" key={id}>
                  <div className="brand-admin-logo">
                    {brandLogo(brand) ? <img src={brandLogo(brand)} alt="" /> : <Image size={28} aria-hidden="true" />}
                  </div>
                  <div className="brand-admin-card-main">
                    <h3>{name}</h3>
                    <p>Order {Number(brand.displayOrder || 0)} · Search “{brand.searchTerm || name}”</p>
                    <span className={`brand-admin-status ${active ? 'active' : 'inactive'}`}>{active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <div className="brand-admin-actions">
                    <button type="button" onClick={() => openForm(brand)} aria-label={`Edit ${name}`}><Pencil size={16} /></button>
                    <button type="button" disabled={busyId === id} onClick={() => toggleBrand(brand)} aria-label={`${active ? 'Deactivate' : 'Activate'} ${name}`}>{busyId === id ? <LoaderCircle size={16} className="brand-admin-spinner" /> : <span>{active ? 'Deactivate' : 'Activate'}</span>}</button>
                    <button type="button" disabled={busyId === id} onClick={() => removeBrand(brand)} aria-label={`Delete ${name}`}><Trash2 size={16} /></button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          <div className="brand-admin-empty">{brands.length ? 'No brands match this search.' : 'No brands configured yet.'}</div>
        )}
      </section>

      {modalOpen && (
        <div className="brand-admin-overlay" onMouseDown={event => event.target === event.currentTarget && closeForm()}>
          <section className="brand-admin-modal" role="dialog" aria-modal="true" aria-labelledby="brand-form-title">
            <header>
              <div><h2 id="brand-form-title">{editingId ? 'Edit Brand' : 'Add Brand'}</h2><p>Set the storefront logo, order, and product search target.</p></div>
              <button type="button" onClick={closeForm} aria-label="Close"><X size={19} /></button>
            </header>
            <form onSubmit={saveBrand}>
              <label className="brand-admin-upload">
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={handleLogoChange} />
                {previewUrl ? <img src={previewUrl} alt="Brand logo preview" /> : <><Upload size={20} /><span>Upload transparent brand logo</span></>}
              </label>
              <div className="brand-admin-form-grid">
                <label>Brand name<input value={draft.name} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} maxLength={80} required /></label>
                <label>Product search term<input value={draft.searchTerm} onChange={event => setDraft(current => ({ ...current, searchTerm: event.target.value }))} placeholder="Defaults to brand name" maxLength={100} /></label>
                <label>Display order<input type="number" min="0" value={draft.displayOrder} onChange={event => setDraft(current => ({ ...current, displayOrder: event.target.value }))} /></label>
                <label className="brand-admin-checkbox"><input type="checkbox" checked={draft.isActive} onChange={event => setDraft(current => ({ ...current, isActive: event.target.checked }))} /> Active on customer homepage</label>
              </div>
              {error && <div className="brand-admin-error" role="alert">{error}</div>}
              <footer>
                <button type="button" className="brand-admin-secondary" onClick={closeForm} disabled={saving}>Cancel</button>
                <button type="submit" className="brand-admin-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Brand'}</button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
