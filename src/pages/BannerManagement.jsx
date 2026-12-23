import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Image, Layers, Plus, Search, Pencil, Trash2, X, Upload, ExternalLink, CalendarDays, CheckCircle2, Ban } from 'lucide-react'
import { createSuperAdminBanner, deleteSuperAdminBanner, getAllCategories, getSuperAdminBanners, updateSuperAdminBanner, updateSuperAdminBannerStatus } from '../services/superAdminService'
import { CheckboxColumnHeader, CheckboxColumnCell } from '../components/RecordListControls'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './BannerManagement.css'

const blankBanner = { title: '', type: 'HOME', categoryId: '', category: '', order: 1, status: 'INACTIVE', startDate: '', endDate: '', url: '', image: '', imageFile: null }
const unwrap = value => value?.data?.data ?? value?.data ?? value
const bannerListFrom = response => {
  const data = unwrap(response)
  if (Array.isArray(data)) return data
  return data?.banners || data?.items || data?.results || data?.docs || data?.data || response?.banners || response?.data?.banners || []
}
const paginationFrom = response => {
  const data = unwrap(response)
  return (
    response?.pagination ||
    response?.data?.pagination ||
    response?.meta ||
    response?.data?.meta ||
    (!Array.isArray(data) ? data?.pagination || data?.meta : null) ||
    {}
  )
}
const dateInput = value => value ? String(value).slice(0, 10) : ''
const resolveBannerImageUrl = rawUrl => {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  const clean = rawUrl.trim()
  if (!clean) return ''
  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('blob:')) {
    return clean
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
  const origin = apiBase.replace(/\/api\/?$/, '')
  return `${origin}${clean.startsWith('/') ? clean : `/${clean}`}`
}
const mapBanner = (banner, categoryMap = new Map()) => {
  const category = banner.categoryId && typeof banner.categoryId === 'object' ? banner.categoryId : null
  const catId = String(category?._id || category?.id || (typeof banner.categoryId === 'string' ? banner.categoryId : '') || '')
  const catFromMap = catId ? categoryMap.get(catId) : ''
  const rawType = String(banner.bannerType || banner.type || (catId ? 'CATEGORY' : 'HOME')).trim().toUpperCase()
  const type = rawType.includes('CATEGORY') ? 'CATEGORY' : rawType.includes('HOME') ? 'HOME' : rawType
  const status = String(banner.status || (banner.isActive === false ? 'INACTIVE' : banner.isActive === true ? 'ACTIVE' : 'INACTIVE')).toUpperCase()
  const rawImg = banner.imageUrl || (typeof banner.image === 'string' ? banner.image : banner.image?.url) || banner.bannerImage || ''
  return {
    ...banner,
    id: banner._id || banner.id,
    type,
    categoryId: catId,
    category: category?.name || category?.categoryName || banner.categoryName || banner.category?.name || (typeof banner.category === 'string' ? banner.category : '') || catFromMap || '',
    order: Number(banner.displayOrder ?? banner.order ?? 1),
    status,
    startDate: dateInput(banner.startDate),
    endDate: dateInput(banner.endDate),
    url: banner.redirectUrl || banner.url || '',
    image: resolveBannerImageUrl(rawImg)
  }
}
const errorMessage = error => error?.response?.data?.message || error?.response?.data?.error || error?.message || 'The banner request failed.'

