import React, { useMemo } from 'react'
import {
  Ticket,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Users,
  DollarSign,
  TrendingUp,
  Award,
  Activity,
  BarChart3,
  Calendar,
  RotateCw,
  AlertCircle,
} from 'lucide-react'
import {
  MONTHLY_USAGE_SAMPLE_SERIES,
  resolveCouponLifecycleStatus,
  formatDiscountSummary,
} from '../../utils/couponRules'

/**
 * Renders either the Coupon Management Dashboard overview (mode='dashboard')
 * or the dedicated Coupon Analytics screen with date-range filters (mode='analytics').
 */
function CouponDashboardAnalytics({
  mode = 'dashboard',
  coupons = [],
  redemptions = [],
  activities = [],
  analyticsData = null,
  analyticsLoading = false,
  analyticsError = '',
  datePreset = '30d',
  customStart = '',
  customEnd = '',
  onDateFilterChange,
  onRefreshAnalytics,
  onViewCoupon,
  onCreateCoupon,
}) {
  const apiSummary = analyticsData?.summary || null

  const lifecycleCounts = useMemo(() => {
    let active = 0
    let scheduled = 0
    let expired = 0
    coupons.forEach((c) => {
      const st = resolveCouponLifecycleStatus(c)
      if (st === 'Active') active++
      else if (st === 'Scheduled') scheduled++
      else if (st === 'Expired') expired++
    })
    return {
      total: apiSummary?.totalCoupons ?? coupons.length,
      active: apiSummary?.activeCoupons ?? active,
      scheduled: apiSummary?.scheduledCoupons ?? scheduled,
      expired: apiSummary?.expiredCoupons ?? expired,
    }
  }, [coupons, apiSummary])

  const filteredRedemptions = useMemo(() => {
    const now = new Date()
    return redemptions.filter((r) => {
      const d = r.redeemedAt ? new Date(r.redeemedAt) : null
      if (!d || Number.isNaN(d.getTime())) return true
      if (datePreset === 'today') {
        return d.toDateString() === now.toDateString()
      }
      if (datePreset === '7d') {
        return now.getTime() - d.getTime() <= 7 * 86400000
      }
      if (datePreset === '30d') {
        return now.getTime() - d.getTime() <= 30 * 86400000
      }
      if (datePreset === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      }
      if (datePreset === 'custom') {
        if (customStart && d < new Date(`${customStart}T00:00:00`)) return false
        if (customEnd && d > new Date(`${customEnd}T23:59:59`)) return false
      }
      return true
    })
  }, [redemptions, datePreset, customStart, customEnd])

  const metrics = useMemo(() => {
    const sampleRedeemCount = filteredRedemptions.length
    const liveUsedSum = coupons.reduce((acc, c) => acc + Number(c.usedCount || 0), 0)
    const fallbackRedemptions = Math.max(liveUsedSum, sampleRedeemCount)
    const fallbackDiscountGiven =
      coupons.reduce((acc, c) => acc + Number(c.totalDiscountGiven || 0), 0) ||
      filteredRedemptions.reduce((acc, r) => acc + Number(r.discountAmount || 0), 0)
    const fallbackRevenue = filteredRedemptions.reduce((acc, r) => acc + Number(r.finalAmount || 0), 0)
    const fallbackUniqueCustomers = new Set(filteredRedemptions.map((r) => r.customerEmail || r.customerName)).size
    const fallbackAov = sampleRedeemCount > 0 ? Math.round(fallbackRevenue / sampleRedeemCount) : 0
    const fallbackRate = lifecycleCounts.total > 0
      ? Math.min(98, Math.round((fallbackRedemptions / Math.max(lifecycleCounts.total * 20, 1)) * 100))
      : 0

    return {
      totalRedemptions: apiSummary?.totalRedemptions ?? fallbackRedemptions,
      totalDiscountGiven: apiSummary?.totalDiscountGiven ?? fallbackDiscountGiven,
      couponOrderRevenue: apiSummary?.couponOrderRevenue ?? fallbackRevenue,
      uniqueCustomers: apiSummary?.uniqueCustomers ?? fallbackUniqueCustomers,
      avgOrderValue: apiSummary?.averageOrderValue ?? fallbackAov,
      redemptionRate: apiSummary?.redemptionRate ?? fallbackRate,
    }
  }, [coupons, filteredRedemptions, lifecycleCounts.total, apiSummary])

  const rankedCoupons = useMemo(() => {
    if (Array.isArray(analyticsData?.topCoupons) && analyticsData.topCoupons.length > 0) {
      return analyticsData.topCoupons
    }
    return coupons
      .map((c) => {
        const matches = filteredRedemptions.filter(
          (r) => String(r.couponCode).toUpperCase() === String(c.code).toUpperCase()
        )
        const uses = Math.max(Number(c.usedCount || 0), matches.length)
        const discount = Number(c.totalDiscountGiven || 0) || matches.reduce((s, r) => s + Number(r.discountAmount || 0), 0)
        return { ...c, computedUses: uses, computedDiscount: discount }
      })
      .sort((a, b) => b.computedUses - a.computedUses)
  }, [coupons, filteredRedemptions, analyticsData])

  const lowestPerformingCoupons = useMemo(() => {
    if (Array.isArray(analyticsData?.lowestCoupons) && analyticsData.lowestCoupons.length > 0) {
      return analyticsData.lowestCoupons
    }
    if (rankedCoupons.length <= 2) return []
    return rankedCoupons.slice(-2).reverse()
  }, [analyticsData, rankedCoupons])

  const hasLiveChartSeries = Boolean(Array.isArray(analyticsData?.monthlySeries) && analyticsData.monthlySeries.length > 0)
  const monthlySeries = hasLiveChartSeries ? analyticsData.monthlySeries : MONTHLY_USAGE_SAMPLE_SERIES
  const maxMonthlyRedemptions = Math.max(...monthlySeries.map((m) => m.redemptions), 1)
  const maxMonthlyDiscount = Math.max(...monthlySeries.map((m) => m.discountGiven), 1)

  const timelineActivities = useMemo(() => {
    if (Array.isArray(analyticsData?.recentActivities) && analyticsData.recentActivities.length > 0) {
      return analyticsData.recentActivities
    }
    return activities
  }, [analyticsData, activities])

  return (
    <div className="cm-dashboard-wrap">
      {/* Live API Status / Data Transparency Banner */}
      <div className="cm-sample-notice" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
          <BarChart3 size={16} />
          <span>
            <strong>{analyticsData ? 'Live Analytics Connected:' : 'Data Transparency:'}</strong>{' '}
            {analyticsData
              ? (hasLiveChartSeries
                  ? 'KPIs, charts, and top/lowest coupon metrics are loaded from the live Coupon Analytics API.'
                  : 'KPI summaries come from the live Coupon Analytics API; monthly chart bars fall back to sample series where trend points are omitted.')
              : `Coupon counts (${lifecycleCounts.total}) come from live backend APIs; monthly chart trends and order-level redemption metrics fall back cleanly when analytics data is unavailable.`}
          </span>
        </div>
        {onRefreshAnalytics && (
          <button
            type="button"
            className="cm-btn-outline"
            style={{ height: '30px', padding: '0 10px', fontSize: '12px' }}
            onClick={onRefreshAnalytics}
            disabled={analyticsLoading}
          >
            <RotateCw size={13} className={analyticsLoading ? 'btn-spinner' : ''} />
            <span>{analyticsLoading ? 'Refreshing...' : 'Refresh Analytics'}</span>
          </button>
        )}
      </div>

      {analyticsError && (
        <div className="cm-error-banner" role="alert">
          <AlertCircle size={16} />
          <span>{analyticsError}</span>
        </div>
      )}

      {/* Analytics Date Filters */}
      {mode === 'analytics' && (
        <div className="cm-analytics-filter-bar">
          <div className="cm-date-chips">
            {[
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'month', label: 'This Month' },
              { id: 'custom', label: 'Custom Date Range' },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                className={`cm-filter-pill ${datePreset === p.id ? 'active' : ''}`}
                onClick={() => onDateFilterChange?.({ datePreset: p.id })}
              >
                <Calendar size={13} /> {p.label}
              </button>
            ))}
          </div>
          {datePreset === 'custom' && (
            <div className="cm-custom-dates-row">
              <input
                type="date"
                className="cm-input"
                value={customStart}
                onChange={(e) => onDateFilterChange?.({ startDate: e.target.value })}
              />
              <span>to</span>
              <input
                type="date"
                className="cm-input"
                value={customEnd}
                onChange={(e) => onDateFilterChange?.({ endDate: e.target.value })}
              />
            </div>
          )}
        </div>
      )}

      {/* 6 Summary KPI Cards */}
      {mode === 'dashboard' ? (
        <div className="cm-kpi-grid-6">
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Ticket size={17} /><span>Total Coupons</span></div>
            <strong>{lifecycleCounts.total}</strong>
            <small>All marketplace coupons</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><CheckCircle2 size={17} /><span>Active Coupons</span></div>
            <strong>{lifecycleCounts.active}</strong>
            <small>Currently redeemable</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Clock size={17} /><span>Scheduled Coupons</span></div>
            <strong>{lifecycleCounts.scheduled}</strong>
            <small>Upcoming start dates</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><AlertTriangle size={17} /><span>Expired Coupons</span></div>
            <strong>{lifecycleCounts.expired}</strong>
            <small>Past validity window</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Users size={17} /><span>Total Redemptions</span></div>
            <strong>{metrics.totalRedemptions.toLocaleString('en-IN')}</strong>
            <small>{apiSummary?.totalRedemptions !== null && apiSummary?.totalRedemptions !== undefined ? 'Live usage total' : 'Sample + live usage'}</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><DollarSign size={17} /><span>Total Discount Given</span></div>
            <strong>₹{metrics.totalDiscountGiven.toLocaleString('en-IN')}</strong>
            <small>Cumulative discount value</small>
          </div>
        </div>
      ) : (
        <div className="cm-kpi-grid-6">
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Ticket size={17} /><span>Total Redemptions</span></div>
            <strong>{metrics.totalRedemptions.toLocaleString('en-IN')}</strong>
            <small>Filtered window</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><DollarSign size={17} /><span>Discount Expenditure</span></div>
            <strong>₹{metrics.totalDiscountGiven.toLocaleString('en-IN')}</strong>
            <small>Total promotional spend</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><TrendingUp size={17} /><span>Order Revenue</span></div>
            <strong>₹{metrics.couponOrderRevenue.toLocaleString('en-IN')}</strong>
            <small>Coupon-generated GMV</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Users size={17} /><span>Unique Customers</span></div>
            <strong>{metrics.uniqueCustomers}</strong>
            <small>Distinct buyers</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><Award size={17} /><span>Average Order Value</span></div>
            <strong>₹{metrics.avgOrderValue.toLocaleString('en-IN')}</strong>
            <small>On coupon orders</small>
          </div>
          <div className="cm-kpi-card">
            <div className="cm-kpi-top"><BarChart3 size={17} /><span>Redemption Rate</span></div>
            <strong>{metrics.redemptionRate}%</strong>
            <small>Coupon utilization</small>
          </div>
        </div>
      )}

      {/* Charts Row: Monthly Usage & Discount Expenditure */}
      <div className="cm-charts-grid">
        <div className="cm-info-card">
          <div className="cm-card-toolbar">
            <div>
              <h3>Monthly Coupon Usage Trend {hasLiveChartSeries ? '' : '(Sample Series)'}</h3>
              <p>Redemptions across recent periods</p>
            </div>
          </div>
          <div className="cm-bar-chart">
            {monthlySeries.map((m) => (
              <div key={m.month} className="cm-bar-col">
                <div className="cm-bar-track">
                  <div
                    className="cm-bar-fill primary"
                    style={{ height: `${Math.round((m.redemptions / maxMonthlyRedemptions) * 100)}%` }}
                    title={`${m.month}: ${m.redemptions} redemptions`}
                  >
                    <span>{m.redemptions}</span>
                  </div>
                </div>
                <label>{m.month}</label>
              </div>
            ))}
          </div>
        </div>

        <div className="cm-info-card">
          <div className="cm-card-toolbar">
            <div>
              <h3>Discount Expenditure Chart {hasLiveChartSeries ? '' : '(Sample Series)'}</h3>
              <p>Monthly promotional expenditure (₹)</p>
            </div>
          </div>
          <div className="cm-bar-chart">
            {monthlySeries.map((m) => (
              <div key={m.month} className="cm-bar-col">
                <div className="cm-bar-track">
                  <div
                    className="cm-bar-fill soft"
                    style={{ height: `${Math.round((m.discountGiven / maxMonthlyDiscount) * 100)}%` }}
                    title={`${m.month}: ₹${m.discountGiven.toLocaleString('en-IN')}`}
                  >
                    <span>{m.discountGiven >= 1000 ? `₹${Math.round(m.discountGiven / 1000)}k` : `₹${m.discountGiven}`}</span>
                  </div>
                </div>
                <label>{m.month}</label>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Top-Performing Coupons (+ Lowest in analytics) & Recent Activity */}
      <div className="cm-charts-grid">
        <div className="cm-info-card">
          <div className="cm-card-toolbar">
            <div>
              <h3>{mode === 'analytics' ? 'Best & Lowest Performing Coupons' : 'Top-Performing Coupons'}</h3>
              <p>Ranked by usage count and discount contribution</p>
            </div>
            {onCreateCoupon && (
              <button type="button" className="cm-btn-outline" onClick={onCreateCoupon}>
                + New Coupon
              </button>
            )}
          </div>

          {rankedCoupons.length === 0 ? (
            <div className="cm-empty-box">No coupons created yet. Create a coupon to track performance.</div>
          ) : (
            <div className="cm-top-list">
              {rankedCoupons.slice(0, 5).map((c, idx) => (
                <div key={c.id} className="cm-top-row">
                  <div className="cm-top-left">
                    <span className="cm-rank-num">#{idx + 1}</span>
                    <div>
                      <button type="button" className="cm-link-title" onClick={() => onViewCoupon && onViewCoupon(c)}>
                        {c.code}
                      </button>
                      <small>{c.title} • {formatDiscountSummary(c)}</small>
                    </div>
                  </div>
                  <div className="cm-top-right">
                    <strong>{c.computedUses} uses</strong>
                    <small>₹{c.computedDiscount.toLocaleString('en-IN')} off</small>
                  </div>
                </div>
              ))}
            </div>
          )}

          {mode === 'analytics' && lowestPerformingCoupons.length > 0 && (
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border-light)' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                Lowest Performing Coupons
              </h4>
              <div className="cm-top-list">
                {lowestPerformingCoupons.map((c) => (
                  <div key={c.id} className="cm-top-row low">
                    <div>
                      <button type="button" className="cm-link-title" onClick={() => onViewCoupon && onViewCoupon(c)}>
                        {c.code}
                      </button>
                      <small>{c.title}</small>
                    </div>
                    <div className="cm-top-right">
                      <strong>{c.computedUses} uses</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="cm-info-card">
          <div className="cm-card-toolbar">
            <div>
              <h3>Recent Coupon Activities</h3>
              <p>Latest Super Admin updates and redemption events</p>
            </div>
            <Activity size={16} color="var(--primary-color)" />
          </div>

          <div className="cm-activity-timeline">
            {timelineActivities.slice(0, 6).map((act) => (
              <div key={act.id} className="cm-activity-item">
                <span className={`cm-activity-dot ${act.tone || 'purple'}`} />
                <div className="cm-activity-content">
                  <div className="cm-activity-top">
                    <strong>{act.action} {act.couponCode ? `• ${act.couponCode}` : ''}</strong>
                    <small>{new Date(act.timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</small>
                  </div>
                  <p>{act.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default CouponDashboardAnalytics
