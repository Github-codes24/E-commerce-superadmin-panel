import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Image, LoaderCircle, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import {
  createHomepageOffer,
  deleteHomepageOffer,
  getAllCategories,
  getHomepageOffers,
  getSuperAdminMainCategorySubcategories,
  getSuperAdminParentCategories,
  getSuperAdminParentCategorySubcategories,
  updateHomepageOffer,
  updateHomepageOfferStatus
} from '../services/superAdminService'
import { CheckboxColumnHeader, CheckboxColumnCell, RecordListControls } from '../components/RecordListControls'
import './HomepageOffersManagement.css'

const unwrap = response => response?.data?.data ?? response?.data ?? response
const asList = (value, key) => {
  const data = unwrap(value)
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.[key])) return data[key]
  return data?.items || data?.results || []
}
const itemId = item => item?._id || item?.id
const errorMessage = error => error?.response?.data?.message || error?.response?.data?.error || error?.message || 'The offer request failed.'
const activeOffer = offer => {
  if (typeof offer?.isActive === 'boolean') return offer.isActive
  if (typeof offer?.status === 'boolean') return offer.status
  return ['active', 'true', 'enabled'].includes(String(offer?.status || '').toLowerCase())
}
const imageOf = offer => {
  const image = offer?.imageUrl || offer?.promotionalImage || offer?.offerImage || offer?.image || ''
  return typeof image === 'string' ? image : image?.url || image?.imageUrl || ''
}
const refId = value => typeof value === 'object' && value ? value._id || value.id || '' : value || ''
const emptyDraft = {
  title: '',
  offerIdentifier: '',
  discountPercentage: '',
  mainCategoryId: '',
  parentCategoryId: '',
  subCategoryId: '',
  startDate: '',
  endDate: '',
  isActive: true,
  displayOrder: 0,
  imageFile: null,
  imageUrl: ''
}

export default function HomepageOffersManagement() {
  const [offers, setOffers] = useState([])
  const [categories, setCategories] = useState([])
  const [parentCategories, setParentCategories] = useState([])
  const [subcategories, setSubcategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [taxonomyLoading, setTaxonomyLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [taxonomyError, setTaxonomyError] = useState('')
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [previewUrl, setPreviewUrl] = useState('')

  useEffect(() => () => {
    if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const loadOffers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getHomepageOffers()
      if (response?.success === false) throw new Error(response.message || 'Could not load homepage offers.')
      setOffers(asList(response, 'offers'))
    } catch (requestError) {
      setError(errorMessage(requestError))
      setOffers([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadOffers() }, [loadOffers])

  // Clear selection when search changes
  useEffect(() => {
    setSelectedIds(new Set())
    setCurrentPage(1)
  }, [query, itemsPerPage])

  useEffect(() => {
    let active = true
    getAllCategories()
      .then(response => {
        if (response?.success === false) throw new Error(response.message || 'Could not load categories.')
        if (active) setCategories(asList(response, 'categories').filter(category => category?.isActive !== false && category?.isVisible !== false))
      })
      .catch(requestError => {
        if (active) setTaxonomyError(errorMessage(requestError))
      })
    return () => { active = false }
  }, [])

  const visibleOffers = useMemo(() => {
    const term = query.trim().toLowerCase()
    return [...offers]
      .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0))
      .filter(offer => !term || String(offer.title || offer.offerName || '').toLowerCase().includes(term))
  }, [offers, query])

  const paginatedOffers = useMemo(() => {
    const limit = Number(itemsPerPage) || 10
    const start = (currentPage - 1) * limit
    return visibleOffers.slice(start, start + limit)
  }, [visibleOffers, currentPage, itemsPerPage])

  const loadParents = async mainCategoryId => {
    if (!mainCategoryId) {
      setParentCategories([])
      return []
    }
    const response = await getSuperAdminParentCategories(mainCategoryId)
    if (response?.success === false) throw new Error(response.message || 'Could not load parent categories.')
    const parents = asList(response, 'parentCategories').filter(category => category?.isActive !== false && category?.isVisible !== false)
    setParentCategories(parents)
    return parents
  }

  const loadSubcategories = async (mainCategoryId, parentCategoryId) => {
    if (!mainCategoryId) {
      setSubcategories([])
      return []
    }
    const response = parentCategoryId
      ? await getSuperAdminParentCategorySubcategories(parentCategoryId)
      : await getSuperAdminMainCategorySubcategories(mainCategoryId)
    if (response?.success === false) throw new Error(response.message || 'Could not load subcategories.')
    const children = asList(response, 'subcategories').filter(category => category?.isActive !== false && category?.isVisible !== false)
    setSubcategories(children)
    return children
  }

  const openForm = async offer => {
    setError('')
    setTaxonomyError('')
    const currentDraft = offer
      ? {
          ...emptyDraft,
          title: offer.title || offer.offerName || offer.name || '',
          offerIdentifier: offer.offerIdentifier || offer.offerId || '',
          discountPercentage: String(offer.discountPercentage ?? offer.discount ?? ''),
          mainCategoryId: String(refId(offer.mainCategoryId || offer.categoryId)),
          parentCategoryId: String(refId(offer.parentCategoryId)),
          subCategoryId: String(refId(offer.subCategoryId)),
          startDate: offer.startDate ? String(offer.startDate).slice(0, 10) : '',
          endDate: offer.endDate ? String(offer.endDate).slice(0, 10) : '',
          isActive: activeOffer(offer),
          displayOrder: Number(offer.displayOrder || 0),
          imageUrl: imageOf(offer)
        }
      : { ...emptyDraft, displayOrder: offers.length }
    setEditingId(offer ? String(itemId(offer) || '') : '')
    setDraft(currentDraft)
    setPreviewUrl(currentDraft.imageUrl)
    setModalOpen(true)

    if (currentDraft.mainCategoryId) {
      setTaxonomyLoading(true)
      try {
        await loadParents(currentDraft.mainCategoryId)
        await loadSubcategories(currentDraft.mainCategoryId, currentDraft.parentCategoryId)
      } catch (requestError) {
        setTaxonomyError(errorMessage(requestError))
      } finally {
        setTaxonomyLoading(false)
      }
    } else {
      setParentCategories([])
      setSubcategories([])
    }
  }

  const closeForm = () => {
    if (saving) return
    setModalOpen(false)
    setEditingId('')
    setDraft(emptyDraft)
    setPreviewUrl('')
  }

  const changeMainCategory = async mainCategoryId => {
    setDraft(current => ({ ...current, mainCategoryId, parentCategoryId: '', subCategoryId: '' }))
    setParentCategories([])
    setSubcategories([])
    setTaxonomyError('')
    if (!mainCategoryId) return
    setTaxonomyLoading(true)
    try {
      await loadParents(mainCategoryId)
      await loadSubcategories(mainCategoryId, '')
    } catch (requestError) {
      setTaxonomyError(errorMessage(requestError))
    } finally {
      setTaxonomyLoading(false)
    }
  }

  const changeParentCategory = async parentCategoryId => {
    setDraft(current => ({ ...current, parentCategoryId, subCategoryId: '' }))
    setSubcategories([])
    setTaxonomyError('')
    if (!draft.mainCategoryId) return
    setTaxonomyLoading(true)
    try {
      await loadSubcategories(draft.mainCategoryId, parentCategoryId)
    } catch (requestError) {
      setTaxonomyError(errorMessage(requestError))
    } finally {
      setTaxonomyLoading(false)
    }
  }

  const handleImageChange = event => {
    const file = event.target.files?.[0]
    if (!file) return
    setDraft(current => ({ ...current, imageFile: file }))
    setPreviewUrl(URL.createObjectURL(file))
  }

  const saveOffer = async event => {
    event.preventDefault()
    if (saving) return
    const discount = Number(draft.discountPercentage)
    if (!draft.title.trim()) return setError('Enter an offer title.')
    if (!Number.isFinite(discount) || discount <= 0 || discount > 100) return setError('Enter a discount percentage greater than 0 and no more than 100.')
    if (!draft.mainCategoryId) return setError('Select a main category.')
    if (!Number.isInteger(Number(draft.displayOrder)) || Number(draft.displayOrder) < 0) return setError('Display order must be a non-negative whole number.')
    if (!draft.startDate || !draft.endDate || new Date(draft.startDate) > new Date(draft.endDate)) return setError('Choose a valid start and end date.')
    if (!editingId && !draft.imageFile) return setError('Choose a promotional image before creating an offer.')

    const payload = new FormData()
    payload.append('title', draft.title.trim())
    if (draft.offerIdentifier.trim()) payload.append('offerIdentifier', draft.offerIdentifier.trim())
    payload.append('discountPercentage', String(discount))
    payload.append('mainCategoryId', draft.mainCategoryId)
    if (draft.parentCategoryId) payload.append('parentCategoryId', draft.parentCategoryId)
    if (draft.subCategoryId) payload.append('subCategoryId', draft.subCategoryId)
    payload.append('startDate', draft.startDate)
    payload.append('endDate', draft.endDate)
    payload.append('isActive', String(Boolean(draft.isActive)))
    payload.append('displayOrder', String(Number(draft.displayOrder) || 0))
    if (draft.imageFile) payload.append('image', draft.imageFile)

    setSaving(true)
    setError('')
    try {
      const response = editingId
        ? await updateHomepageOffer(editingId, payload)
        : await createHomepageOffer(payload)
      if (response?.success === false) throw new Error(response.message || 'Could not save this offer.')
      setModalOpen(false)
      setPreviewUrl('')
      await loadOffers()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const toggleOffer = async offer => {
    const id = itemId(offer)
    if (!id) return
    setBusyId(String(id))
    setError('')
    try {
      const response = await updateHomepageOfferStatus(id, !activeOffer(offer))
      if (response?.success === false) throw new Error(response.message || 'Could not update offer status.')
      await loadOffers()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  const removeOffer = async offer => {
    const id = itemId(offer)
    if (!id || !window.confirm(`Delete ${offer.title || offer.offerName || 'this offer'}?`)) return
    setBusyId(String(id))
    setError('')
    try {
      const response = await deleteHomepageOffer(id)
      if (response?.success === false) throw new Error(response.message || 'Could not delete this offer.')
      await loadOffers()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  const handleSelectAll = (next) => setSelectedIds(next)
  const handleRowSelect = (next) => setSelectedIds(next)

  const handleBulkDelete = async (ids) => {
    setError('')
    let failed = 0
    for (const id of ids) {
      try {
        const response = await deleteHomepageOffer(id)
        if (response?.success === false) throw new Error(response.message || 'Could not delete this offer.')
      } catch { failed++ }
    }
    if (failed) { setError(`Failed to delete ${failed} offer(s).`); await loadOffers(); return }
    setSelectedIds(new Set())
    await loadOffers()
  }

  const handleBulkStatusChange = async (isActive) => {
    const ids = paginatedOffers.filter(o => selectedIds.has(String(itemId(o)))).map(o => itemId(o))
    if (!ids.length) return
    setError('')
    let failed = 0
    for (const id of ids) {
      try {
        const response = await updateHomepageOfferStatus(id, isActive)
        if (response?.success === false) throw new Error(response.message || 'Could not update offer status.')
      } catch { failed++ }
    }
    if (failed) { setError(`Failed to update ${failed} offer(s).`); await loadOffers(); return }
    setSelectedIds(new Set())
    await loadOffers()
  }

  return (
    <main className="homepage-offer-admin">
      <header className="homepage-offer-heading">
        <div><span className="homepage-offer-eyebrow">STORE PROMOTIONS</span><h1>Homepage Offers</h1><p>Configure valid category discounts shown on the customer homepage.</p></div>
        <button type="button" className="homepage-offer-primary" onClick={() => openForm(null)}><Plus size={17} /> Add Offer</button>
      </header>
      {error && <div className="homepage-offer-error" role="alert">{error}</div>}
      {taxonomyError && <div className="homepage-offer-error" role="alert">Category options are unavailable: {taxonomyError}</div>}

      <section className="homepage-offer-panel">
        <div className="homepage-offer-toolbar">
          <div><h2>Offer campaigns</h2><p>{offers.length} configured offer{offers.length === 1 ? '' : 's'}</p></div>
          <label className="homepage-offer-search"><Search size={16} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search offers" /></label>
        </div>
        {loading ? (
          <div className="homepage-offer-empty" role="status"><LoaderCircle className="homepage-offer-spin" size={18} /> Loading offers…</div>
        ) : visibleOffers.length ? (
          <div className="homepage-offer-table-wrap">
            <table className="homepage-offer-table">
              <thead><tr><th style={{ width: '44px', textAlign: 'center' }}><CheckboxColumnHeader items={paginatedOffers} getId={itemId} selectedIds={selectedIds} onSelectAll={handleSelectAll} selectAllLabel='Select All' /></th><th>Offer</th><th>Discount</th><th>Category</th><th>Validity</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {paginatedOffers.map(offer => {
                  const id = String(itemId(offer) || offer.offerIdentifier || offer.title)
                  const active = activeOffer(offer)
                  const mainCategoryId = refId(offer.mainCategoryId || offer.categoryId)
                  const category = (
                    (offer.mainCategoryId && typeof offer.mainCategoryId === 'object' && offer.mainCategoryId.name) ||
                    offer.categoryName ||
                    offer.mainCategoryName ||
                    categories.find(categoryOption => String(itemId(categoryOption)) === String(mainCategoryId))?.name ||
                    ''
                  )
                  return (
                    <tr key={id}>
                      <td style={{ textAlign: 'center' }}><CheckboxColumnCell item={offer} getId={itemId} selectedIds={selectedIds} onRowChange={handleRowSelect} /></td>
                      <td><div className="homepage-offer-name">{imageOf(offer) ? <img src={imageOf(offer)} alt="" /> : <span className="homepage-offer-no-image"><Image size={17} /></span>}<div><strong>{offer.title || offer.offerName || 'Untitled offer'}</strong><small>{offer.offerIdentifier || offer.offerId || id}</small></div></div></td>
                      <td>{Number(offer.discountPercentage ?? offer.discount) || 0}%</td>
                      <td>{category || '—'}</td>
                      <td><span className="homepage-offer-dates"><CalendarDays size={14} />{String(offer.startDate || '—').slice(0, 10)} – {String(offer.endDate || '—').slice(0, 10)}</span></td>
                      <td>{Number(offer.displayOrder || 0)}</td>
                      <td><span className={`homepage-offer-status ${active ? 'active' : 'inactive'}`}>{active ? 'Active' : 'Inactive'}</span></td>
                      <td><div className="homepage-offer-actions"><button type="button" onClick={() => openForm(offer)} aria-label={`Edit ${offer.title || 'offer'}`}><Pencil size={15} /></button><button type="button" disabled={busyId === id} onClick={() => toggleOffer(offer)}>{busyId === id ? 'Saving…' : active ? 'Deactivate' : 'Activate'}</button><button type="button" disabled={busyId === id} onClick={() => removeOffer(offer)} aria-label={`Delete ${offer.title || 'offer'}`}><Trash2 size={15} /></button></div></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <RecordListControls
              items={paginatedOffers}
              getId={itemId}
              selectedIds={selectedIds}
              page={currentPage}
              totalPages={Math.ceil(visibleOffers.length / itemsPerPage) || 1}
              totalItems={visibleOffers.length}
              limit={itemsPerPage}
              onPageChange={setCurrentPage}
              onLimitChange={(val) => { setItemsPerPage(val); setCurrentPage(1) }}
              onDeleteSelected={handleBulkDelete}
              onActivate={(ids) => handleBulkStatusChange(true)}
              onDeactivate={(ids) => handleBulkStatusChange(false)}
              showActivate={true}
              showDeactivate={true}
              showDelete={true}
              loading={loading}
              labelPlural="offers"
              deleteConfirmTitle="Delete Selected Offers"
              deleteConfirmSubtitle={(count) => `Delete ${count} selected offer${count === 1 ? '' : 's'}? This cannot be undone.`}
            />
          </div>
        ) : (
          <div className="homepage-offer-empty">{offers.length ? 'No offers match this search.' : 'No homepage offers configured yet.'}</div>
        )}
      </section>

      {modalOpen && (
        <div className="homepage-offer-overlay" onMouseDown={event => event.target === event.currentTarget && closeForm()}>
          <section className="homepage-offer-modal" role="dialog" aria-modal="true" aria-labelledby="homepage-offer-form-title">
            <header><div><h2 id="homepage-offer-form-title">{editingId ? 'Edit Homepage Offer' : 'Create Homepage Offer'}</h2><p>Offer discounts are only valid when enforced by backend product-pricing rules.</p></div><button type="button" onClick={closeForm} aria-label="Close"><X size={19} /></button></header>
            <form onSubmit={saveOffer}>
              <label className="homepage-offer-upload"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageChange} />{previewUrl ? <img src={previewUrl} alt="Promotional offer preview" /> : <><Upload size={20} /><span>Upload promotional image</span></>}</label>
              <div className="homepage-offer-form-grid">
                <label>Offer title<input value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} maxLength={100} required /></label>
                <label>Offer identifier<input value={draft.offerIdentifier} onChange={event => setDraft(current => ({ ...current, offerIdentifier: event.target.value }))} maxLength={80} placeholder="Leave blank to generate" /></label>
                <label>Discount percentage<input type="number" min="0.01" max="100" step="0.01" value={draft.discountPercentage} onChange={event => setDraft(current => ({ ...current, discountPercentage: event.target.value }))} required /></label>
                <label>Main category<select value={draft.mainCategoryId} onChange={event => changeMainCategory(event.target.value)} required><option value="">Select category</option>{categories.map(category => <option key={itemId(category)} value={itemId(category)}>{category.name || category.categoryName || category.title}</option>)}</select></label>
                <label>Parent category (optional)<select value={draft.parentCategoryId} onChange={event => changeParentCategory(event.target.value)} disabled={!draft.mainCategoryId || taxonomyLoading}><option value="">All parent categories</option>{parentCategories.map(category => <option key={itemId(category)} value={itemId(category)}>{category.name || category.categoryName || category.title}</option>)}</select></label>
                <label>Subcategory (optional)<select value={draft.subCategoryId} onChange={event => setDraft(current => ({ ...current, subCategoryId: event.target.value }))} disabled={!draft.mainCategoryId || taxonomyLoading}><option value="">All subcategories</option>{subcategories.map(category => <option key={itemId(category)} value={itemId(category)}>{category.name || category.categoryName || category.title}</option>)}</select></label>
                <label>Start date<input type="date" value={draft.startDate} onChange={event => setDraft(current => ({ ...current, startDate: event.target.value }))} required /></label>
                <label>End date<input type="date" value={draft.endDate} onChange={event => setDraft(current => ({ ...current, endDate: event.target.value }))} min={draft.startDate || undefined} required /></label>
                <label>Display order<input type="number" min="0" value={draft.displayOrder} onChange={event => setDraft(current => ({ ...current, displayOrder: event.target.value }))} /></label>
                <label className="homepage-offer-checkbox"><input type="checkbox" checked={draft.isActive} onChange={event => setDraft(current => ({ ...current, isActive: event.target.checked }))} /> Active</label>
              </div>
              {taxonomyLoading && <p className="homepage-offer-taxonomy-loading" role="status">Loading category options…</p>}
              {taxonomyError && <div className="homepage-offer-error" role="alert">{taxonomyError}</div>}
              {error && <div className="homepage-offer-error" role="alert">{error}</div>}
              <footer><button type="button" className="homepage-offer-secondary" onClick={closeForm} disabled={saving}>Cancel</button><button type="submit" className="homepage-offer-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Offer'}</button></footer>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}
