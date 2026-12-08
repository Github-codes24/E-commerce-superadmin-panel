import React, { useState, useEffect, useRef } from 'react'
import { 
  ShoppingCart, 
  CheckCircle2, 
  RefreshCw, 
  XCircle, 
  DollarSign, 
  AlertTriangle, 
  Package, 
  UserCheck, 
  ShieldAlert, 
  Layers, 
  CheckSquare, 
  Users, 
  UserMinus, 
  Store, 
  Tag, 
  Ticket, 
  Clock, 
  ChevronRight,
  TrendingUp,
  FileText,
  ShoppingBag,
  LayoutGrid,
  RotateCw,
  PackageX
} from 'lucide-react'
import {
  getDashboardStats,
  getAllAdmins,
  getAllCustomers,
  getAllProducts,
  getAllCategories,
  getAllVendors,
  getAllOffersCoupons,
  getAllOrders,
  getPaymentStats,
  getPaymentRevenue,
  updateOrderStatus
} from '../services/superAdminService'
import { resolveCustomerStatus } from './CustomersManagement'
import './Dashboard.css'

const extractArray = (res, keys = []) => {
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

const extractObject = (res) => {
  if (res?.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    if (res.data.data && typeof res.data.data === 'object' && !Array.isArray(res.data.data)) {
      return res.data.data
    }
    return res.data
  }
  if (res?.message && typeof res.message === 'object' && !Array.isArray(res.message)) {
    return res.message
  }
  if (res && typeof res === 'object' && !Array.isArray(res)) return res
  return null
}

const formatRelativeTime = (dateValue) => {
  if (!dateValue) return '—'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return String(dateValue)
  const diffMs = Date.now() - date.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

const formatTimestamp = (dateValue) => {
  if (!dateValue) return '—'
  const date = new Date(dateValue)
  if (Number.isNaN(date.getTime())) return String(dateValue)
  return date.toLocaleString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const STAT_TARGET_PAGES = {
  'total-orders': 'Order Management',
  'pending-orders': 'Order Management',
  'processing-orders': 'Order Management',
  'delivered-orders': 'Order Management',
  'cancelled-orders': 'Order Management',
  'total-products': 'Product Management',
  'active-products': 'Product Management',
  'inactive-products': 'Product Management',
  'outofstock-products': 'Product Management',
  'total-skus': 'Product Management',
  'low-stock': 'Product Management',
  'out-of-stock-inv': 'Product Management',
  'total-categories': 'Category Management',
  'total-customers': 'Customer Management',
  'active-customers': 'Customer Management',
  'blocked-customers': 'Customer Management',
  'total-vendors': 'Vendor Management',
  'active-vendors': 'Vendor Management',
  'inactive-vendors': 'Vendor Management',
  'total-admins': 'Admin Management',
  'active-admins': 'Admin Management',
  'total-offers': 'Offers & Coupons',
  'active-offers': 'Offers & Coupons',
  'total-coupons': 'Offers & Coupons',
  'active-coupons': 'Offers & Coupons',
  'total-revenue': 'Reports',
  'total-sales': 'Reports',
  'total-payments': 'Payment Monitoring',
  'success-payments': 'Payment Monitoring',
  'refunded-payments': 'Payment Monitoring'
}

function Dashboard({ onViewAllOrders, onNavigate }) {
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [acceptingOrder, setAcceptingOrder] = useState(false)
  const [statsData, setStatsData] = useState(null)
  const [productCounts, setProductCounts] = useState(null)
  const [adminCounts, setAdminCounts] = useState(null)
  const [customerCounts, setCustomerCounts] = useState(null)
  const [categoryCounts, setCategoryCounts] = useState(null)
  const [vendorCounts, setVendorCounts] = useState(null)
  const [offerCouponCounts, setOfferCouponCounts] = useState(null)
  const [orderSummaryCounts, setOrderSummaryCounts] = useState(null)
  const [paymentSummary, setPaymentSummary] = useState(null)
  const [recentOrders, setRecentOrders] = useState([])
  const [recentActivities, setRecentActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const fetchSeqRef = useRef(0)

  const fetchStats = async () => {
    const seq = ++fetchSeqRef.current
    try {
      setLoading(true)
      setError(null)

      const results = await Promise.allSettled([
        getDashboardStats(),
        getAllAdmins({ page: 1, limit: 1000 }),
        getAllCustomers({ page: 1, limit: 1000 }),
        getAllProducts({ page: 1, limit: 1000 }),
        getAllCategories({ page: 1, limit: 1000 }),
        getAllVendors({ page: 1, limit: 1000 }),
        getAllOffersCoupons({ limit: 1000 }),
        getAllOrders({ page: 1, limit: 100 }),
        getPaymentStats(),
        getPaymentRevenue()
      ])

      if (seq !== fetchSeqRef.current) return

      const [
        statsRes,
        adminsRes,
        custRes,
        prodRes,
        catRes,
        vendorRes,
        offerCouponRes,
        orderRes,
        payStatsRes,
        payRevRes
      ] = results

      const allFailed = results.every((r) => r.status === 'rejected')
      if (allFailed) {
        const firstErr = statsRes.reason
        setError(firstErr?.response?.data?.message || firstErr?.message || 'Failed to load dashboard data from server.')
        return
      }

      if (statsRes.status === 'fulfilled') {
        const parsed = extractObject(statsRes.value)
        if (parsed) setStatsData(parsed)
      }

      const activityFeed = []

      if (adminsRes.status === 'fulfilled') {
        const admins = extractArray(adminsRes.value, ['admins', 'users'])
        const total = Number(adminsRes.value?.pagination?.total ?? adminsRes.value?.data?.pagination?.total ?? admins.length)
        let active = 0
        let inactive = 0
        admins.forEach((admin) => {
          let status = 'active'
          if (admin.userId?.isActive !== undefined && admin.userId?.isActive !== null) {
            status = admin.userId.isActive ? 'active' : 'inactive'
          } else if (admin.isActive !== undefined && admin.isActive !== null) {
            status = admin.isActive ? 'active' : 'inactive'
          } else if (admin.userId?.userStatus) {
            status = String(admin.userId.userStatus).toLowerCase() === 'inactive' ? 'inactive' : 'active'
          } else if (admin.status && String(admin.status).toLowerCase() !== 'pending') {
            status = String(admin.status).toLowerCase() === 'inactive' ? 'inactive' : 'active'
          }
          if (status === 'active') active++
          else inactive++
        })
        setAdminCounts({ total, active, inactive })

        admins.slice(0, 2).forEach((admin, idx) => {
          const name = admin.fullName || admin.name || admin.userId?.name || admin.email || 'Admin'
          const approval = String(admin.approvalStatus || admin.status || '').toUpperCase()
          activityFeed.push({
            id: `admin-${admin._id || admin.id || idx}`,
            title: approval === 'PENDING' ? `Admin Approval Pending: ${name}` : `Admin Registered: ${name}`,
            rawDate: admin.updatedAt || admin.createdAt || admin.joinedOn,
            timestamp: formatTimestamp(admin.updatedAt || admin.createdAt || admin.joinedOn)
          })
        })
      }

      if (custRes.status === 'fulfilled') {
        const customers = extractArray(custRes.value, ['customers', 'users'])
        const total = Number(custRes.value?.pagination?.total ?? custRes.value?.data?.pagination?.total ?? customers.length)
        let active = 0
        let blocked = 0
        customers.forEach((c) => {
          const status = resolveCustomerStatus(c, {})
          if (status === 'active') active++
          else blocked++
        })
        setCustomerCounts({ total, active, blocked })

        if (customers[0]) {
          const c = customers[0]
          activityFeed.push({
            id: `cust-${c._id || c.id || 0}`,
            title: `Customer Account: ${c.fullName || c.name || c.email || 'Customer'}`,
            rawDate: c.updatedAt || c.createdAt,
            timestamp: formatTimestamp(c.updatedAt || c.createdAt)
          })
        }
      }

      if (prodRes.status === 'fulfilled') {
        const productsData = [...extractArray(prodRes.value, ['products'])]
        const totalPages = Number(prodRes.value?.pagination?.totalPages || prodRes.value?.data?.pagination?.totalPages || 1)
        for (let page = 2; page <= Math.min(totalPages, 25); page += 1) {
          const pageResponse = await getAllProducts({ page, limit: 1000 })
          if (seq !== fetchSeqRef.current) return
          productsData.push(...extractArray(pageResponse, ['products']))
        }

        let active = 0
        let inactive = 0
        let outOfStock = 0
        let lowStock = 0

        productsData.forEach((product) => {
          const status = String(product.status || '').toLowerCase()
          const stockValue = product.stockQuantity ?? product.stock ?? product.quantity ?? product.inventory?.quantity
          const stock = stockValue === undefined || stockValue === null ? Number.NaN : Number(stockValue)
          if (status === 'out-of-stock' || status === 'outofstock' || stock === 0) {
            outOfStock++
          } else if (status === 'inactive' || product.isActive === false) {
            inactive++
          } else {
            active++
            if (!Number.isNaN(stock) && stock > 0 && stock <= 10) {
              lowStock++
            }
          }
        })

        setProductCounts({
          total: productsData.length,
          active,
          inactive,
          outOfStock,
          lowStock
        })
      }

      if (catRes.status === 'fulfilled') {
        const cats = extractArray(catRes.value, ['categories'])
        const total = Number(
          catRes.value?.summary?.totalCategories ??
          catRes.value?.data?.summary?.totalCategories ??
          catRes.value?.pagination?.total ??
          catRes.value?.data?.pagination?.total ??
          cats.length
        )
        setCategoryCounts({ total })
      }

      if (vendorRes.status === 'fulfilled') {
        const vendors = extractArray(vendorRes.value, ['vendors'])
        const summary = vendorRes.value?.summary || vendorRes.value?.data?.summary
        const total = Number(summary?.totalVendors ?? vendorRes.value?.pagination?.total ?? vendors.length)
        let active = 0
        let inactive = 0
        if (summary?.activeVendors !== undefined && summary?.inactiveVendors !== undefined) {
          active = Number(summary.activeVendors)
          inactive = Number(summary.inactiveVendors)
        } else {
          vendors.forEach((v) => {
            const st = String(v.accountStatus || v.status || v.userId?.userStatus || '').toUpperCase()
            const isActive = v.isActive ?? v.userId?.isActive
            if (isActive === false || st === 'INACTIVE' || st === 'SUSPENDED' || st === 'BLOCKED') inactive++
            else active++
          })
        }
        setVendorCounts({ total, active, inactive })

        if (vendors[0]) {
          const v = vendors[0]
          const approval = String(v.approvalStatus || v.status || '').toUpperCase()
          activityFeed.push({
            id: `vendor-${v._id || v.id || 0}`,
            title: approval === 'PENDING'
              ? `Vendor Verification Pending: ${v.storeName || v.businessName || v.name || 'Vendor'}`
              : `Vendor Updated: ${v.storeName || v.businessName || v.name || 'Vendor'}`,
            rawDate: v.updatedAt || v.createdAt || v.joinedOn,
            timestamp: formatTimestamp(v.updatedAt || v.createdAt || v.joinedOn)
          })
        }
      }

      if (offerCouponRes.status === 'fulfilled') {
        const items = extractArray(offerCouponRes.value, ['offersCoupons', 'items', 'offers'])
        const offers = items.filter((item) => String(item.type || '').toUpperCase() === 'OFFER')
        const coupons = items.filter((item) => String(item.type || '').toUpperCase() === 'COUPON')
        const isItemActive = (item) => {
          const st = String(item.status || '').toUpperCase()
          return st ? st === 'ACTIVE' : Boolean(item.isActive)
        }
        setOfferCouponCounts({
          totalOffers: offers.length,
          activeOffers: offers.filter(isItemActive).length,
          totalCoupons: coupons.length,
          activeCoupons: coupons.filter(isItemActive).length
        })
      }

      if (orderRes.status === 'fulfilled') {
        const orders = extractArray(orderRes.value, ['orders'])
        const summary = orderRes.value?.summary || orderRes.value?.data?.summary
        let pending = 0
        let processing = 0
        let delivered = 0
        let cancelled = 0

        orders.forEach((o) => {
          const st = String(o.orderStatus || o.status || '').toLowerCase()
          if (st.includes('cancel') || st.includes('reject')) cancelled++
          else if (st.includes('deliver') || st.includes('complet')) delivered++
          else if (st.includes('process') || st.includes('pack') || st.includes('ship') || st.includes('transit') || st.includes('confirm')) processing++
          else pending++
        })

        setOrderSummaryCounts({
          total: Number(summary?.totalOrders ?? orderRes.value?.pagination?.total ?? orderRes.value?.data?.pagination?.total ?? orders.length),
          pending: Number(summary?.pendingOrders ?? pending),
          processing: Number(summary?.processingOrders ?? processing),
          delivered: Number(summary?.deliveredOrders ?? delivered),
          cancelled: Number(summary?.cancelledOrders ?? cancelled)
        })

        const mappedRecent = orders.slice(0, 5).map((o, idx) => {
          const rawId = o._id || o.id
          const displayId = o.orderNumber || o.orderId || (rawId ? `#${String(rawId).slice(-6).toUpperCase()}` : `#ORD_${idx + 1}`)
          const custObj = o.customerId || o.userId || o.customer
          const customerName =
            (custObj && typeof custObj === 'object' ? (custObj.fullName || custObj.name || custObj.email) : null) ||
            o.customerName ||
            o.shippingAddress?.fullName ||
            'Customer'
          const rawStatus = String(o.orderStatus || o.status || 'Pending')
          const statusNorm = rawStatus.toLowerCase().replace(/\s+/g, '-')
          const amountVal = Number(o.totalAmount ?? o.grandTotal ?? o.finalAmount ?? o.amount ?? 0)
          const itemsArr = Array.isArray(o.items) ? o.items : (Array.isArray(o.products) ? o.products : [])
          const itemsSummary = itemsArr.length > 0
            ? itemsArr.map((it) => `${it.productName || it.name || it.productId?.title || it.productId?.name || 'Item'} x ${it.quantity ?? it.qty ?? 1}`).join(', ')
            : '—'
          const addr = o.shippingAddress && typeof o.shippingAddress === 'object'
            ? [o.shippingAddress.addressLine1 || o.shippingAddress.street, o.shippingAddress.city, o.shippingAddress.state, o.shippingAddress.pincode].filter(Boolean).join(', ')
            : (typeof o.shippingAddress === 'string' ? o.shippingAddress : '—')

          return {
            rawId,
            id: displayId,
            customer: customerName,
            time: formatRelativeTime(o.createdAt || o.orderDate),
            amount: `₹ ${amountVal.toLocaleString('en-IN')}`,
            status: statusNorm,
            statusLabel: rawStatus,
            items: itemsSummary,
            payment: o.paymentMethod || o.paymentMode || '—',
            address: addr || '—'
          }
        })
        setRecentOrders(mappedRecent)

        orders.slice(0, 2).forEach((o, idx) => {
          activityFeed.push({
            id: `order-${o._id || o.id || idx}`,
            title: `Order ${o.orderNumber || o.orderId || ''} - ${o.orderStatus || o.status || 'Updated'}`.trim(),
            rawDate: o.updatedAt || o.createdAt || o.orderDate,
            timestamp: formatTimestamp(o.updatedAt || o.createdAt || o.orderDate)
          })
        })
      }

      const payStatsObj = payStatsRes.status === 'fulfilled' ? extractObject(payStatsRes.value) : null
      const payRevObj = payRevRes.status === 'fulfilled' ? extractObject(payRevRes.value) : null
      if (payStatsObj || payRevObj) {
        const rev = payRevObj?.totalRevenue ?? payRevObj?.revenue ?? payStatsObj?.totalRevenue ?? payStatsObj?.paidAmount ?? payStatsObj?.totalAmount ?? 0
        const sales = payRevObj?.netRevenue ?? payRevObj?.totalSales ?? payStatsObj?.totalSales ?? rev
        const totalPay = payStatsObj?.totalPayments ?? payStatsObj?.total ?? 0
        const successPay = payStatsObj?.paidCount ?? payStatsObj?.successPayments ?? payStatsObj?.completed ?? payStatsObj?.paid ?? 0
        const refundedPay = payStatsObj?.refundedCount ?? payStatsObj?.refundedPayments ?? payStatsObj?.refunded ?? 0
        setPaymentSummary({
          totalRevenue: Number(rev || 0),
          totalSales: Number(sales || 0),
          totalPayments: Number(totalPay || 0),
          successPayments: Number(successPay || 0),
          refundedPayments: Number(refundedPay || 0)
        })
      }

      activityFeed.sort((a, b) => {
        const ta = a.rawDate ? new Date(a.rawDate).getTime() : 0
        const tb = b.rawDate ? new Date(b.rawDate).getTime() : 0
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta)
      })
      setRecentActivities(activityFeed.slice(0, 5))
    } catch (err) {
      if (seq !== fetchSeqRef.current) return
      console.error('Failed to fetch dashboard stats:', err)
      setError(err?.response?.data?.message || 'Failed to fetch live stats')
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    fetchStats()
  }, [])

  const formatMetric = (primary, fallback = undefined) => {
    const val = primary !== undefined && primary !== null
      ? primary
      : (fallback !== undefined && fallback !== null ? fallback : null)
    if (val === null) return loading ? '...' : '0'
    const num = Number(val)
    return Number.isNaN(num) ? '0' : num.toLocaleString('en-IN')
  }

  const formatCurrencyMetric = (primary, fallback = undefined) => {
    const val = primary !== undefined && primary !== null
      ? primary
      : (fallback !== undefined && fallback !== null ? fallback : null)
    if (val === null) return loading ? '...' : '₹ 0'
    const num = Number(val)
    return Number.isNaN(num) ? '₹ 0' : `₹ ${num.toLocaleString('en-IN')}`
  }

  const statSections = [
    {
      title: "Orders",
      items: [
        { 
          id: 'total-orders', 
          label: 'Total Orders', 
          value: formatMetric(orderSummaryCounts?.total, statsData?.totalOrders), 
          icon: ShoppingBag, 
          colorClass: 'plum' 
        },
        { 
          id: 'pending-orders', 
          label: 'Pending Orders', 
          value: formatMetric(orderSummaryCounts?.pending, statsData?.pendingOrders), 
          icon: Clock, 
          colorClass: 'plum' 
        },
        { 
          id: 'processing-orders', 
          label: 'Processing Orders', 
          value: formatMetric(orderSummaryCounts?.processing, statsData?.processingOrders), 
          icon: Package, 
          colorClass: 'plum' 
        },
        { 
          id: 'delivered-orders', 
          label: 'Delivered Orders', 
          value: formatMetric(orderSummaryCounts?.delivered, statsData?.deliveredOrders), 
          icon: CheckCircle2, 
          colorClass: 'plum' 
        },
        { 
          id: 'cancelled-orders', 
          label: 'Cancelled Orders', 
          value: formatMetric(orderSummaryCounts?.cancelled, statsData?.cancelledOrders), 
          icon: XCircle, 
          colorClass: 'plum' 
        }
      ]
    },
    {
      title: "Products",
      items: [
        { 
          id: 'total-products', 
          label: 'Total Products', 
          value: formatMetric(productCounts?.total, statsData?.totalProducts), 
          icon: Package, 
          colorClass: 'plum',
          filterVal: 'all',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'active-products', 
          label: 'Active Products', 
          value: formatMetric(productCounts?.active, statsData?.activeProducts), 
          icon: CheckCircle2, 
          colorClass: 'plum',
          filterVal: 'active',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'inactive-products', 
          label: 'Inactive Products', 
          value: formatMetric(productCounts?.inactive, statsData?.inactiveProducts), 
          icon: Clock, 
          colorClass: 'plum',
          filterVal: 'inactive',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'outofstock-products', 
          label: 'Out Of Stock', 
          value: formatMetric(productCounts?.outOfStock, statsData?.outOfStockProducts), 
          icon: XCircle, 
          colorClass: 'plum',
          filterVal: 'out-of-stock',
          targetPage: 'Product Management',
          clickable: true
        }
      ]
    },
    {
      title: "Inventory",
      items: [
        { 
          id: 'total-skus', 
          label: 'Total SKUs', 
          value: formatMetric(productCounts?.total, statsData?.totalProducts), 
          icon: Package, 
          colorClass: 'plum' 
        },
        { 
          id: 'low-stock', 
          label: 'Low Stock', 
          value: formatMetric(productCounts?.lowStock, statsData?.lowStockProducts), 
          icon: Clock, 
          colorClass: 'plum' 
        },
        { 
          id: 'out-of-stock-inv', 
          label: 'Out of Stock', 
          value: formatMetric(productCounts?.outOfStock, statsData?.outOfStockProducts), 
          icon: XCircle, 
          colorClass: 'plum' 
        },
        { 
          id: 'total-categories', 
          label: 'Total Categories', 
          value: formatMetric(categoryCounts?.total, statsData?.totalCategories), 
          icon: Layers, 
          colorClass: 'plum' 
        }
      ]
    },
    {
      title: "Users & Vendors",
      items: [
        { 
          id: 'total-customers', 
          label: 'Total Customers', 
          value: formatMetric(customerCounts?.total, statsData?.totalCustomers), 
          icon: Users, 
          colorClass: 'plum',
          filterVal: 'all',
          clickable: true
        },
        { 
          id: 'active-customers', 
          label: 'Active Customers', 
          value: formatMetric(customerCounts?.active, statsData?.activeCustomers), 
          icon: UserCheck, 
          colorClass: 'plum',
          filterVal: 'active',
          clickable: true
        },
        { 
          id: 'blocked-customers', 
          label: 'Blocked Customers', 
          value: formatMetric(customerCounts?.blocked, statsData?.blockedCustomers), 
          icon: ShieldAlert, 
          colorClass: 'plum',
          filterVal: 'blocked',
          clickable: true
        },
        { 
          id: 'total-vendors', 
          label: 'Total Vendors', 
          value: formatMetric(vendorCounts?.total, statsData?.totalVendors), 
          icon: Store, 
          colorClass: 'plum' 
        },
        { 
          id: 'active-vendors', 
          label: 'Active Vendors', 
          value: formatMetric(vendorCounts?.active, statsData?.activeVendors), 
          icon: UserCheck, 
          colorClass: 'plum' 
        },
        { 
          id: 'inactive-vendors', 
          label: 'Inactive Vendors', 
          value: formatMetric(vendorCounts?.inactive, statsData?.inactiveVendors), 
          icon: UserMinus, 
          colorClass: 'plum' 
        },
        { 
          id: 'total-admins', 
          label: 'Total Admins', 
          value: formatMetric(adminCounts?.total, statsData?.totalAdmins), 
          icon: Users, 
          colorClass: 'plum' 
        },
        { 
          id: 'active-admins', 
          label: 'Active Admins', 
          value: formatMetric(adminCounts?.active, statsData?.activeAdmins), 
          icon: UserCheck, 
          colorClass: 'plum' 
        }
      ]
    },
    {
      title: "Offers & Coupons",
      items: [
        { id: 'total-offers', label: 'Total Offers', value: formatMetric(offerCouponCounts?.totalOffers, statsData?.totalOffers), icon: Tag, colorClass: 'plum' },
        { id: 'active-offers', label: 'Active Offers', value: formatMetric(offerCouponCounts?.activeOffers, statsData?.activeOffers), icon: CheckCircle2, colorClass: 'plum' },
        { id: 'total-coupons', label: 'Total Coupons', value: formatMetric(offerCouponCounts?.totalCoupons, statsData?.totalCoupons), icon: Ticket, colorClass: 'plum' },
        { id: 'active-coupons', label: 'Active Coupons', value: formatMetric(offerCouponCounts?.activeCoupons, statsData?.activeCoupons), icon: Clock, colorClass: 'plum' }
      ]
    },
    {
      title: "Reports & Payments",
      items: [
        { id: 'total-revenue', label: 'Total Revenue', value: formatCurrencyMetric(paymentSummary?.totalRevenue, statsData?.totalRevenue), icon: TrendingUp, colorClass: 'plum' },
        { id: 'total-sales', label: 'Total Sales', value: formatCurrencyMetric(paymentSummary?.totalSales, statsData?.totalSales), icon: FileText, colorClass: 'plum' },
        { id: 'total-payments', label: 'Total Payments', value: formatMetric(paymentSummary?.totalPayments, statsData?.totalPayments), icon: DollarSign, colorClass: 'plum' },
        { id: 'success-payments', label: 'Success Payments', value: formatMetric(paymentSummary?.successPayments, statsData?.successPayments), icon: CheckCircle2, colorClass: 'plum' },
        { id: 'refunded-payments', label: 'Refunded Payments', value: formatMetric(paymentSummary?.refundedPayments, statsData?.refundedPayments), icon: AlertTriangle, colorClass: 'plum' }
      ]
    }
  ]

  const handleAcceptOrder = async () => {
    if (!selectedOrder?.rawId) {
      setSelectedOrder(null)
      return
    }
    try {
      setAcceptingOrder(true)
      await updateOrderStatus(selectedOrder.rawId, 'Confirmed')
      setSelectedOrder(null)
      await fetchStats()
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to update order status.')
    } finally {
      setAcceptingOrder(false)
    }
  }

  return (
    <div className="dashboard-view">
      <div className="welcome-header">
        <div>
          <h1>Dashboard</h1>
          <p>Overview of all panel modules and live metrics.</p>
        </div>
        <button 
          className="dashboard-refresh-btn" 
          onClick={fetchStats} 
          disabled={loading}
          title="Refresh Dashboard Stats"
        >
          <RotateCw size={15} className={loading ? 'spin-icon' : ''} />
          <span>{loading ? 'Fetching...' : 'Refresh Stats'}</span>
        </button>
      </div>

      {error && (
        <div
          style={{
            marginBottom: '18px',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            fontSize: '13px'
          }}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchStats}
            style={{
              background: '#fff',
              border: '1px solid #fca5a5',
              color: '#991b1b',
              borderRadius: '6px',
              padding: '4px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 600
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Render all metrics grouped by section */}
      {statSections.map((section, idx) => (
        <div key={idx} className="dashboard-section-block" style={{ marginBottom: '28px' }}>
          <h2 className="section-subtitle" style={{ fontSize: '16px', fontWeight: '600', marginBottom: '14px', color: '#0f172a' }}>
            {section.title}
          </h2>
          <div className="stats-grid">
            {section.items.map((stat) => {
              const Icon = stat.icon
              const handleStatClick = () => {
                const targetPage = stat.targetPage || STAT_TARGET_PAGES[stat.id]
                if (stat.filterVal !== undefined && targetPage === 'Product Management') {
                  try {
                    sessionStorage.setItem('products_initial_filter', stat.filterVal)
                  } catch {}
                } else if (stat.filterVal !== undefined) {
                  try {
                    sessionStorage.setItem('customers_initial_filter', stat.filterVal)
                  } catch {}
                }
                if (targetPage && onNavigate) {
                  onNavigate(targetPage)
                }
              }

              return (
                <button
                  type="button"
                  key={stat.id}
                  className="stat-card-new clickable"
                  onClick={handleStatClick}
                  title={`Click to view ${stat.label}`}
                >
                  <div className={`stat-icon-new ${stat.colorClass}`}>
                    <Icon />
                  </div>
                  <div className="stat-info-new">
                    <span className="stat-label-new">{stat.label}</span>
                    <span className="stat-value-new">{stat.value}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      ))}

      {/* Columns: Recent Orders & Recent Activities */}
      <div className="dashboard-grid-columns">
        {/* Recent Orders Panel */}
        <div className="dashboard-card-panel">
          <div className="panel-header-row">
            <h2 className="panel-title">Recent Orders</h2>
            <button className="panel-link-btn" aria-label="View all orders" onClick={onViewAllOrders}>
              <ChevronRight />
            </button>
          </div>

          <div className="orders-list">
            {recentOrders.length === 0 ? (
              <div style={{ padding: '20px 0', color: '#78909c', fontSize: '13px', textAlign: 'center' }}>
                {loading ? 'Loading recent orders...' : 'No recent orders found.'}
              </div>
            ) : (
              recentOrders.map((order) => (
                <div 
                  key={order.rawId || order.id} 
                  className="order-row-item interactive-order" 
                  onClick={() => setSelectedOrder(order)}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="order-meta-info">
                    <div className="order-number">{order.id}</div>
                    <div className="order-customer">{order.customer}</div>
                    <div className="order-time">{order.time}</div>
                  </div>
                  <div className="order-finance-status">
                    <div className="order-amount">{order.amount}</div>
                    <span className={`order-badge ${order.status}`}>
                      {order.statusLabel}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activities Panel */}
        <div className="dashboard-card-panel">
          <div className="panel-header-row">
            <h2 className="panel-title">Recent Activities</h2>
          </div>
          <p style={{ fontSize: '12px', color: '#78909c', marginBottom: '16px' }}>
            Check Recent Activities
          </p>

          <div className="activities-list">
            {recentActivities.length === 0 ? (
              <div style={{ padding: '20px 0', color: '#78909c', fontSize: '13px', textAlign: 'center' }}>
                {loading ? 'Loading recent activities...' : 'No recent activity recorded.'}
              </div>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="activity-item">
                  <div className="activity-title">{act.title}</div>
                  <div className="activity-timestamp">{act.timestamp}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Interactive Order Details Modal */}
      {selectedOrder && (
        <div className="modal-overlay" onClick={() => setSelectedOrder(null)}>
          <div className="modal-card order-detail-modal" style={{ width: '450px' }} onClick={(e) => e.stopPropagation()}>
            <h3 className="modal-title">Order Details: {selectedOrder.id}</h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', margin: '20px 0', fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#78909c' }}>Customer Name</span>
                <span style={{ fontWeight: '600' }}>{selectedOrder.customer}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#78909c' }}>Order Date/Time</span>
                <span>{selectedOrder.time}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#78909c' }}>Total Amount</span>
                <span style={{ fontWeight: '700', color: '#000000' }}>{selectedOrder.amount}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#78909c' }}>Status</span>
                <span className={`order-badge ${selectedOrder.status}`}>{selectedOrder.statusLabel}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#78909c' }}>Payment Mode</span>
                <span>{selectedOrder.payment}</span>
              </div>
              <div style={{ borderTop: '1px solid #eee', margin: '8px 0' }} />
              <div>
                <span style={{ color: '#78909c', display: 'block', marginBottom: '4px' }}>Ordered Items</span>
                <span style={{ fontWeight: '500' }}>{selectedOrder.items}</span>
              </div>
              <div style={{ marginTop: '4px' }}>
                <span style={{ color: '#78909c', display: 'block', marginBottom: '4px' }}>Delivery Address</span>
                <span>{selectedOrder.address}</span>
              </div>
            </div>

            <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button 
                type="button" 
                className="modal-btn cancel-btn" 
                onClick={() => setSelectedOrder(null)}
              >
                Close
              </button>
              <button 
                type="button" 
                className="modal-btn submit-btn" 
                disabled={acceptingOrder}
                onClick={handleAcceptOrder}
              >
                {acceptingOrder ? 'Updating...' : 'Accept Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard
