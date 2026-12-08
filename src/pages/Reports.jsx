import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  TrendingUp,
  FileText,
  ShoppingBag,
  Store,
  Users,
  Package,
  UserCheck,
  Calendar,
  RotateCw,
  Loader2,
  AlertCircle,
  CreditCard,
  DollarSign,
  CheckCircle2,
  Clock,
  XCircle,
  Truck
} from 'lucide-react'
import {
  getSalesReport,
  getProductsReport,
  getOrdersReport,
  getAllVendors,
  getAllCustomers,
  getAllCategories
} from '../services/superAdminService'
import { resolveCustomerStatus } from './CustomersManagement'

const formatCurrency = (val) => {
  if (val === undefined || val === null || val === '') return '₹0'
  if (typeof val === 'string' && (val.includes('₹') || val.includes('$'))) return val
  const num = Number(val)
  if (isNaN(num)) return `₹${val}`
  return `₹${num.toLocaleString('en-IN')}`
}

const extractReportPayload = (res) => {
  if (!res || typeof res !== 'object') return null
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    if (res.data.data && typeof res.data.data === 'object' && !Array.isArray(res.data.data)) {
      return res.data.data
    }
    return res.data
  }
  if (res.message && typeof res.message === 'object' && !Array.isArray(res.message)) {
    return res.message
  }
  return res
}

const extractList = (res, keys = []) => {
  for (const key of keys) {
    if (Array.isArray(res?.data?.[key])) return res.data[key]
    if (Array.isArray(res?.message?.[key])) return res.message[key]
    if (Array.isArray(res?.[key])) return res[key]
  }
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res?.message)) return res.message
  if (Array.isArray(res)) return res
  return []
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const CATEGORY_COLORS = ['#ff2d55', '#00c7b1', '#ffcc00', '#00b0ff', '#5e5ff5']