export default function BannerManagement() {
  const [banners, setBanners] = useState([])
  const [summary, setSummary] = useState(null)
  const [categories, setCategories] = useState([])
  const [section, setSection] = useState('HOME')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(false)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState(blankBanner)
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const loadSeqRef = useRef(0)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Clear selection when the listed data changes (section, search, or page size)
  useEffect(() => {
    setSelectedIds(new Set())
    setCurrentPage(1)
  }, [section, query, itemsPerPage])

  const categoryNameMap = useMemo(() => {
    const map = new Map()
    categories.forEach(c => {
      const id = String(c._id || c.id || '')
      const name = c.name || c.categoryName || c.title || ''
      if (id && name) map.set(id, name)
    })
    return map
  }, [categories])

  const loadBanners = useCallback(async () => {
    const seq = ++loadSeqRef.current
    setLoading(true)
    setError('')
    try {
      const baseParams = {
        type: section,
        bannerType: section,
        ...(query.trim() ? { search: query.trim() } : {})
      }
      const firstResponse = await getSuperAdminBanners({ ...baseParams, page: 1, limit: 100 })
      if (seq !== loadSeqRef.current) return

      const data = unwrap(firstResponse)
      const firstItems = bannerListFrom(firstResponse)
      const pagination = paginationFrom(firstResponse)
      const pageLimit = Number(pagination?.limit ?? pagination?.perPage) || firstItems.length || 100
      const totalFromPagination = Number(
        pagination?.totalItems ??
        pagination?.total ??
        pagination?.totalCount ??
        pagination?.totalBanners ??
        pagination?.count ??
        (!Array.isArray(data) ? data?.totalItems ?? data?.total ?? data?.totalCount : undefined)
      )
      const totalPages =
        Number(pagination?.totalPages ?? pagination?.pages) ||
        (Number.isFinite(totalFromPagination) && pageLimit > 0 ? Math.ceil(totalFromPagination / pageLimit) : 1)

      const resolvedSummary =
        firstResponse?.data?.summary ??
        firstResponse?.summary ??
        (!Array.isArray(data) ? data?.summary : null) ??
        null

      let allRawBanners = [...firstItems]
      const hasExplicitPagination = Boolean(
        pagination?.totalPages ||
        pagination?.pages ||
        Number.isFinite(totalFromPagination) ||
        pagination?.hasMore ||
        pagination?.hasNextPage ||
        pagination?.nextPage
      )
      const summaryTotal = Number(resolvedSummary?.total ?? resolvedSummary?.totalBanners)

      if (totalPages > 1) {
        const remainingResponses = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, index) =>
            getSuperAdminBanners({ ...baseParams, page: index + 2, limit: pageLimit })
          )
        )
        if (seq !== loadSeqRef.current) return
        allRawBanners = [...allRawBanners, ...remainingResponses.flatMap(bannerListFrom)]
      } else if (
        pagination?.hasMore ||
        pagination?.hasNextPage ||
        pagination?.nextPage ||
        (!hasExplicitPagination && firstItems.length > 0 && Number.isFinite(summaryTotal) && summaryTotal > firstItems.length)
      ) {
        let nextPage = 2
        const seenIds = new Set(allRawBanners.map(b => String(b?._id || b?.id || '')).filter(Boolean))
        while (nextPage <= 20) {
          const nextResponse = await getSuperAdminBanners({ ...baseParams, page: nextPage, limit: pageLimit })
          if (seq !== loadSeqRef.current) return
          const nextItems = bannerListFrom(nextResponse)
          const freshItems = nextItems.filter(item => {
            const itemId = String(item?._id || item?.id || '')
            if (!itemId) return true
            if (seenIds.has(itemId)) return false
            seenIds.add(itemId)
            return true
          })
          if (!freshItems.length) break
          allRawBanners = [...allRawBanners, ...freshItems]
          const nextPagination = paginationFrom(nextResponse)
          if (hasExplicitPagination && !nextPagination?.hasMore && !nextPagination?.hasNextPage && !nextPagination?.nextPage) break
          nextPage += 1
        }
      }

      const deduped = []
      const uniqueIds = new Set()
      for (const rawBanner of allRawBanners) {
        const rawId = String(rawBanner?._id || rawBanner?.id || '')
        if (rawId) {
          if (uniqueIds.has(rawId)) continue
          uniqueIds.add(rawId)
        }
        deduped.push(mapBanner(rawBanner, new Map()))
      }

      setBanners(deduped)
      setSummary(resolvedSummary)
    } catch (err) {
      if (seq !== loadSeqRef.current) return
      setError(errorMessage(err))
      setBanners([])
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false)
      }
    }
  }, [section, query])

  useEffect(() => { loadBanners() }, [loadBanners])
  useEffect(() => {
    getAllCategories({ page: 1, limit: 1000 }).then(response => {
      const data = unwrap(response)
      setCategories(Array.isArray(data) ? data : data?.categories || data?.items || [])
    }).catch(() => setCategories([]))
  }, [])

  const openForm = banner => {
    setError('')
    setEditing(banner?.id ?? null)
    setDraft(banner ? { ...blankBanner, ...banner, imageFile: null } : { ...blankBanner, type: section, order: banners.length + 1 })
    setModal(true)
  }
  const upload = event => {
    const file = event.target.files?.[0]
    if (file) setDraft(current => ({ ...current, imageFile: file, image: URL.createObjectURL(file) }))
  }
  const save = async event => {
    event.preventDefault()
    if (saving) return
    if (!editing && !draft.imageFile) { setError('Choose a banner image before saving.'); return }
    if (draft.type === 'CATEGORY' && !draft.categoryId) { setError('Select a category for this banner.'); return }
    const metadata = {
      ...(draft.title.trim() ? { title: draft.title.trim() } : {}),
      bannerType: draft.type,
      ...(draft.type === 'CATEGORY' ? { categoryId: draft.categoryId } : {}),
      ...(draft.url.trim() ? { redirectUrl: draft.url.trim() } : {}),
      displayOrder: Number(draft.order),
      startDate: draft.startDate || null,
      endDate: draft.endDate || null,
      status: draft.status
    }
    setSaving(true)
    setError('')
    try {
      if (editing) {
        await updateSuperAdminBanner(editing, metadata)
        if (draft.imageFile) {
          const imageData = new FormData()
          imageData.append('image', draft.imageFile)
          await updateSuperAdminBanner(editing, imageData)
        }
      } else {
        const payload = new FormData()
        payload.append('image', draft.imageFile)
        Object.entries(metadata).forEach(([key, value]) => {
          if (value !== null && value !== undefined) payload.append(key, String(value))
        })
        await createSuperAdminBanner(payload)
      }
      setModal(false)
      await loadBanners()
    } catch (err) { setError(errorMessage(err)) }
    finally { setSaving(false) }
  }
  const remove = async id => {
    if (!window.confirm('Delete this banner?')) return
    setBusyId(id); setError('')
    try { await deleteSuperAdminBanner(id); await loadBanners() }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusyId(null) }
  }
  const toggle = async banner => {
    const status = banner.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    setBusyId(banner.id); setError('')
    try { await updateSuperAdminBannerStatus(banner.id, { status }); await loadBanners() }
    catch (err) { setError(errorMessage(err)) }
    finally { setBusyId(null) }
  }

  const handleSelectAll = (next) => setSelectedIds(next)
  const handleRowSelect = (next) => setSelectedIds(next)

  const handleBulkDelete = async () => {
    const ids = paginatedListings.filter(b => selectedIds.has(String(b.id))).map(b => b.id)
    if (!ids.length) return
    setError('')
    let failed = 0
    for (const id of ids) {
      try { await deleteSuperAdminBanner(id) } catch { failed++ }
    }
    if (failed) { setError(`Failed to delete ${failed} banner(s).`); await loadBanners(); return }
    setSelectedIds(new Set())
    await loadBanners()
  }

  const handleBulkStatusChange = async (status) => {
    const ids = paginatedListings.filter(b => selectedIds.has(String(b.id))).map(b => b.id)
    if (!ids.length) return
    setError('')
    let failed = 0
    for (const id of ids) {
      try { await updateSuperAdminBannerStatus(id, { status }) } catch { failed++ }
    }
    if (failed) { setError(`Failed to update ${failed} banner(s).`); await loadBanners(); return }
    setSelectedIds(new Set())
    await loadBanners()
  }

  const resolvedBanners = useMemo(() => (
    banners.map(b => ({
      ...b,
      category: b.category || (b.categoryId ? (categoryNameMap.get(String(b.categoryId)) || '') : '')
    }))
  ), [banners, categoryNameMap])
  const listed = useMemo(() => {
    const q = query.trim().toLowerCase()
    return resolvedBanners.filter((b) => {
      if (b.type !== section) return false
      if (!q) return true
      const titleText = (b.title || b.category || (b.type === 'CATEGORY' ? 'Category Banner' : 'Home Banner')).toLowerCase()
      const categoryText = (b.category || '').toLowerCase()
      const urlText = (b.url || '').toLowerCase()
      const statusText = (b.status || '').toLowerCase()
      return titleText.includes(q) || categoryText.includes(q) || urlText.includes(q) || statusText.includes(q)
    })
  }, [resolvedBanners, section, query])

  const paginatedListings = useMemo(() => {
    const limit = Number(itemsPerPage) || 10
    const start = (currentPage - 1) * limit
    return listed.slice(start, start + limit)
  }, [listed, currentPage, itemsPerPage])

  const totalListedItems = listed.length
  const totalListedPages = Math.max(1, Math.ceil(totalListedItems / (Number(itemsPerPage) || 10)))

  useEffect(() => {
    if (currentPage > totalListedPages) {
      setCurrentPage(totalListedPages)
    }
  }, [currentPage, totalListedPages])

  const active = summary?.active ?? summary?.activeBanners ?? resolvedBanners.filter(b => b.status === 'ACTIVE').length
  const total = summary?.total ?? summary?.totalBanners ?? resolvedBanners.length
  const inactive = summary?.inactive ?? summary?.inactiveBanners ?? Math.max(0, total - active)
  const displayTitle = b => b.title || (b.type === 'CATEGORY' ? (b.category || 'Category Banner') : 'Home Banner')
  return <main className="banner-page">
    <header className="banner-heading"><div><span className="banner-eyebrow">STORE CONTENT</span><h1>Banner Management</h1><p>Manage the banners shown across your customer storefront.</p></div><button className="banner-primary" onClick={() => openForm()}><Plus size={17}/> Add Banner</button></header>
    {error && <div className="banner-error" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss"><X size={15}/></button></div>}
    <section className="banner-stats" aria-label="Banner summary">
      <article className="banner-stat"><span className="banner-stat-icon purple"><Image size={19}/></span><div><strong>{total}</strong><span>Total Banners</span></div></article>
      <article className="banner-stat"><span className="banner-stat-icon green"><Image size={19}/></span><div><strong>{active}</strong><span>Active</span></div></article>
      <article className="banner-stat"><span className="banner-stat-icon gray"><Image size={19}/></span><div><strong>{inactive}</strong><span>Inactive</span></div></article>
    </section>
    <section className="banner-panel">
      <div className="banner-tabs" role="tablist"><button role="tab" aria-selected={section === 'HOME'} className={section === 'HOME' ? 'selected' : ''} onClick={() => setSection('HOME')}><Image size={17}/> Home Banners <span>{section === 'HOME' ? listed.length : ' '}</span></button><button role="tab" aria-selected={section === 'CATEGORY'} className={section === 'CATEGORY' ? 'selected' : ''} onClick={() => setSection('CATEGORY')}><Layers size={17}/> Category Banners <span>{section === 'CATEGORY' ? listed.length : ' '}</span></button></div>
      <div className="banner-toolbar"><div><h2>{section === 'HOME' ? 'Home Banner List' : 'Category Banner List'}</h2><p>{section === 'HOME' ? 'These banners appear in the homepage carousel.' : 'Banners are shown on their assigned category pages.'}</p></div><label className="banner-search"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search banners"/></label></div>
      <div className="banner-table-section">
        <BulkDeleteBar
          selectedCount={paginatedListings.filter(b => selectedIds.has(String(b.id))).length}
          itemLabel="banner"
          pluralLabel="banners"
          loading={loading}
          onDeleteConfirm={handleBulkDelete}
          onClear={() => setSelectedIds(new Set())}
          extraActions={
            <>
              <button
                type="button"
                className="table-bulk-btn"
                disabled={loading}
                onClick={() => handleBulkStatusChange('ACTIVE')}
              >
                <CheckCircle2 size={14} />
                <span>Activate</span>
              </button>
              <button
                type="button"
                className="table-bulk-btn"
                disabled={loading}
                onClick={() => handleBulkStatusChange('INACTIVE')}
              >
                <Ban size={14} />
                <span>Deactivate</span>
              </button>
            </>
          }
        />
        <div className="admins-table-wrapper">
          <table className="admins-table banner-table">
            <thead>
              <tr>
                <th style={{ width: '44px', textAlign: 'center', paddingTop: '12px', paddingBottom: '12px' }}>
                  <CheckboxColumnHeader items={paginatedListings} getId={(b) => b.id} selectedIds={selectedIds} onSelectAll={handleSelectAll} selectAllLabel='Select All' />
                </th>
                <th style={{ width: '70px', textAlign: 'center' }}>Sr.No.</th>
                <th style={{ width: '130px' }}>Banner</th>
                <th>Banner Info</th>
                <th style={{ width: '90px', textAlign: 'center' }}>Order</th>
                <th>Schedule</th>
                <th>Redirect URL</th>
                <th style={{ width: '120px', textAlign: 'center' }}>Status</th>
                <th style={{ width: '130px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="banner-table-empty">
                    Loading banners…
                  </td>
                </tr>
              ) : paginatedListings.length > 0 ? (
                paginatedListings.map((b, idx) => (
                  <tr key={b.id}>
                    <td style={{ textAlign: 'center' }}><CheckboxColumnCell item={b} getId={(b) => b.id} selectedIds={selectedIds} onRowChange={handleRowSelect} /></td>
                    <td style={{ textAlign: 'center', fontWeight: 500 }}>{(currentPage - 1) * itemsPerPage + idx + 1}</td>
                    <td>
                      <button
                        type="button"
                        className="banner-thumb-btn"
                        onClick={() => setPreview(b)}
                        aria-label={`Preview ${displayTitle(b)}`}
                        title="Click to preview banner"
                      >
                        <img src={b.image} alt={displayTitle(b)} />
                        <span className="banner-thumb-overlay">
                          <ExternalLink size={12} />
                        </span>
                      </button>
                    </td>
                    <td>
                      <div className="banner-table-info">
                        <strong>{displayTitle(b)}</strong>
                        <span>{b.type === 'CATEGORY' ? b.category || 'Category banner' : 'Homepage carousel'}</span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 600 }}>{b.order}</td>
                    <td>
                      <span className="banner-table-dates">
                        <CalendarDays size={14} />
                        {b.startDate || 'No start'} – {b.endDate || 'No end'}
                      </span>
                    </td>
                    <td>
                      <span className="banner-link-text" title={b.url || ''}>
                        {b.url || '—'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        className={`banner-status ${b.status.toLowerCase()}`}
                        onClick={() => toggle(b)}
                      >
                        {b.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    <td>
                      <div className="banner-table-actions">
                        <button type="button" title="Preview banner" onClick={() => setPreview(b)}>
                          <ExternalLink size={15} />
                        </button>
                        <button type="button" title="Edit banner" onClick={() => openForm(b)}>
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className="danger"
                          disabled={busyId === b.id}
                          title="Delete banner"
                          onClick={() => remove(b.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="9" className="banner-table-empty">
                    No {section.toLowerCase()} banners found. Add a banner to get started.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={currentPage}
          totalPages={totalListedPages}
          totalItems={totalListedItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(nextLimit)
            setCurrentPage(1)
          }}
          loading={loading}
          itemLabel="Banners"
          extraText={selectedIds.size > 0 ? `${selectedIds.size} selected` : ''}
          arrowsOnly={true}
          style={{ borderTop: 'none', paddingLeft: 0, paddingRight: 0, paddingBottom: 0 }}
        />
      </div>
    </section>
    {modal && <div className="banner-overlay" onMouseDown={e => e.target === e.currentTarget && !saving && setModal(false)}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="banner-form-title"><header><div><h2 id="banner-form-title">{editing ? 'Edit Banner' : 'Add Banner'}</h2><p>Set up the image and where it should appear.</p></div><button className="banner-close" onClick={() => setModal(false)} aria-label="Close"><X size={19}/></button></header><form onSubmit={save}><label className="banner-upload"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/>{draft.image ? <img src={draft.image} alt="Banner preview"/> : <><Upload size={22}/><b>Upload banner image</b><span>Choose a JPG, PNG, or WebP image</span></>}</label><div className="banner-form-grid"><label>Display order<input type="number" min="0" value={draft.order} onChange={e => setDraft({...draft,order:Number(e.target.value)})}/></label><label>Banner section<select value={draft.type} onChange={e => setDraft({...draft,type:e.target.value,categoryId:''})}><option value="HOME">Home</option><option value="CATEGORY">Category</option></select></label>{draft.type === 'CATEGORY' && <label>Category<select value={draft.categoryId} onChange={e => setDraft({...draft,categoryId:e.target.value})} required><option value="">Select category</option>{categories.map(c => <option key={c._id || c.id} value={c._id || c.id}>{c.name || c.categoryName || c.title}</option>)}</select></label>}<label>Start date<input type="date" value={draft.startDate} onChange={e => setDraft({...draft,startDate:e.target.value})}/></label><label>End date<input type="date" value={draft.endDate} onChange={e => setDraft({...draft,endDate:e.target.value})}/></label><label>Status<select value={draft.status} onChange={e => setDraft({...draft,status:e.target.value})}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label></div>{error && <div className="banner-error" role="alert">{error}</div>}<footer><button type="button" className="banner-secondary" onClick={() => setModal(false)} disabled={saving}>Cancel</button><button className="banner-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Banner'}</button></footer></form></section></div>}
    {preview && <div className="banner-overlay" onMouseDown={e => e.target === e.currentTarget && setPreview(null)}><section className="banner-preview-modal" role="dialog" aria-modal="true"><header><div><h2>Banner Preview</h2><p>{displayTitle(preview)}</p></div><button className="banner-close" onClick={() => setPreview(null)} aria-label="Close"><X size={19}/></button></header><img src={preview.image} alt={displayTitle(preview)}/><div className="banner-preview-details"><strong>{displayTitle(preview)}</strong><span>{preview.type === 'CATEGORY' ? preview.category : 'Homepage carousel'} · Order {preview.order}</span></div></section></div>}
  </main>
}
