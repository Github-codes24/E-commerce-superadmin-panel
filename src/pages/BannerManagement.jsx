import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Image, Layers, Plus, Search, Pencil, Trash2, X, Upload, ExternalLink, CalendarDays } from 'lucide-react'
import { createSuperAdminBanner, deleteSuperAdminBanner, getAllCategories, getSuperAdminBanners, updateSuperAdminBanner, updateSuperAdminBannerStatus } from '../services/superAdminService'
import './BannerManagement.css'

const blankBanner = { title: '', type: 'HOME', categoryId: '', category: '', order: 1, status: 'INACTIVE', startDate: '', endDate: '', url: '', image: '', imageFile: null }
const unwrap = value => value?.data?.data ?? value?.data ?? value
const bannerListFrom = response => {
  const data = unwrap(response)
  if (Array.isArray(data)) return data
  return data?.banners || data?.items || data?.results || []
}
const dateInput = value => value ? String(value).slice(0, 10) : ''
const mapBanner = banner => {
  const category = banner.categoryId && typeof banner.categoryId === 'object' ? banner.categoryId : null
  const status = String(banner.status || (banner.isActive ? 'ACTIVE' : 'INACTIVE')).toUpperCase()
  return {
    ...banner,
    id: banner._id || banner.id,
    type: String(banner.bannerType || banner.type || 'HOME').toUpperCase(),
    categoryId: category?._id || category?.id || (typeof banner.categoryId === 'string' ? banner.categoryId : ''),
    category: category?.name || category?.categoryName || banner.categoryName || banner.category?.name || '',
    order: Number(banner.displayOrder ?? banner.order ?? 1),
    status,
    startDate: dateInput(banner.startDate),
    endDate: dateInput(banner.endDate),
    url: banner.redirectUrl || banner.url || '',
    image: banner.imageUrl || (typeof banner.image === 'string' ? banner.image : banner.image?.url) || banner.bannerImage || ''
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

  const loadBanners = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getSuperAdminBanners({ type: section, ...(query.trim() ? { search: query.trim() } : {}) })
      const data = unwrap(response)
      setBanners(bannerListFrom(response).map(mapBanner))
      setSummary(data?.summary || null)
    } catch (err) {
      setError(errorMessage(err))
      setBanners([])
    } finally {
      setLoading(false)
    }
  }, [section, query])

  useEffect(() => { loadBanners() }, [loadBanners])
  useEffect(() => {
    getAllCategories().then(response => {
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
      title: draft.title.trim(),
      bannerType: draft.type,
      ...(draft.type === 'CATEGORY' ? { categoryId: draft.categoryId } : {}),
      redirectUrl: draft.url.trim(),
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

  const listed = useMemo(() => banners.filter(b => b.type === section), [banners, section])
  const active = summary?.active ?? summary?.activeBanners ?? banners.filter(b => b.status === 'ACTIVE').length
  const total = summary?.total ?? summary?.totalBanners ?? banners.length
  const inactive = summary?.inactive ?? summary?.inactiveBanners ?? Math.max(0, total - active)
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
      <div className="banner-grid">{loading ? <div className="banner-empty">Loading banners…</div> : listed.map(b => <article className="banner-item" key={b.id}><button className="banner-image-button" onClick={() => setPreview(b)} aria-label={`Preview ${b.title}`}><img src={b.image} alt=""/><span className="banner-preview-label">Preview <ExternalLink size={13}/></span></button><div className="banner-item-body"><div className="banner-item-title"><div><h3>{b.title}</h3><p>{b.type === 'CATEGORY' ? b.category || 'Category banner' : 'Homepage carousel'}</p></div><button disabled={busyId === b.id} className={`banner-status ${b.status.toLowerCase()}`} onClick={() => toggle(b)}>{b.status === 'ACTIVE' ? 'Active' : 'Inactive'}</button></div><div className="banner-meta"><span>Order <b>{b.order}</b></span><span><CalendarDays size={14}/>{b.startDate || 'No start'} – {b.endDate || 'No end'}</span></div><div className="banner-item-actions"><span className="banner-link-text">{b.url || 'No redirect URL'}</span><div><button title="Edit banner" onClick={() => openForm(b)}><Pencil size={16}/></button><button disabled={busyId === b.id} title="Delete banner" onClick={() => remove(b.id)}><Trash2 size={16}/></button></div></div></div></article>)}{!loading && !listed.length && <div className="banner-empty">No {section.toLowerCase()} banners found. Add a banner to get started.</div>}</div>
    </section>
    {modal && <div className="banner-overlay" onMouseDown={e => e.target === e.currentTarget && !saving && setModal(false)}><section className="banner-modal" role="dialog" aria-modal="true" aria-labelledby="banner-form-title"><header><div><h2 id="banner-form-title">{editing ? 'Edit Banner' : 'Add Banner'}</h2><p>Set up the image and where it should appear.</p></div><button className="banner-close" onClick={() => setModal(false)} aria-label="Close"><X size={19}/></button></header><form onSubmit={save}><label className="banner-upload"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={upload}/>{draft.image ? <img src={draft.image} alt="Banner preview"/> : <><Upload size={22}/><b>Upload banner image</b><span>Choose a JPG, PNG, or WebP image</span></>}</label><div className="banner-form-grid"><label>Banner title<input value={draft.title} onChange={e => setDraft({...draft,title:e.target.value})} placeholder="e.g. Summer Sale" required/></label><label>Display order<input type="number" min="0" value={draft.order} onChange={e => setDraft({...draft,order:Number(e.target.value)})}/></label><label>Banner section<select value={draft.type} onChange={e => setDraft({...draft,type:e.target.value,categoryId:''})}><option value="HOME">Home</option><option value="CATEGORY">Category</option></select></label>{draft.type === 'CATEGORY' && <label>Category<select value={draft.categoryId} onChange={e => setDraft({...draft,categoryId:e.target.value})} required><option value="">Select category</option>{categories.map(c => <option key={c._id || c.id} value={c._id || c.id}>{c.name || c.categoryName || c.title}</option>)}</select></label>}<label className="form-wide">Redirect URL<input value={draft.url} onChange={e => setDraft({...draft,url:e.target.value})} placeholder="/products or /category/..."/></label><label>Start date<input type="date" value={draft.startDate} onChange={e => setDraft({...draft,startDate:e.target.value})}/></label><label>End date<input type="date" value={draft.endDate} onChange={e => setDraft({...draft,endDate:e.target.value})}/></label><label>Status<select value={draft.status} onChange={e => setDraft({...draft,status:e.target.value})}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label></div>{error && <div className="banner-error" role="alert">{error}</div>}<footer><button type="button" className="banner-secondary" onClick={() => setModal(false)} disabled={saving}>Cancel</button><button className="banner-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Banner'}</button></footer></form></section></div>}
    {preview && <div className="banner-overlay" onMouseDown={e => e.target === e.currentTarget && setPreview(null)}><section className="banner-preview-modal" role="dialog" aria-modal="true"><header><div><h2>Banner Preview</h2><p>{preview.title}</p></div><button className="banner-close" onClick={() => setPreview(null)} aria-label="Close"><X size={19}/></button></header><img src={preview.image} alt={preview.title}/><div className="banner-preview-details"><strong>{preview.title}</strong><span>{preview.type === 'CATEGORY' ? preview.category : 'Homepage carousel'} · Order {preview.order}</span></div></section></div>}
  </main>
}