function Reports() {
  const [hoveredMonth, setHoveredMonth] = useState(null)
  const [hoveredCategory, setHoveredCategory] = useState(null)
  const [animated, setAnimated] = useState(false)

  // API states and filters
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [activeVendorsCount, setActiveVendorsCount] = useState(0)
  const [activeCustomersCount, setActiveCustomersCount] = useState(0)
  const [liveCategories, setLiveCategories] = useState([])
  const fetchSeqRef = useRef(0)

  const [salesReport, setSalesReport] = useState({
    summary: {
      totalRevenue: null,
      totalSales: null,
      totalOrders: null,
      averageOrderValue: null,
      activeVendors: null,
      activeCustomers: null
    },
    salesByDate: [],
    salesByPaymentMethod: []
  })
  const [productsReport, setProductsReport] = useState({
    summary: {
      totalProducts: 0,
      activeProducts: 0,
      inactiveProducts: 0,
      outOfStockProducts: 0,
      totalStock: 0,
    },
    topSellingProducts: []
  })
  const [ordersReport, setOrdersReport] = useState({
    summary: {
      totalOrders: 0,
      totalOrderValue: 0,
      averageOrderValue: 0,
      cancelledOrders: 0,
      paidOrders: 0,
      pendingPayments: 0,
      failedPayments: 0
    },
    ordersByStatus: [],
    ordersByPaymentStatus: [],
    dailyOrders: []
  })

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 50)
    return () => clearTimeout(timer)
  }, [])

  const fetchReportData = useCallback(async (start = '', end = '') => {
    const seq = ++fetchSeqRef.current
    setLoading(true)
    setError(null)
    try {
      const params = {}
      if (start) params.startDate = start
      if (end) params.endDate = end

      const results = await Promise.allSettled([
        getSalesReport(params),
        getProductsReport(params),
        getOrdersReport(params),
        getAllVendors({ page: 1, limit: 1000 }),
        getAllCustomers({ page: 1, limit: 1000 }),
        getAllCategories({ page: 1, limit: 1000 })
      ])

      if (seq !== fetchSeqRef.current) return

      const [salesRes, productsRes, ordersRes, vendorsRes, customersRes, catsRes] = results

      const reportErrors = []
      if (salesRes.status === 'fulfilled') {
        const data = extractReportPayload(salesRes.value)
        const summaryPayload =
          (data?.summary && typeof data.summary === 'object' ? data.summary : null) ||
          (salesRes.value?.data?.summary && typeof salesRes.value.data.summary === 'object' ? salesRes.value.data.summary : null) ||
          (salesRes.value?.summary && typeof salesRes.value.summary === 'object' ? salesRes.value.summary : null)
        if (data && typeof data === 'object') {
          setSalesReport({
            filters: data.filters || { startDate: start || null, endDate: end || null },
            summary: summaryPayload || {
              totalRevenue: Number(data.totalRevenue ?? 0),
              totalSales: Number(data.totalSales ?? 0),
              totalOrders: Number(data.totalOrders ?? 0),
              averageOrderValue: Number(data.averageOrderValue ?? 0),
              activeVendors: data.activeVendors !== undefined ? Number(data.activeVendors) : null,
              activeCustomers: data.activeCustomers !== undefined ? Number(data.activeCustomers) : null,
            },
            salesByDate: Array.isArray(data.salesByDate) ? data.salesByDate : [],
            salesByPaymentMethod: Array.isArray(data.salesByPaymentMethod) ? data.salesByPaymentMethod : []
          })
        }
      } else {
        reportErrors.push(salesRes.reason?.response?.data?.message || salesRes.reason?.message || 'Sales report unavailable')
      }

      if (productsRes.status === 'fulfilled') {
        const pData = extractReportPayload(productsRes.value)
        if (pData && typeof pData === 'object') {
          setProductsReport({
            filters: pData.filters || { startDate: start || null, endDate: end || null },
            summary: pData.summary || {
              totalProducts: Number(pData.totalProducts ?? 0),
              activeProducts: Number(pData.activeProducts ?? 0),
              inactiveProducts: Number(pData.inactiveProducts ?? 0),
              outOfStockProducts: Number(pData.outOfStockProducts ?? 0),
              totalStock: Number(pData.totalStock ?? 0),
            },
            topSellingProducts: Array.isArray(pData.topSellingProducts) ? pData.topSellingProducts : []
          })
        }
      } else {
        reportErrors.push(productsRes.reason?.response?.data?.message || productsRes.reason?.message || 'Products report unavailable')
      }

      if (ordersRes.status === 'fulfilled') {
        const oData = extractReportPayload(ordersRes.value)
        const oSummaryPayload =
          (oData?.summary && typeof oData.summary === 'object' ? oData.summary : null) ||
          (ordersRes.value?.data?.summary && typeof ordersRes.value.data.summary === 'object' ? ordersRes.value.data.summary : null) ||
          (ordersRes.value?.summary && typeof ordersRes.value.summary === 'object' ? ordersRes.value.summary : null)
        if (oData && typeof oData === 'object') {
          setOrdersReport({
            filters: oData.filters || { startDate: start || null, endDate: end || null },
            summary: oSummaryPayload || {
              totalOrders: Number(oData.totalOrders ?? 0),
              totalOrderValue: Number(oData.totalOrderValue ?? 0),
              averageOrderValue: Number(oData.averageOrderValue ?? 0),
              cancelledOrders: Number(oData.cancelledOrders ?? 0),
              paidOrders: Number(oData.paidOrders ?? 0),
              pendingPayments: Number(oData.pendingPayments ?? 0),
              failedPayments: Number(oData.failedPayments ?? 0),
            },
            ordersByStatus: Array.isArray(oData.ordersByStatus) ? oData.ordersByStatus : [],
            ordersByPaymentStatus: Array.isArray(oData.ordersByPaymentStatus) ? oData.ordersByPaymentStatus : [],
            dailyOrders: Array.isArray(oData.dailyOrders) ? oData.dailyOrders : []
          })
        }
      } else {
        reportErrors.push(ordersRes.reason?.response?.data?.message || ordersRes.reason?.message || 'Orders report unavailable')
      }

      if (vendorsRes.status === 'fulfilled') {
        const vendors = extractList(vendorsRes.value, ['vendors'])
        const vSummary = vendorsRes.value?.data?.summary || vendorsRes.value?.summary
        if (vSummary?.activeVendors !== undefined && vSummary?.activeVendors !== null) {
          setActiveVendorsCount(Number(vSummary.activeVendors))
        } else {
          const active = vendors.filter((v) => {
            const st = String(v.accountStatus || v.status || v.userId?.userStatus || '').toUpperCase()
            const isActive = v.isActive ?? v.userId?.isActive
            return !(isActive === false || st === 'INACTIVE' || st === 'SUSPENDED' || st === 'BLOCKED')
          }).length
          setActiveVendorsCount(active)
        }
      }

      if (customersRes.status === 'fulfilled') {
        const customers = extractList(customersRes.value, ['customers', 'users'])
        const cSummary = customersRes.value?.data?.summary || customersRes.value?.summary
        if (cSummary?.activeCustomers !== undefined && cSummary?.activeCustomers !== null) {
          setActiveCustomersCount(Number(cSummary.activeCustomers))
        } else {
          const active = customers.filter((c) => resolveCustomerStatus(c, {}) === 'active').length
          setActiveCustomersCount(active)
        }
      }

      if (catsRes.status === 'fulfilled') {
        setLiveCategories(extractList(catsRes.value, ['categories']))
      }

      if (reportErrors.length === 3) {
        setError(reportErrors[0])
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return
      console.error('Failed to fetch reports:', err)
      setError(err?.response?.data?.message || err.message || 'Failed to load report data')
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    fetchReportData('', '')
  }, [fetchReportData])

  const handleFilterSubmit = (e) => {
    e?.preventDefault()
    fetchReportData(startDate, endDate)
  }

  const handleResetFilters = () => {
    setStartDate('')
    setEndDate('')
    fetchReportData('', '')
  }

  const pickMetric = (...candidates) => {
    for (const val of candidates) {
      if (val !== undefined && val !== null && val !== '') return val
    }
    return 0
  }

  const rawTotalRevenue = pickMetric(
    salesReport.summary?.totalRevenue,
    ordersReport.summary?.totalRevenue,
    ordersReport.summary?.totalOrderValue,
    salesReport.summary?.totalSales
  )
  const effectiveTotalRevenue = formatCurrency(rawTotalRevenue)

  const rawTotalSales = pickMetric(
    salesReport.summary?.totalSales,
    ordersReport.summary?.totalSales
  )

  const effectiveTotalOrders = pickMetric(
    salesReport.summary?.totalOrders,
    ordersReport.summary?.totalOrders
  )

  const rawAvgOrderValue = pickMetric(
    salesReport.summary?.averageOrderValue,
    ordersReport.summary?.averageOrderValue
  )
  const effectiveAvgOrderValue = formatCurrency(rawAvgOrderValue)

  const effectiveActiveVendors = pickMetric(
    salesReport.summary?.activeVendors,
    ordersReport.summary?.activeVendors,
    activeVendorsCount
  )

  const effectiveActiveCustomers = pickMetric(
    salesReport.summary?.activeCustomers,
    ordersReport.summary?.activeCustomers,
    activeCustomersCount
  )

  const stats = [
    {
      id: 'revenue',
      label: 'Total Revenue',
      value: effectiveTotalRevenue,
      icon: TrendingUp,
      className: 'stat-revenue span-2',
    },
    {
      id: 'sales',
      label: 'Total Sales',
      value: formatCurrency(rawTotalSales),
      icon: FileText,
      className: 'stat-sales span-2',
    },
    {
      id: 'orders',
      label: 'Total Orders',
      value: Number(effectiveTotalOrders || 0).toLocaleString('en-IN'),
      icon: ShoppingBag,
      className: 'stat-order span-2',
    },
    {
      id: 'aov',
      label: 'Avg Order Value',
      value: effectiveAvgOrderValue,
      icon: DollarSign,
      className: 'stat-revenue span-2',
    },
    {
      id: 'vendors',
      label: 'Active Vendors',
      value: Number(effectiveActiveVendors || 0).toLocaleString('en-IN'),
      icon: UserCheck,
      className: 'stat-vendors span-2',
    },
    {
      id: 'customers',
      label: 'Active Customers',
      value: Number(effectiveActiveCustomers || 0).toLocaleString('en-IN'),
      icon: UserCheck,
      className: 'stat-users span-2',
    },
  ]

  const monthsData = useMemo(() => {
    const getValY = (val) => {
      const clamped = Math.max(0, Number(val || 0))
      let y = 200
      if (clamped <= 1000) {
        y = 200 - (clamped / 1000) * 30
      } else if (clamped <= 2000) {
        y = 170 - ((clamped - 1000) / 1000) * 30
      } else if (clamped <= 3000) {
        y = 140 - ((clamped - 2000) / 1000) * 30
      } else if (clamped <= 5000) {
        y = 110 - ((clamped - 3000) / 2000) * 30
      } else if (clamped <= 10000) {
        y = 80 - ((clamped - 5000) / 5000) * 30
      } else {
        y = 50 - ((clamped - 10000) / 10000) * 30
      }
      return Math.max(20, Math.min(200, y))
    }

    const currentYear = new Date().getFullYear()
    const monthlyThisYear = new Array(12).fill(0)
    const monthlyLastYear = new Array(12).fill(0)

    const series =
      salesReport.salesByDate?.length > 0
        ? salesReport.salesByDate
        : (ordersReport.dailyOrders || [])

    series.forEach((entry) => {
      const rawDate = entry._id || entry.date || entry.month || entry.day
      const amount = Number(entry.totalSales ?? entry.totalAmount ?? entry.totalValue ?? entry.revenue ?? entry.sales ?? 0)
      if (!rawDate || Number.isNaN(amount)) return
      const parsed = new Date(rawDate)
      if (!Number.isNaN(parsed.getTime())) {
        const m = parsed.getMonth()
        const y = parsed.getFullYear()
        if (y === currentYear - 1) monthlyLastYear[m] += amount
        else monthlyThisYear[m] += amount
      }
    })

    return MONTH_NAMES.map((name, i) => {
      const cx = 65 + i * 45
      const thisYear = Math.round(monthlyThisYear[i])
      const lastYear = Math.round(monthlyLastYear[i])
      return {
        name,
        thisYear,
        lastYear,
        cx,
        cyThis: getValY(thisYear),
        cyLast: getValY(lastYear)
      }
    })
  }, [salesReport.salesByDate, ordersReport.dailyOrders])

  const categoriesPaths = useMemo(() => {
    const bucketMap = new Map()

    if (Array.isArray(productsReport.topSellingProducts) && productsReport.topSellingProducts.length > 0) {
      productsReport.topSellingProducts.forEach((p) => {
        const name = p.categoryName || p.category?.name || p.category || p.productName || p.name || 'Other'
        const weight = Number(p.totalRevenue ?? p.totalSold ?? p.soldQuantity ?? p.quantity ?? p.revenue ?? 1)
        bucketMap.set(name, (bucketMap.get(name) || 0) + (Number.isNaN(weight) ? 1 : Math.max(0, weight)))
      })
    }

    if (bucketMap.size === 0 && Array.isArray(liveCategories) && liveCategories.length > 0) {
      liveCategories.forEach((c) => {
        const name = c.name || c.categoryName || c.title || 'Category'
        const count = Number(c.productCount ?? c.productsCount ?? c.subCategoryCount ?? 1)
        bucketMap.set(name, (bucketMap.get(name) || 0) + (count > 0 ? count : 1))
      })
    }

    const topFive = Array.from(bucketMap.entries())
      .map(([name, val]) => ({ name, val }))
      .sort((a, b) => b.val - a.val)
      .slice(0, 5)

    const totalWeight = topFive.reduce((sum, c) => sum + c.val, 0)
    if (topFive.length === 0 || totalWeight <= 0) return []

    let currentAngle = Math.PI
    return topFive.map((cat, i) => {
      const pct = Math.max(1, Math.round((cat.val / totalWeight) * 100))
      const fraction = cat.val / totalWeight
      const angleSize = fraction * Math.PI
      const startAngle = currentAngle
      const endAngle = currentAngle - angleSize
      currentAngle = endAngle

      const xStart = (150 + 90 * Math.cos(startAngle)).toFixed(1)
      const yStart = (150 - 90 * Math.sin(startAngle)).toFixed(1)
      const xEnd = (150 + 90 * Math.cos(endAngle)).toFixed(1)
      const yEnd = (150 - 90 * Math.sin(endAngle)).toFixed(1)
      const d = `M ${xStart} ${yStart} A 90 90 0 0 1 ${xEnd} ${yEnd}`

      const midAngle = startAngle - angleSize / 2
      const badgeCx = Math.round(150 + 105 * Math.cos(midAngle))
      const badgeCy = Math.round(150 - 105 * Math.sin(midAngle))

      return {
        name: cat.name,
        color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
        value: `${pct}%`,
        d,
        badgeCx,
        badgeCy
      }
    })
  }, [productsReport.topSellingProducts, liveCategories])

  const getPathD = (points, key) => {
    let path = `M ${points[0].cx},${points[0][key]}`
    for (let i = 1; i < points.length; i++) {
      const p0 = points[i - 1]
      const p1 = points[i]
      const cpX1 = p0.cx + 22.5
      const cpY1 = p0[key]
      const cpX2 = p1.cx - 22.5
      const cpY2 = p1[key]
      path += ` C ${cpX1},${cpY1} ${cpX2},${cpY2} ${p1.cx},${p1[key]}`
    }
    return path
  }

  return (
    <div className="reports-view">
      {/* Header & Date Range Filter Bar */}
      <div 
        style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          marginBottom: '20px', 
          flexWrap: 'wrap', 
          gap: '12px' 
        }}
      >
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-dark)', margin: 0 }}>Sales Reports & Analytics</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>Comprehensive sales performance and breakdown</p>
        </div>

        <form 
          onSubmit={handleFilterSubmit}
          style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '10px', 
            flexWrap: 'wrap',
            background: 'var(--bg-card, #ffffff)',
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid var(--border-light, #e0e0e0)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={15} color="#78909c" />
            <input 
              type="date" 
              value={startDate} 
              onChange={(e) => setStartDate(e.target.value)}
              style={{
                border: '1px solid #cfd8dc',
                borderRadius: '6px',
                padding: '5px 8px',
                fontSize: '12px',
                color: '#37474f',
                outline: 'none'
              }}
              title="Start Date"
            />
          </div>
          <span style={{ color: '#90a4ae', fontSize: '12px' }}>to</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <input 
              type="date" 
              value={endDate} 
              onChange={(e) => setEndDate(e.target.value)}
              style={{
                border: '1px solid #cfd8dc',
                borderRadius: '6px',
                padding: '5px 8px',
                fontSize: '12px',
                color: '#37474f',
                outline: 'none'
              }}
              title="End Date"
            />
          </div>

          <button 
            type="submit"
            disabled={loading}
            style={{
              backgroundColor: '#2e7d32',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background-color 0.2s'
            }}
          >
            Filter
          </button>

          {(startDate || endDate) && (
            <button 
              type="button"
              onClick={handleResetFilters}
              style={{
                backgroundColor: 'transparent',
                color: '#78909c',
                border: '1px solid #cfd8dc',
                borderRadius: '6px',
                padding: '5px 10px',
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              Reset
            </button>
          )}

          <button 
            type="button"
            onClick={() => fetchReportData(startDate, endDate)}
            disabled={loading}
            title="Refresh sales report"
            style={{
              backgroundColor: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: '4px',
              color: '#546e7a',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <RotateCw size={16} className={loading ? 'btn-spinner' : ''} />
          </button>
        </form>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', background: '#ffebee', color: '#c62828', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Stats Cards Row */}
      <div className="stats-grid">
        {stats.map((stat) => {
          const Icon = stat.icon
          return (
            <div key={stat.id} className={`stat-card ${stat.className}`}>
              <div className="stat-icon-wrapper">
                <Icon />
              </div>
              <div className="stat-value">{stat.value}</div>
              <div className="stat-label">{stat.label}</div>
            </div>
          )
        })}
      </div>

      {/* Charts Grid */}
      <div className="dashboard-grid-columns">
        {/* Revenue Overview Line Chart */}
        <div className="dashboard-card-panel">
          <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <h2 className="panel-title" style={{ fontSize: '16px' }}>Revenue Overview</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px', fontWeight: '500' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#8bc34a' }} />
                  This year
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#42a5f5' }} />
                  Last year
                </span>
              </div>
            </div>
          </div>

          {/* SVG Line Chart */}
          <div className="chart-container" style={{ position: 'relative', height: '280px', width: '100%' }}>
            <svg viewBox="0 0 600 240" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
              {/* Grid Lines */}
              <line x1="45" y1="200" x2="570" y2="200" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="170" x2="570" y2="170" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="140" x2="570" y2="140" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="110" x2="570" y2="110" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="80" x2="570" y2="80" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="50" x2="570" y2="50" stroke="#f1f3f4" strokeWidth="1" />
              <line x1="45" y1="20" x2="570" y2="20" stroke="#f1f3f4" strokeWidth="1" />

              {/* Y-Axis Labels */}
              <text x="15" y="204" fill="#90a4ae" fontSize="10" fontWeight="500">₹0</text>
              <text x="15" y="174" fill="#90a4ae" fontSize="10" fontWeight="500">₹1K</text>
              <text x="15" y="144" fill="#90a4ae" fontSize="10" fontWeight="500">₹2K</text>
              <text x="15" y="114" fill="#90a4ae" fontSize="10" fontWeight="500">₹3K</text>
              <text x="15" y="84" fill="#90a4ae" fontSize="10" fontWeight="500">₹5K</text>
              <text x="10" y="54" fill="#90a4ae" fontSize="10" fontWeight="500">₹10K</text>
              <text x="10" y="24" fill="#90a4ae" fontSize="10" fontWeight="500">₹20K</text>

              {/* X-Axis Labels */}
              {monthsData.map((m) => (
                <text key={m.name} x={m.cx} y="222" fill="#90a4ae" fontSize="10" fontWeight="500" textAnchor="middle">
                  {m.name}
                </text>
              ))}

              {/* Last Year Dotted Blue Line Curve */}
              <path 
                d={getPathD(monthsData, 'cyLast')} 
                fill="none" 
                stroke="#42a5f5" 
                strokeWidth="2" 
                strokeDasharray="4,4" 
                style={{
                  strokeDasharray: '1000',
                  strokeDashoffset: animated ? '0' : '1000',
                  transition: 'stroke-dashoffset 2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              />

              {/* This Year Solid Green Line Curve with gradient fill underneath */}
              <defs>
                <linearGradient id="greenGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#8bc34a" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#8bc34a" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <path 
                d={getPathD(monthsData, 'cyThis')} 
                fill="none" 
                stroke="#8bc34a" 
                strokeWidth="3" 
                strokeLinecap="round"
                style={{
                  strokeDasharray: '1000',
                  strokeDashoffset: animated ? '0' : '1000',
                  transition: 'stroke-dashoffset 2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              />
              <path 
                d={`${getPathD(monthsData, 'cyThis')} L ${monthsData[monthsData.length - 1].cx},200 L ${monthsData[0].cx},200 Z`} 
                fill="url(#greenGrad)" 
                style={{
                  opacity: animated ? 1 : 0,
                  transition: 'opacity 2s ease-in-out',
                  transitionDelay: '0.5s'
                }}
              />

              {/* Hover Interactions */}
              {hoveredMonth !== null && (
                <g>
                  {/* Vertical Guide Line */}
                  <line 
                    x1={monthsData[hoveredMonth].cx} 
                    y1="30" 
                    x2={monthsData[hoveredMonth].cx} 
                    y2="200" 
                    stroke="#b0bec5" 
                    strokeWidth="1.5" 
                    strokeDasharray="3,3" 
                  />
                  {/* Circle Markers */}
                  <circle cx={monthsData[hoveredMonth].cx} cy={monthsData[hoveredMonth].cyThis} r="6" fill="#8bc34a" stroke="#ffffff" strokeWidth="2" />
                  <circle cx={monthsData[hoveredMonth].cx} cy={monthsData[hoveredMonth].cyLast} r="6" fill="#42a5f5" stroke="#ffffff" strokeWidth="2" />

                  {/* Tooltip Card */}
                  <g>
                    <rect 
                      x={monthsData[hoveredMonth].cx - 65} 
                      y={Math.min(monthsData[hoveredMonth].cyThis, monthsData[hoveredMonth].cyLast) - 60} 
                      width="130" 
                      height="50" 
                      rx="8" 
                      fill="#1e293b" 
                      stroke="#475569"
                      strokeWidth="1"
                      filter="drop-shadow(0 4px 6px rgba(0, 0, 0, 0.1))"
                    />
                    <text 
                      x={monthsData[hoveredMonth].cx} 
                      y={Math.min(monthsData[hoveredMonth].cyThis, monthsData[hoveredMonth].cyLast) - 45} 
                      fill="#ffffff" 
                      fontSize="10" 
                      fontWeight="700" 
                      textAnchor="middle"
                    >
                      {monthsData[hoveredMonth].name} Revenue
                    </text>
                    <text 
                      x={monthsData[hoveredMonth].cx - 50} 
                      y={Math.min(monthsData[hoveredMonth].cyThis, monthsData[hoveredMonth].cyLast) - 28} 
                      fill="#a3d973" 
                      fontSize="9" 
                      fontWeight="600"
                    >
                      TY: ₹{monthsData[hoveredMonth].thisYear}
                    </text>
                    <text 
                      x={monthsData[hoveredMonth].cx + 10} 
                      y={Math.min(monthsData[hoveredMonth].cyThis, monthsData[hoveredMonth].cyLast) - 28} 
                      fill="#60a5fa" 
                      fontSize="9" 
                      fontWeight="600"
                    >
                      LY: ₹{monthsData[hoveredMonth].lastYear}
                    </text>
                  </g>
                </g>
              )}

              {/* Invisible Hover Hitboxes for Months */}
              {monthsData.map((d, i) => (
                <rect
                  key={i}
                  x={d.cx - 20}
                  y="20"
                  width="40"
                  height="180"
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredMonth(i)}
                  onMouseLeave={() => setHoveredMonth(null)}
                />
              ))}
            </svg>
          </div>
        </div>

        {/* Top 5 Categories Card */}
        <div className="dashboard-card-panel">
          <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
            <h2 className="panel-title" style={{ fontSize: '16px' }}>Top 5 Categories</h2>
          </div>

          {/* Semicircle Gauge SVG */}
          {categoriesPaths.length === 0 ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', color: '#78909c', fontSize: '13px' }}>
              {loading ? 'Loading category distribution...' : 'No category data available for the selected range.'}
            </div>
          ) : (
            <div className="gauge-container" style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'relative', width: '360px', height: '210px' }}>
                <svg viewBox="0 0 300 160" style={{ width: '100%', height: '100%' }}>
                  {categoriesPaths.map((cat, i) => (
                    <g key={cat.name}>
                      <path 
                        d={cat.d} 
                        fill="none" 
                        stroke={cat.color} 
                        strokeWidth={hoveredCategory?.name === cat.name ? "22" : "16"} 
                        strokeLinecap="round" 
                        style={{ 
                          strokeDasharray: 300,
                          strokeDashoffset: animated ? 0 : 300,
                          transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1), stroke-width 0.2s',
                          cursor: 'pointer' 
                        }}
                        onMouseEnter={() => setHoveredCategory(cat)}
                        onMouseLeave={() => setHoveredCategory(null)}
                      />
                      
                      {/* Percentage Labels Placement */}
                      <g
                        style={{
                          opacity: animated ? 1 : 0,
                          transform: animated ? 'scale(1)' : 'scale(0.5)',
                          transformOrigin: `${cat.badgeCx}px ${cat.badgeCy}px`,
                          transition: 'all 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
                          transitionDelay: `${i * 100}ms`
                        }}
                      >
                        <circle 
                          cx={cat.badgeCx} 
                          cy={cat.badgeCy} 
                          r="14" 
                          fill="#ffffff" 
                          stroke={hoveredCategory?.name === cat.name ? cat.color : "#e0e0e0"} 
                          strokeWidth={hoveredCategory?.name === cat.name ? "2" : "1"} 
                          style={{ transition: 'all 0.2s', cursor: 'pointer' }}
                          onMouseEnter={() => setHoveredCategory(cat)}
                          onMouseLeave={() => setHoveredCategory(null)}
                        />
                        <text 
                          x={cat.badgeCx} 
                          y={cat.badgeCy + 3} 
                          fontSize="9" 
                          fontWeight="700" 
                          fill="#37474f" 
                          textAnchor="middle"
                          style={{ pointerEvents: 'none' }}
                        >
                          {cat.value}
                        </text>
                      </g>
                    </g>
                  ))}

                  {/* Center text dynamic based on hover */}
                  <circle cx="150" cy="120" r="35" fill="#fff9e6" />
                  {hoveredCategory !== null ? (
                    <>
                      <text x="150" y="118" fontSize="22" fontWeight="700" fill={hoveredCategory.color} textAnchor="middle">
                        {hoveredCategory.value}
                      </text>
                      <text x="150" y="132" fontSize="9" fontWeight="600" fill="#78909c" textAnchor="middle">
                        {hoveredCategory.name}
                      </text>
                    </>
                  ) : (
                    <>
                      <text x="150" y="127" fontSize="22" fontWeight="700" fill="#ff8f00" textAnchor="middle">100%</text>
                    </>
                  )}
                </svg>
              </div>

              {/* Legends list */}
              <div className="gauge-legends" style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%', marginTop: '16px', padding: '0 8px' }}>
                {categoriesPaths.map((cat) => (
                  <div 
                    key={cat.name} 
                    style={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'space-between', 
                      fontSize: '13px', 
                      fontWeight: '500',
                      cursor: 'pointer',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      backgroundColor: hoveredCategory?.name === cat.name ? 'rgba(0, 0, 0, 0.04)' : 'transparent',
                      transition: 'all 0.2s'
                    }}
                    onMouseEnter={() => setHoveredCategory(cat)}
                    onMouseLeave={() => setHoveredCategory(null)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '12px', height: '12px', borderRadius: '4px', backgroundColor: cat.color, display: 'inline-block' }} />
                      <span style={{ color: '#555555' }}>{cat.name}</span>
                    </div>
                    <span style={{ color: '#90a4ae', fontSize: '12px' }}>{cat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sales by Payment Method Breakdown */}
      {salesReport.salesByPaymentMethod && salesReport.salesByPaymentMethod.length > 0 && (
        <div className="dashboard-card-panel" style={{ marginTop: '20px', padding: '20px' }}>
          <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
            <h2 className="panel-title" style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CreditCard size={18} color="#2e7d32" />
              Sales by Payment Method
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
            {salesReport.salesByPaymentMethod.map((item, idx) => (
              <div 
                key={idx} 
                style={{ 
                  padding: '14px 16px', 
                  borderRadius: '10px', 
                  backgroundColor: '#f8fafc', 
                  border: '1px solid #e2e8f0' 
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                  {item.method || item.paymentMethod || item.name || `Method ${idx + 1}`}
                </div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#1e293b' }}>
                  {formatCurrency(item.totalSales || item.amount || item.sales || 0)}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                  {item.totalOrders !== undefined ? `${item.totalOrders} orders` : ''}
                  {item.percentage !== undefined ? ` • ${item.percentage}%` : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Products Report & Inventory Summary */}
      <div className="dashboard-card-panel" style={{ marginTop: '20px', padding: '20px' }}>
        <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
          <h2 className="panel-title" style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Package size={18} color="#2e7d32" />
            Products & Inventory Report
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '20px' }}>
          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>Total Products</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#14532d', marginTop: '4px' }}>
              {productsReport.summary.totalProducts ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>Active Products</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#15803d', marginTop: '4px' }}>
              {productsReport.summary.activeProducts ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fefce8', border: '1px solid #fef08a' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#854d0e' }}>Inactive Products</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#a16207', marginTop: '4px' }}>
              {productsReport.summary.inactiveProducts ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#9f1239' }}>Out of Stock</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#be123c', marginTop: '4px' }}>
              {productsReport.summary.outOfStockProducts ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Total Stock</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
              {productsReport.summary.totalStock ?? 0}
            </div>
          </div>
        </div>

        {/* Top Selling Products List if available */}
        {productsReport.topSellingProducts && productsReport.topSellingProducts.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#334155', marginBottom: '12px' }}>
              Top Selling Products
            </h3>
            <div style={{ overflowX: 'auto' }}>
              <table className="admins-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Product Name</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                    <th>Stock Left</th>
                  </tr>
                </thead>
                <tbody>
                  {productsReport.topSellingProducts.map((prod, pIdx) => (
                    <tr key={prod._id || pIdx}>
                      <td style={{ fontWeight: 600 }}>{prod.name || prod.productName || `Product #${pIdx + 1}`}</td>
                      <td>{prod.unitsSold || prod.quantity || prod.totalSales || 0}</td>
                      <td style={{ fontWeight: 600, color: '#2e7d32' }}>
                        {formatCurrency(prod.revenue || prod.totalRevenue || prod.amount || 0)}
                      </td>
                      <td>{prod.stock ?? prod.totalStock ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Orders Report & Performance Breakdown */}
      <div className="dashboard-card-panel" style={{ marginTop: '20px', padding: '20px' }}>
        <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
          <h2 className="panel-title" style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShoppingBag size={18} color="#2e7d32" />
            Orders & Fulfillment Report
          </h2>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '14px', marginBottom: '20px' }}>
          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#1e40af' }}>Total Orders</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#1e3a8a', marginTop: '4px' }}>
              {ordersReport.summary.totalOrders ?? 0}
            </div>
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
              Val: {formatCurrency(ordersReport.summary.totalOrderValue || 0)}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#166534' }}>Paid Orders</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803d', marginTop: '4px' }}>
              {ordersReport.summary.paidOrders ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fefce8', border: '1px solid #fef08a' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#854d0e' }}>Pending Payments</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#a16207', marginTop: '4px' }}>
              {ordersReport.summary.pendingPayments ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#fff1f2', border: '1px solid #fecdd3' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#9f1239' }}>Failed Payments</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#be123c', marginTop: '4px' }}>
              {ordersReport.summary.failedPayments ?? 0}
            </div>
          </div>

          <div style={{ padding: '14px 16px', borderRadius: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '12px', fontWeight: 600, color: '#475569' }}>Cancelled Orders</div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#334155', marginTop: '4px' }}>
              {ordersReport.summary.cancelledOrders ?? 0}
            </div>
          </div>
        </div>

        {/* Orders by Status Breakdown */}
        {ordersReport.ordersByStatus && ordersReport.ordersByStatus.length > 0 && (
          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 700, color: '#475569', marginBottom: '10px' }}>
              Orders by Status
            </h3>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {ordersReport.ordersByStatus.map((statusItem, sIdx) => (
                <div 
                  key={sIdx} 
                  style={{ 
                    padding: '8px 14px', 
                    borderRadius: '8px', 
                    backgroundColor: '#f1f5f9', 
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#334155' }}>
                    {statusItem.status || statusItem._id || statusItem.name || `Status ${sIdx + 1}`}:
                  </span>
                  <span style={{ fontWeight: 800, color: '#0f172a' }}>
                    {statusItem.count || statusItem.total || 0}
                  </span>
                  {statusItem.amount !== undefined && (
                    <span style={{ color: '#64748b' }}>({formatCurrency(statusItem.amount)})</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default Reports
