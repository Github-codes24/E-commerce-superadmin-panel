import React, { useState, useMemo } from 'react'
import {
  ArrowLeft,
  Edit,
  Copy,
  Eye,
  Trash2,
  Power,
  Ticket,
  CheckCircle2,
  Download,
  Search,
  Store,
  Users,
  ShieldCheck,
  Clock,
  Activity,
  BarChart3,
  Package,
  AlertCircle,
} from 'lucide-react'
import {
  formatDiscountSummary,
  getDiscountTypeLabel,
  resolveCouponLifecycleStatus,
  COUPON_BUSINESS_RULES,
  CUSTOMER_GROUPS,
  exportRowsToCsv,
} from '../../utils/couponRules'

const DETAILS_TABS = [
  { id: 'overview', label: 'Overview', icon: Ticket },
  { id: 'config', label: 'Coupon Configuration', icon: ShieldCheck },
  { id: 'products', label: 'Applicable Products', icon: Package },
  { id: 'customers', label: 'Eligible Customers', icon: Users },
  { id: 'redemptions', label: 'Redemption History', icon: Clock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'logs', label: 'Activity Logs', icon: Activity },
]

/**
 * Full 7-tab Coupon Details Page displaying configuration, multi-vendor scope,
 * eligible customers, redemptions, analytics, and audit logs.
 */
function CouponDetailsPage({
  coupon,
  loading = false,
  entityOptions = { vendors: [], products: [], categories: [], customers: [] },
  redemptions = [],
  activityLogs = [],
  toggling = false,
  onBack,
  onEdit,
  onDuplicate,
  onPreview,
  onToggleStatus,
  onDelete,
}) {
  const [activeTab, setActiveTab] = useState('overview')
  const [prodSearch, setProdSearch] = useState('')
  const [custSearch, setCustSearch] = useState('')
  const [redemptionSearch, setRedemptionSearch] = useState('')
  const [copied, setCopied] = useState(false)

  const lifecycle = resolveCouponLifecycleStatus(coupon)
  const totalLimit = coupon.totalUsageLimit ? Number(coupon.totalUsageLimit) : null
  const usedCount = Number(coupon.usedCount || 0)
  const remainingUses = totalLimit !== null ? Math.max(0, totalLimit - usedCount) : 'Unlimited'

  const couponRedemptions = useMemo(() => {
    const codeUpper = String(coupon.code || '').toUpperCase()
    return redemptions.filter((r) => String(r.couponCode || '').toUpperCase() === codeUpper)
  }, [redemptions, coupon.code])

  const filteredRedemptions = useMemo(() => {
    const q = redemptionSearch.trim().toLowerCase()
    if (!q) return couponRedemptions
    return couponRedemptions.filter(
      (r) =>
        String(r.orderId || '').toLowerCase().includes(q) ||
        String(r.customerName || '').toLowerCase().includes(q) ||
        String(r.customerEmail || '').toLowerCase().includes(q)
    )
  }, [couponRedemptions, redemptionSearch])

  const totalDiscountGiven = useMemo(() => {
    const fromHistory = couponRedemptions.reduce((sum, r) => sum + Number(r.discountAmount || 0), 0)
    return Number(coupon.totalDiscountGiven || 0) || fromHistory
  }, [coupon.totalDiscountGiven, couponRedemptions])

  const couponRevenue = useMemo(
    () => couponRedemptions.reduce((sum, r) => sum + Number(r.finalAmount || 0), 0),
    [couponRedemptions]
  )

  const applicableProducts = useMemo(() => {
    let list = entityOptions.products || []
    if (coupon.productScope === 'SELECTED' && coupon.selectedProductIds?.length) {
      const set = new Set(coupon.selectedProductIds.map(String))
      list = list.filter((p) => set.has(p.id))
    } else if (coupon.productScope === 'EXCLUDED' && coupon.excludedProductIds?.length) {
      const ex = new Set(coupon.excludedProductIds.map(String))
      list = list.filter((p) => !ex.has(p.id))
    }
    if (coupon.categoryScope === 'SELECTED' && coupon.selectedCategoryIds?.length) {
      const catSet = new Set(coupon.selectedCategoryIds.map(String))
      list = list.filter((p) => !p.categoryId || catSet.has(p.categoryId))
    }
    const q = prodSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || String(p.vendorName || '').toLowerCase().includes(q)
    )
  }, [entityOptions.products, coupon, prodSearch])

  const eligibleCustomers = useMemo(() => {
    let list = entityOptions.customers || []
    if (coupon.customerEligibility === 'SELECTED_CUSTOMERS' && coupon.selectedCustomerIds?.length) {
      const set = new Set(coupon.selectedCustomerIds.map(String))
      list = list.filter((c) => set.has(c.id))
    }
    const q = custSearch.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (c) => c.name.toLowerCase().includes(q) || String(c.sublabel || '').toLowerCase().includes(q)
    )
  }, [entityOptions.customers, coupon, custSearch])

  const couponLogs = useMemo(() => {
    const codeUpper = String(coupon.code || '').toUpperCase()
    return activityLogs.filter(
      (log) => !log.couponCode || String(log.couponCode).toUpperCase() === codeUpper
    )
  }, [activityLogs, coupon.code])

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="cm-details-page">
      {/* Header Bar */}
      <div className="cm-page-header">
        <div className="cm-header-left">
          <button type="button" className="back-circle-btn" onClick={onBack} aria-label="Back to Coupons">
            <ArrowLeft size={18} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0 }}>{coupon.title || coupon.code}</h1>
              <span className={`cm-lifecycle-badge ${lifecycle.toLowerCase()}`}>{lifecycle}</span>
              {loading && <span className="cm-syncing-note">Syncing live API details…</span>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', flexWrap: 'wrap' }}>
              <button type="button" className="cm-copy-code-pill" onClick={handleCopyCode}>
                <span>{coupon.code}</span>
                <Copy size={12} />
                {copied && <em>Copied</em>}
              </button>
              <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                {getDiscountTypeLabel(coupon.discountType)} • <strong>{formatDiscountSummary(coupon)}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="cm-details-actions">
          <button type="button" className="cm-btn-outline" onClick={() => onPreview(coupon)}>
            <Eye size={15} /> Preview
          </button>
          <button type="button" className="cm-btn-outline" onClick={() => onEdit(coupon)}>
            <Edit size={15} /> Edit
          </button>
          <button type="button" className="cm-btn-outline" onClick={() => onDuplicate(coupon)}>
            <Copy size={15} /> Duplicate
          </button>
          <button
            type="button"
            className="cm-btn-outline"
            disabled={toggling}
            onClick={() => onToggleStatus(coupon)}
          >
            <Power size={15} />{' '}
            {lifecycle === 'Active' || String(coupon.status || '').trim().toLowerCase() === 'active'
              ? 'Deactivate'
              : 'Activate'}
          </button>
          <button type="button" className="cm-btn-danger-outline" onClick={() => onDelete(coupon)}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      </div>

      {/* 7 Details Tabs */}
      <div className="cm-subtabs-bar" role="tablist">
        {DETAILS_TABS.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`cm-subtab-btn ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="cm-tab-panel">
          <div className="cm-kpi-grid-4">
            <div className="cm-kpi-card">
              <span>Discount Value</span>
              <strong>{formatDiscountSummary(coupon)}</strong>
              <small>{getDiscountTypeLabel(coupon.discountType)}</small>
            </div>
            <div className="cm-kpi-card">
              <span>Redemptions Used</span>
              <strong>
                {usedCount} / {totalLimit ?? '∞'}
              </strong>
              <small>Remaining: {remainingUses}</small>
            </div>
            <div className="cm-kpi-card">
              <span>Total Discount Given</span>
              <strong>₹{totalDiscountGiven.toLocaleString('en-IN')}</strong>
              <small>
                {coupon.maxDiscountBudget
                  ? `Budget Cap: ₹${Number(coupon.maxDiscountBudget).toLocaleString('en-IN')}`
                  : 'No budget cap configured'}
              </small>
            </div>
            <div className="cm-kpi-card">
              <span>Validity Period</span>
              <strong style={{ fontSize: '15px' }}>
                {coupon.startDate || 'Now'} → {coupon.endDate || 'Open'}
              </strong>
              <small>{coupon.timeZone || 'Asia/Kolkata'}</small>
            </div>
          </div>

          <div className="cm-details-split">
            <div className="cm-info-card">
              <h3>Coupon Information</h3>
              <dl className="cm-dl-list">
                <div><dt>Coupon Code</dt><dd>{coupon.code}</dd></div>
                <div><dt>Title</dt><dd>{coupon.title}</dd></div>
                <div><dt>Method</dt><dd>{coupon.discountMethod === 'AUTOMATIC' ? 'Automatic Discount' : 'Manual Coupon'}</dd></div>
                <div><dt>Min Cart Value</dt><dd>₹{Number(coupon.minCartValue || 0).toLocaleString('en-IN')}</dd></div>
                <div><dt>Usage Limit / User</dt><dd>{coupon.usageLimitPerCustomer || 1}</dd></div>
                <div><dt>Description</dt><dd>{coupon.description || '—'}</dd></div>
              </dl>
            </div>

            <div className="cm-info-card">
              <h3>Multi-Vendor & Storefront Display</h3>
              <dl className="cm-dl-list">
                <div>
                  <dt>Vendor Scope</dt>
                  <dd>{coupon.vendorScope === 'SELECTED' ? `${coupon.selectedVendorIds?.length || 0} Selected Vendor(s)` : 'All Marketplace Vendors'}</dd>
                </div>
                <div>
                  <dt>Settlement Mode</dt>
                  <dd>{coupon.vendorSettlementMode === 'PLATFORM_ABSORBED' ? 'Platform Absorbed (100%)' : 'Proportional Across Eligible Vendors'}</dd>
                </div>
                <div>
                  <dt>Customer Segment</dt>
                  <dd>{coupon.customerEligibility || 'ALL_CUSTOMERS'} {coupon.firstOrderOnly ? '(First Order Only)' : ''}</dd>
                </div>
                <div>
                  <dt>Display Surfaces</dt>
                  <dd>
                    {[
                      coupon.showOnHomepage && 'Homepage',
                      coupon.showOnProductPage && 'Product',
                      coupon.showOnCartPage && 'Cart',
                      coupon.showInCustomerWallet && 'Wallet',
                    ].filter(Boolean).join(', ') || 'Hidden'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Configuration & Business Rules */}
      {activeTab === 'config' && (
        <div className="cm-tab-panel">
          <div className="cm-info-card">
            <h3>Active Guardrails & Business Rules (18-Point Policy)</h3>
            <div className="cm-rules-grid">
              {COUPON_BUSINESS_RULES.map((rule) => (
                <div key={rule.id} className="cm-rule-item">
                  <CheckCircle2 size={16} className="cm-rule-ico" />
                  <div>
                    <strong>#{rule.id}. {rule.title}</strong>
                    <p>{rule.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Applicable Products */}
      {activeTab === 'products' && (
        <div className="cm-tab-panel">
          <div className="cm-info-card">
            <div className="cm-card-toolbar">
              <div>
                <h3>Applicable Marketplace Products ({applicableProducts.length})</h3>
                <p>
                  Vendor scope: <strong>{coupon.vendorScope === 'SELECTED' ? 'Selected Vendors' : 'All Vendors'}</strong> •
                  Category scope: <strong>{coupon.categoryScope || 'ALL'}</strong>
                </p>
              </div>
              <div className="table-search-wrapper" style={{ width: '260px' }}>
                <Search />
                <input
                  type="text"
                  placeholder="Search applicable products..."
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                />
              </div>
            </div>

            {applicableProducts.length === 0 ? (
              <div className="cm-empty-box">No matching live products loaded for this filter.</div>
            ) : (
              <div className="admins-table-wrapper">
                <table className="admins-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Vendor</th>
                      <th>Category / Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {applicableProducts.slice(0, 25).map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 600 }}>{p.name}</td>
                        <td><Store size={13} style={{ marginRight: 6, verticalAlign: 'middle' }} />{p.vendorName}</td>
                        <td>{p.sublabel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Eligible Customers */}
      {activeTab === 'customers' && (
        <div className="cm-tab-panel">
          <div className="cm-info-card">
            <div className="cm-card-toolbar">
              <div>
                <h3>Eligible Customers & Segments</h3>
                <p>
                  Segment: <strong>{coupon.customerEligibility || 'ALL_CUSTOMERS'}</strong>
                  {coupon.selectedCustomerGroups?.length > 0 && (
                    <> • Groups: {coupon.selectedCustomerGroups.map((gid) => CUSTOMER_GROUPS.find((g) => g.id === gid)?.name || gid).join(', ')}</>
                  )}
                </p>
              </div>
              <div className="table-search-wrapper" style={{ width: '260px' }}>
                <Search />
                <input
                  type="text"
                  placeholder="Search customers..."
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                />
              </div>
            </div>

            {eligibleCustomers.length === 0 ? (
              <div className="cm-empty-box">No matching customers found.</div>
            ) : (
              <div className="admins-table-wrapper">
                <table className="admins-table">
                  <thead>
                    <tr>
                      <th>Customer Name</th>
                      <th>Contact / Email</th>
                      <th>Eligibility</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eligibleCustomers.slice(0, 25).map((c) => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 600 }}>{c.name}</td>
                        <td>{c.sublabel || '—'}</td>
                        <td><span className="cm-lifecycle-badge active">Eligible</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 5: Redemption History */}
      {activeTab === 'redemptions' && (
        <div className="cm-tab-panel">
          <div className="cm-info-card">
            <div className="cm-card-toolbar">
              <div>
                <h3>Redemption History & Associated Orders ({filteredRedemptions.length})</h3>
                <p>Orders where {coupon.code} was redeemed (includes sample records when backend log endpoint is absent).</p>
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <div className="table-search-wrapper" style={{ width: '240px' }}>
                  <Search />
                  <input
                    type="text"
                    placeholder="Search order or customer..."
                    value={redemptionSearch}
                    onChange={(e) => setRedemptionSearch(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="cm-btn-outline"
                  onClick={() =>
                    exportRowsToCsv(
                      `coupon-${coupon.code}-redemptions.csv`,
                      ['Order ID', 'Customer', 'Email', 'Order Amount', 'Discount', 'Final Amount', 'Vendor', 'Status'],
                      filteredRedemptions.map((r) => [
                        r.orderId,
                        r.customerName,
                        r.customerEmail,
                        r.orderAmount,
                        r.discountAmount,
                        r.finalAmount,
                        r.vendorName,
                        r.orderStatus,
                      ])
                    )
                  }
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>
            </div>

            {filteredRedemptions.length === 0 ? (
              <div className="cm-empty-box">No redemptions recorded for {coupon.code} yet.</div>
            ) : (
              <div className="admins-table-wrapper">
                <table className="admins-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Order Amount</th>
                      <th>Discount</th>
                      <th>Final Amount</th>
                      <th>Vendor</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRedemptions.map((r) => (
                      <tr key={r.id}>
                        <td style={{ fontWeight: 700, color: 'var(--primary-dark)' }}>{r.orderId}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.customerName}</div>
                          <small style={{ color: 'var(--text-muted)' }}>{r.customerEmail}</small>
                        </td>
                        <td>₹{Number(r.orderAmount).toLocaleString('en-IN')}</td>
                        <td style={{ color: '#059669', fontWeight: 700 }}>-₹{Number(r.discountAmount).toLocaleString('en-IN')}</td>
                        <td style={{ fontWeight: 700 }}>₹{Number(r.finalAmount).toLocaleString('en-IN')}</td>
                        <td>{r.vendorName}</td>
                        <td><span className="cm-lifecycle-badge active">{r.orderStatus}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 6: Analytics */}
      {activeTab === 'analytics' && (
        <div className="cm-tab-panel">
          <div className="cm-sample-notice">
            <AlertCircle size={15} />
            <span>
              Coupon-level metrics combine live coupon limits with simulated order-level sample redemptions where checkout analytics endpoints are not mounted.
            </span>
          </div>
          <div className="cm-kpi-grid-4">
            <div className="cm-kpi-card">
              <span>Orders Using {coupon.code}</span>
              <strong>{couponRedemptions.length}</strong>
              <small>Tracked sample orders</small>
            </div>
            <div className="cm-kpi-card">
              <span>Coupon-Generated Revenue</span>
              <strong>₹{couponRevenue.toLocaleString('en-IN')}</strong>
              <small>Net post-discount sales</small>
            </div>
            <div className="cm-kpi-card">
              <span>Total Discount Granted</span>
              <strong>₹{totalDiscountGiven.toLocaleString('en-IN')}</strong>
              <small>Across associated orders</small>
            </div>
            <div className="cm-kpi-card">
              <span>Avg. Order Value</span>
              <strong>
                ₹{couponRedemptions.length > 0 ? Math.round(couponRevenue / couponRedemptions.length).toLocaleString('en-IN') : 0}
              </strong>
              <small>Per redeemed checkout</small>
            </div>
          </div>
        </div>
      )}

      {/* Tab 7: Activity Logs */}
      {activeTab === 'logs' && (
        <div className="cm-tab-panel">
          <div className="cm-info-card">
            <h3>Coupon Modification & Audit History</h3>
            {couponLogs.length === 0 ? (
              <div className="cm-empty-box">No audit activity logged yet.</div>
            ) : (
              <div className="cm-activity-timeline">
                {couponLogs.map((log) => (
                  <div key={log.id} className="cm-activity-item">
                    <span className={`cm-activity-dot ${log.tone || 'purple'}`} />
                    <div className="cm-activity-content">
                      <div className="cm-activity-top">
                        <strong>{log.action}</strong>
                        <small>{new Date(log.timestamp).toLocaleString('en-IN')}</small>
                      </div>
                      <p>{log.detail}</p>
                      <span className="cm-activity-actor">By {log.actor || 'Super Admin'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default CouponDetailsPage
