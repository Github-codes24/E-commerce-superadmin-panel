import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  Search,
  ChevronDown,
  Eye,
  ChevronLeft,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Loader2,
  RotateCw,
  X,
  AlertCircle,
} from 'lucide-react'
import { getAllPayments, getPaymentStats, getFailedPayments, getPendingPayments, getPaymentRevenue, getPaymentByOrderId, deletePayment } from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './PaymentMonitoring.css'

/* ─────────────────────────────────────────
   Mock Data Fallback
───────────────────────────────────────── */
const INITIAL_PAYMENTS = [
  {
    id: 1,
    srNo: 1,
    paymentId: 'Pay_101',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'Apple Pay',
    date: '12 May 2026',
    time: '01:00 PM',
    status: 'Success',
    amount: '₹5000',
    productName: 'Sony Camera',
    productSize: 'Free Size',
    productColor: 'Black',
    qty: 1,
    productPrice: '₹ 7,198',
    totalAmount: '₹ 7,213',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 2,
    srNo: 2,
    paymentId: 'Pay_102',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'Apple Pay',
    date: '12 May 2026',
    time: '01:00 PM',
    status: 'Refund',
    amount: '₹5000',
    productName: 'Sony Camera',
    productSize: 'Free Size',
    productColor: 'Black',
    qty: 1,
    productPrice: '₹ 7,198',
    totalAmount: '₹ 7,213',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 3,
    srNo: 3,
    paymentId: 'Pay_103',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'COD',
    date: '12 May 2026',
    time: '02:30 PM',
    status: 'Success',
    amount: '₹3200',
    productName: 'Leather Jacket',
    productSize: 'L',
    productColor: 'Brown',
    qty: 1,
    productPrice: '₹ 3,150',
    totalAmount: '₹ 3,200',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 4,
    srNo: 4,
    paymentId: 'Pay_104',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'UPI',
    date: '12 May 2026',
    time: '04:15 PM',
    status: 'Success',
    amount: '₹1500',
    productName: 'Smart Band',
    productSize: 'M',
    productColor: 'Blue',
    qty: 1,
    productPrice: '₹ 1,450',
    totalAmount: '₹ 1,500',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 5,
    srNo: 5,
    paymentId: 'Pay_105',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'Net Banking',
    date: '13 May 2026',
    time: '11:00 AM',
    status: 'Success',
    amount: '₹8900',
    productName: 'Gaming Mouse',
    productSize: 'Free Size',
    productColor: 'RGB',
    qty: 1,
    productPrice: '₹ 8,700',
    totalAmount: '₹ 8,900',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 6,
    srNo: 6,
    paymentId: 'Pay_106',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'Credit Card',
    date: '13 May 2026',
    time: '05:45 PM',
    status: 'Refund',
    amount: '₹4200',
    productName: 'Wireless Earbuds',
    productSize: 'Free Size',
    productColor: 'White',
    qty: 1,
    productPrice: '₹ 4,100',
    totalAmount: '₹ 4,200',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 7,
    srNo: 7,
    paymentId: 'Pay_107',
    orderId: 'Order#28456876',
    customerName: 'John Doe',
    customerPhone: '9875663201',
    customerEmail: 'johndoe@gmail.com',
    method: 'Debit Card',
    date: '14 May 2026',
    time: '09:10 AM',
    status: 'Success',
    amount: '₹2100',
    productName: 'Fitness Tracker',
    productSize: 'S',
    productColor: 'Pink',
    qty: 1,
    productPrice: '₹ 2,050',
    totalAmount: '₹ 2,100',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
  },
  {
    id: 8,
    srNo: 8,
    paymentId: 'Pay_108',
    orderId: 'Order#28456876',
    customerName: 'Emma Watson',
    customerPhone: '9876543210',
    customerEmail: 'emma@gmail.com',
    method: 'Net Banking',
    date: '14 May 2026',
    time: '03:20 PM',
    status: 'Success',
    amount: '₹12500',
    productName: 'Mechanical Keyboard',
    productSize: 'Full',
    productColor: 'Black',
    qty: 1,
    productPrice: '₹ 12,300',
    totalAmount: '₹ 12,500',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=150&h=150',
  },
]

/* ─────────────────────────────────────────
   Helper Formatters
───────────────────────────────────────── */
const formatDate = (dateStr) => {
  if (!dateStr || dateStr === '-') return '-'
  const dateObj = new Date(dateStr)
  if (isNaN(dateObj.getTime())) return dateStr
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`
}

const formatTime = (timeStr) => {
  if (!timeStr || timeStr === '-') return ''
  const dateObj = new Date(timeStr)
  if (isNaN(dateObj.getTime())) return timeStr
  let hours = dateObj.getHours()
  const minutes = dateObj.getMinutes().toString().padStart(2, '0')
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12
  hours = hours ? hours : 12
  return `${hours.toString().padStart(2, '0')}:${minutes} ${ampm}`
}

const formatCurrency = (val) => {
  if (val === undefined || val === null || val === '') return '₹0'
  if (typeof val === 'string' && (val.includes('₹') || val.includes('$'))) return val
  const num = Number(val)
  if (isNaN(num)) return `₹${val}`
  return `₹${num.toLocaleString('en-IN')}`
}

/* ─────────────────────────────────────────
   View Details Page Component
───────────────────────────────────────── */
function ViewPaymentDetail({ payment, onBack }) {
  return (
    <div className="view-payment-detail-container">
      {/* Detail Header */}
      <div className="view-payment-header">
        <button className="back-circle-btn" onClick={onBack} aria-label="Back to payments list">
          <ChevronLeft style={{ width: '18px', height: '18px' }} />
        </button>
        <h2>View Payment</h2>
      </div>

      <div className="payment-detail-main-layout">
        {/* Customer Top Card */}
        <div className="payment-customer-banner-card">
          <div className="customer-avatar-meta-left">
            <img src={payment.avatar} alt={payment.customerName} className="customer-detail-avatar-img" />
            <div className="customer-avatar-info">
              <h3>{payment.customerName}</h3>
              <p>Mobile Number : {payment.customerPhone}</p>
              <p>Email ID : {payment.customerEmail}</p>
            </div>
          </div>
          <span className={`payment-status-badge ${payment.status.toLowerCase()}`}>
            {payment.status}
          </span>
        </div>

        {/* Transaction Information Card */}
        <div className="payment-info-card">
          <h3>Transaction Information</h3>
          <div className="payment-details-table">
            <div className="payment-detail-row">
              <span className="info-label">Payment ID :</span>
              <span className="info-value">{payment.paymentId}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Amount Paid :</span>
              <span className="info-value">{payment.amount}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Payment Date :</span>
              <span className="info-value">{payment.date} {payment.time}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Payment Method :</span>
              <span className="info-value">{payment.method}</span>
            </div>
          </div>
        </div>

        {/* Order Details Card */}
        <div className="payment-info-card">
          <h3>Order Details</h3>
          <div className="payment-details-table">
            <div className="payment-detail-row">
              <span className="info-label">Order ID :</span>
              <span className="info-value">{payment.orderId}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Product :</span>
              <span className="info-value">{payment.productName}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Size :</span>
              <span className="info-value">{payment.productSize}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Color :</span>
              <span className="info-value">{payment.productColor}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Qty :</span>
              <span className="info-value">{payment.qty}</span>
            </div>
            <div className="payment-detail-row">
              <span className="info-label">Price :</span>
              <span className="info-value">{payment.productPrice}</span>
            </div>
            <div className="payment-detail-row highlight">
              <span className="info-label">Total Amount :</span>
              <span className="info-value">{payment.totalAmount}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─────────────────────────────────────────
   Main Component
───────────────────────────────────────── */
const extractPaymentObject = (res) => {
  if (!res || typeof res !== 'object') return null
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    return res.data.data && typeof res.data.data === 'object' && !Array.isArray(res.data.data) ? res.data.data : res.data
  }
  if (res.message && typeof res.message === 'object' && !Array.isArray(res.message)) {
    return res.message
  }
  return res
}

const extractPaymentsArray = (res) => {
  const candidates = [
    res?.data?.payments,
    res?.data?.data?.payments,
    res?.message?.payments,
    res?.payments,
    res?.data?.items,
    res?.data,
    res?.message,
    res
  ]
  return candidates.find(Array.isArray) || []
}

const resolveOrderIdentifierText = (item, fallbackIndex) => {
  const ordObj = typeof item.orderId === 'object' && item.orderId !== null
    ? item.orderId
    : (typeof item.order === 'object' && item.order !== null ? item.order : null)
  const rawOrder =
    item.orderNumber ||
    ordObj?.orderNumber ||
    ordObj?.orderId ||
    ordObj?._id ||
    ordObj?.id ||
    (typeof item.orderId === 'string' && item.orderId) ||
    (typeof item.order === 'string' && item.order) ||
    ''
  if (!rawOrder) return `Order#${fallbackIndex + 1}`
  const s = String(rawOrder)
  return s.startsWith('Order#') || s.startsWith('#') ? s : `Order#${s}`
}

const mapPaymentRecord = (item, srNo, forcedStatus = null, idPrefix = 'pay') => {
  const rawStatus = forcedStatus || (item.status || 'Pending').toString()
  const capitalizedStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase()
  const createdDate = item.createdAt || item.paymentDate || item.date || item.updatedAt
  const firstOrderItem = item.order?.items?.[0] || item.orderId?.items?.[0] || {}
  return {
    id: item._id || item.id || `${idPrefix}-${srNo}`,
    _id: item._id || item.id,
    srNo,
    paymentId: item.paymentId || item.transactionId || item.transactionNo || item._id || `Pay_${srNo}`,
    orderId: resolveOrderIdentifierText(item, srNo - 1),
    customerName: item.customerName || item.customer?.fullName || item.customer?.name || item.user?.fullName || item.user?.name || item.userName || '—',
    customerPhone: item.customerPhone || item.customer?.mobile || item.customer?.phone || item.user?.mobile || item.user?.phone || '—',
    customerEmail: item.customerEmail || item.customer?.email || item.user?.email || '—',
    method: item.method || item.paymentMethod || item.paymentMode || 'Online',
    date: item.date ? item.date : formatDate(createdDate),
    time: item.time ? item.time : formatTime(createdDate),
    status: capitalizedStatus,
    amount: formatCurrency(item.amount ?? item.totalAmount ?? 0),
    productName: item.productName || item.product?.name || firstOrderItem?.name || firstOrderItem?.productName || '—',
    productSize: item.productSize || item.size || '—',
    productColor: item.productColor || item.color || '—',
    qty: item.qty || item.quantity || 1,
    productPrice: formatCurrency(item.productPrice ?? item.price ?? item.amount ?? 0),
    totalAmount: formatCurrency(item.totalAmount ?? item.amount ?? 0),
    avatar: item.avatar || item.customer?.avatar || item.customer?.profileImage || item.user?.avatar || '',
    raw: item,
  }
}

function PaymentMonitoring() {
  const [paymentsList, setPaymentsList] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const fetchSeqRef = useRef(0)
  const viewSeqRef = useRef(0)

  // Sliced Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [selectedPaymentIds, setSelectedPaymentIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  // Selected payment for detail view
  const [viewedPayment, setViewedPayment] = useState(null)

  // API states
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)
  const [paymentStats, setPaymentStats] = useState(null)
  const [paymentSummary, setPaymentSummary] = useState(null)
  const [pendingApiStats, setPendingApiStats] = useState(null)
  const [paymentRevenue, setPaymentRevenue] = useState(null)

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev))
    }, 4000)
  }

  // Fetch payments, stats, failed, pending payments, and revenue from API
  const fetchPayments = useCallback(async (showToastNotice = false) => {
    const seq = ++fetchSeqRef.current
    setLoading(true)
    setFetchError(null)
    try {
      const [paymentsRes, statsRes, failedRes, pendingRes, revenueRes] = await Promise.allSettled([
        getAllPayments({ page: 1, limit: 1000 }),
        getPaymentStats(),
        getFailedPayments({ page: 1, limit: 1000 }),
        getPendingPayments({ page: 1, limit: 1000 }),
        getPaymentRevenue(),
      ])

      if (seq !== fetchSeqRef.current) return

      const allFailed = [paymentsRes, statsRes, failedRes, pendingRes, revenueRes].every(r => r.status === 'rejected')
      if (allFailed) {
        const firstErr = paymentsRes.reason || statsRes.reason
        throw firstErr || new Error('Failed to fetch payments from server.')
      }

      let response = null
      let allMappedPayments = []
      let extractedSummary = null

      if (paymentsRes.status === 'fulfilled') {
        response = paymentsRes.value
        const rawPayments = extractPaymentsArray(response)
        allMappedPayments = rawPayments.map((item, index) => mapPaymentRecord(item, index + 1))
        extractedSummary =
          response?.data?.summary ||
          response?.summary ||
          response?.data?.data?.summary ||
          null
      }

      if (pendingRes.status === 'fulfilled') {
        const pendingDataObj = extractPaymentObject(pendingRes.value)
        const rawPendingList = extractPaymentsArray(pendingRes.value)

        if (pendingDataObj && typeof pendingDataObj === 'object' && pendingDataObj.count !== undefined) {
          setPendingApiStats({
            count: pendingDataObj.count,
            totalAmount: pendingDataObj.totalAmount,
          })
        }

        if (rawPendingList.length > 0) {
          const existingIds = new Set(allMappedPayments.map((p) => p._id || p.id || p.paymentId))
          const mappedPending = rawPendingList
            .filter((item) => !existingIds.has(item._id || item.id || item.paymentId))
            .map((item) => mapPaymentRecord(item, allMappedPayments.length + 1, 'Pending', 'pay-pending'))
          allMappedPayments = [...allMappedPayments, ...mappedPending]
        }
      }

      if (failedRes.status === 'fulfilled') {
        const rawFailedList = extractPaymentsArray(failedRes.value)

        if (rawFailedList.length > 0) {
          const existingIds = new Set(allMappedPayments.map((p) => p._id || p.id || p.paymentId))
          const mappedFailed = rawFailedList
            .filter((item) => !existingIds.has(item._id || item.id || item.paymentId))
            .map((item) => mapPaymentRecord(item, allMappedPayments.length + 1, 'Failed', 'pay-failed'))
          allMappedPayments = [...allMappedPayments, ...mappedFailed]
        }
      }

      if (revenueRes.status === 'fulfilled') {
        const revData = extractPaymentObject(revenueRes.value)
        if (revData && typeof revData === 'object') {
          setPaymentRevenue(revData)
          if (!extractedSummary && revData.summary && typeof revData.summary === 'object') {
            extractedSummary = revData.summary
          }
        }
      }

      // Re-index serial numbers sequentially after merging
      const reindexed = allMappedPayments.map((p, idx) => ({ ...p, srNo: idx + 1 }))
      setPaymentsList(reindexed)

      if (statsRes.status === 'fulfilled') {
        const statsData = extractPaymentObject(statsRes.value)
        if (statsData && typeof statsData === 'object') {
          const statsInnerSummary =
            statsRes.value?.data?.summary ||
            statsRes.value?.summary ||
            statsData.summary ||
            statsData
          setPaymentStats(statsData)
          if (!extractedSummary && statsInnerSummary && typeof statsInnerSummary === 'object') {
            extractedSummary = statsInnerSummary
          }
        }
      }
      setPaymentSummary(extractedSummary && typeof extractedSummary === 'object' ? extractedSummary : null)

      if (showToastNotice) {
        const successMsg = typeof response?.message === 'string'
          ? response.message
          : (typeof statsRes.value?.message === 'string' ? statsRes.value.message : 'Payments data fetched successfully')
        showToast(successMsg, 'success')
      }
    } catch (err) {
      if (seq !== fetchSeqRef.current) return
      console.error('Error fetching payments:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to fetch payments'
      setFetchError(errorMsg)
      setPaymentsList([])
      if (showToastNotice) {
        showToast(errorMsg, 'error')
      }
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    fetchPayments(false)
  }, [fetchPayments])

  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter])

  // Status check helper functions
  const isPaidPayment = (status) => {
    if (!status) return false
    const s = String(status).trim().toLowerCase()
    return s === 'success' || s === 'paid' || s === 'completed' || s === 'captured' || s === 'settled' || s === 'confirmed' || s === 'approved' || s === 'successful'
  }

  const isPendingPayment = (status) => {
    if (!status) return false
    const s = String(status).trim().toLowerCase()
    return s === 'pending' || s === 'processing' || s === 'in progress' || s === 'initiated' || s === 'created'
  }

  const isFailedPayment = (status) => {
    if (!status) return false
    const s = String(status).trim().toLowerCase()
    return s === 'failed' || s === 'refund' || s === 'refunded' || s === 'cancelled' || s === 'rejected' || s === 'declined' || s === 'error'
  }

  // Table-based counts & sums
  const tablePaidPayments = paymentsList.filter((p) => isPaidPayment(p.status))
  const tablePaidCount = tablePaidPayments.length

  const tablePaidAmountSum = tablePaidPayments.reduce((sum, p) => {
    const rawVal = p.raw?.amount ?? p.raw?.totalAmount ?? p.amount ?? p.totalAmount ?? 0
    const num = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(/[^0-9.-]+/g, ''))
    return sum + (isNaN(num) ? 0 : num)
  }, 0)

  const tablePendingPayments = paymentsList.filter((p) => isPendingPayment(p.status))
  const tablePendingCount = tablePendingPayments.length

  const tablePendingAmountSum = tablePendingPayments.reduce((sum, p) => {
    const rawVal = p.raw?.amount ?? p.raw?.totalAmount ?? p.amount ?? p.totalAmount ?? 0
    const num = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(/[^0-9.-]+/g, ''))
    return sum + (isNaN(num) ? 0 : num)
  }, 0)

  const tableFailedPayments = paymentsList.filter((p) => isFailedPayment(p.status))
  const tableFailedCount = tableFailedPayments.length

  const tableFailedAmountSum = tableFailedPayments.reduce((sum, p) => {
    const rawVal = p.raw?.amount ?? p.raw?.totalAmount ?? p.amount ?? p.totalAmount ?? 0
    const num = typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal).replace(/[^0-9.-]+/g, ''))
    return sum + (isNaN(num) ? 0 : num)
  }, 0)

  // API Stats extraction (handles multiple shapes: paymentStats.paid.count, paymentStats.paidCount, paymentStats.paid, paymentStats.successCount, etc.)
  const getApiCount = (stats, keys) => {
    if (!stats || typeof stats !== 'object') return undefined
    for (const k of keys) {
      if (stats[k] !== undefined && stats[k] !== null) {
        if (typeof stats[k] === 'number') return stats[k]
        if (typeof stats[k]?.count === 'number') return stats[k].count
        if (typeof stats[k]?.total === 'number') return stats[k].total
        const n = parseInt(stats[k], 10)
        if (!isNaN(n)) return n
      }
    }
    return undefined
  }

  const getApiAmount = (stats, amountKeys = [], nestedObjKeys = []) => {
    if (!stats || typeof stats !== 'object') return undefined
    for (const k of amountKeys) {
      if (stats[k] !== undefined && stats[k] !== null && typeof stats[k] !== 'object') {
        const n = typeof stats[k] === 'number' ? stats[k] : parseFloat(String(stats[k]).replace(/[^0-9.-]+/g, ''))
        if (!isNaN(n)) return n
      }
    }
    for (const k of nestedObjKeys) {
      const val = stats[k]
      if (val && typeof val === 'object') {
        const sub = val.amount ?? val.totalAmount
        if (sub !== undefined && sub !== null) {
          const n = Number(sub)
          if (!isNaN(n)) return n
        }
      }
    }
    return undefined
  }

  const resolvedStats = paymentSummary || paymentStats?.summary || paymentStats || null

  const apiPaidCount = getApiCount(resolvedStats, ['paidPayments', 'paid', 'success', 'successful', 'completed', 'paidCount', 'successCount'])
  const apiPaidAmount = getApiAmount(resolvedStats, ['paidAmount', 'successAmount', 'totalPaidAmount'], ['paid', 'success'])

  const apiPendingCount =
    getApiCount(resolvedStats, ['pendingPayments', 'pending', 'pendingCount']) ??
    getApiCount(paymentStats, ['pendingPayments', 'pending', 'pendingCount']) ??
    (pendingApiStats?.count !== undefined ? Number(pendingApiStats.count) : undefined)
  const apiPendingAmount =
    getApiAmount(resolvedStats, ['pendingAmount', 'totalPendingAmount'], ['pending']) ??
    getApiAmount(paymentStats, ['pendingAmount', 'totalPendingAmount'], ['pending']) ??
    (pendingApiStats?.totalAmount !== undefined ? Number(pendingApiStats.totalAmount) : undefined)

  const apiFailedCount = getApiCount(resolvedStats, ['failedOrRefundCount', 'failedPayments', 'failed', 'refund', 'refunded', 'failedCount', 'refundCount'])
  const apiFailedAmount = getApiAmount(resolvedStats, ['failedOrRefundAmount', 'failedAmount', 'refundAmount', 'totalFailedAmount'], ['failed', 'refund'])

  // Total Payments Count: prefer authoritative summary/stats count over local table fallback
  const apiTotalPayments = getApiCount(resolvedStats, ['totalPayments', 'totalTransactions'])
  const totalPaymentsCount =
    apiTotalPayments !== undefined && !isNaN(apiTotalPayments)
      ? apiTotalPayments
      : (paymentRevenue?.totalTransactions !== undefined
          ? Number(paymentRevenue.totalTransactions)
          : paymentsList.length)

  // Total Revenue Amount: respect explicit 0 from summary/revenue/stats endpoints
  const totalRevenueNumeric =
    resolvedStats?.totalRevenue !== undefined && resolvedStats?.totalRevenue !== null
      ? Number(resolvedStats.totalRevenue)
      : (paymentRevenue?.totalRevenue !== undefined && paymentRevenue?.totalRevenue !== null
          ? Number(paymentRevenue.totalRevenue)
          : (paymentStats?.totalAmount !== undefined && paymentStats?.totalAmount !== null
              ? Number(paymentStats.totalAmount)
              : tablePaidAmountSum))

  const totalRevenueAmount = formatCurrency(Number.isNaN(totalRevenueNumeric) ? 0 : totalRevenueNumeric)

  // Average Transaction Amount
  const rawAvg =
    resolvedStats?.averagePaymentAmount !== undefined && resolvedStats?.averagePaymentAmount !== null
      ? Number(resolvedStats.averagePaymentAmount)
      : (paymentRevenue?.averageTransaction !== undefined ? Number(paymentRevenue.averageTransaction) : null)
  const averageTransactionAmount = rawAvg !== null && !Number.isNaN(rawAvg)
    ? formatCurrency(rawAvg)
    : (totalPaymentsCount > 0 && totalRevenueNumeric > 0
        ? formatCurrency(Math.round(totalRevenueNumeric / totalPaymentsCount))
        : null)

  // Paid Payments Count & Amount
  const totalPaidCount = apiPaidCount !== undefined && !isNaN(apiPaidCount) ? apiPaidCount : tablePaidCount

  const paidAmountNumeric = apiPaidAmount !== undefined && !isNaN(apiPaidAmount) ? apiPaidAmount : tablePaidAmountSum

  const totalPaidAmount = formatCurrency(paidAmountNumeric)

  // Failed / Refund Payments Count & Amount
  const totalFailedCount = apiFailedCount !== undefined && !isNaN(apiFailedCount) ? apiFailedCount : tableFailedCount

  const failedAmountNumeric = apiFailedAmount !== undefined && !isNaN(apiFailedAmount) ? apiFailedAmount : tableFailedAmountSum

  const totalFailedAmount = formatCurrency(failedAmountNumeric)

  // Pending Payments Count & Amount: prefer backend summary (e.g. excludes cancelled pending orders)
  const totalPendingCount = apiPendingCount !== undefined && !isNaN(apiPendingCount) ? apiPendingCount : tablePendingCount

  const pendingAmountNumeric = apiPendingAmount !== undefined && !isNaN(apiPendingAmount) ? apiPendingAmount : tablePendingAmountSum

  const totalPendingAmount = formatCurrency(pendingAmountNumeric)

  // Filter logic
  const filteredPayments = paymentsList.filter((p) => {
    const q = searchQuery.toLowerCase().trim()
    const matchesSearch =
      !q ||
      (p.paymentId || '').toLowerCase().includes(q) ||
      (p.customerName || '').toLowerCase().includes(q) ||
      (p.orderId || '').toLowerCase().includes(q) ||
      (p.method || '').toLowerCase().includes(q) ||
      (p.amount || '').toLowerCase().includes(q)

    let matchesStatus = true
    if (statusFilter) {
      const fStatus = statusFilter.toLowerCase().trim()
      const pStatusLower = String(p.status || '').trim().toLowerCase()
      if (fStatus === 'success' || fStatus === 'paid') {
        matchesStatus = isPaidPayment(p.status)
      } else if (fStatus === 'pending') {
        matchesStatus = isPendingPayment(p.status)
      } else if (fStatus === 'refund' || fStatus === 'refunded') {
        matchesStatus = pStatusLower === 'refund' || pStatusLower === 'refunded'
      } else if (fStatus === 'failed') {
        matchesStatus = pStatusLower === 'failed' || pStatusLower === 'declined' || pStatusLower === 'error' || pStatusLower === 'cancelled'
      } else {
        matchesStatus = pStatusLower === fStatus
      }
    }
    return matchesSearch && matchesStatus
  })

  // Pagination index slicing
  const totalItems = filteredPayments.length
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1
  const startIndex = (currentPage - 1) * itemsPerPage
  const paginatedPayments = filteredPayments.slice(startIndex, startIndex + itemsPerPage)

  const handleBulkDeletePayments = async () => {
    const keys = Array.from(selectedPaymentIds)
    if (!keys.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    let lastError = ''
    const deletedSet = new Set()
    try {
      for (const key of keys) {
        const pay = paymentsList.find(p => String(p._id || p.id) === key)
        const targetId = pay?._id || pay?.id || key
        try {
          await deletePayment(targetId)
          deletedSet.add(key)
          successCount++
        } catch (err) {
          failCount++
          lastError = err?.response?.data?.message || err?.message || lastError
        }
      }
      if (deletedSet.size > 0) {
        setPaymentsList(prev => prev.filter(p => !deletedSet.has(String(p._id || p.id))))
        setSelectedPaymentIds(new Set())
        await fetchPayments(false)
        showToast(`${successCount} payment${successCount === 1 ? '' : 's'} deleted successfully.`, 'success')
      }
      if (failCount > 0) {
        showToast(lastError || `${failCount} payment${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  const handleViewPayment = async (paymentItem) => {
    const viewSeq = ++viewSeqRef.current
    setViewedPayment(paymentItem)
    const rawOrderField = paymentItem.raw?.orderId || paymentItem.raw?.order
    const orderIdentifier =
      (typeof rawOrderField === 'object' && rawOrderField !== null ? (rawOrderField._id || rawOrderField.id || rawOrderField.orderNumber) : rawOrderField) ||
      (typeof paymentItem.orderId === 'string' ? paymentItem.orderId.replace(/^Order#/, '') : paymentItem.orderId)

    if (orderIdentifier && /^[0-9a-fA-F]{24}$/.test(String(orderIdentifier))) {
      try {
        const res = await getPaymentByOrderId(orderIdentifier)
        if (viewSeq !== viewSeqRef.current) return
        const data = extractPaymentObject(res)
        if (data && typeof data === 'object' && res?.success !== false && !res?.statusCode?.toString().startsWith('4')) {
          const rawStatus = (data.status || paymentItem.status || 'Pending').toString()
          const capitalizedStatus = rawStatus.charAt(0).toUpperCase() + rawStatus.slice(1).toLowerCase()
          const createdDate = data.createdAt || data.paymentDate || data.date || data.updatedAt

          setViewedPayment((prev) => ({
            ...prev,
            paymentId: data.paymentId || data.transactionId || data.transactionNo || prev.paymentId,
            orderId: resolveOrderIdentifierText(data, 0) || prev.orderId,
            customerName: data.customerName || data.customer?.fullName || data.customer?.name || data.user?.fullName || data.user?.name || prev.customerName,
            customerPhone: data.customerPhone || data.customer?.mobile || data.customer?.phone || data.user?.mobile || prev.customerPhone,
            customerEmail: data.customerEmail || data.customer?.email || data.user?.email || prev.customerEmail,
            method: data.method || data.paymentMethod || data.paymentMode || prev.method,
            status: capitalizedStatus,
            amount: formatCurrency(data.amount ?? data.totalAmount ?? prev.amount),
            date: data.date ? data.date : (createdDate ? formatDate(createdDate) : prev.date),
            time: data.time ? data.time : (createdDate ? formatTime(createdDate) : prev.time),
            productName: data.productName || data.product?.name || prev.productName,
            productSize: data.productSize || data.size || prev.productSize,
            productColor: data.productColor || data.color || prev.productColor,
            qty: data.qty || data.quantity || prev.qty,
            productPrice: data.productPrice !== undefined ? formatCurrency(data.productPrice) : prev.productPrice,
            totalAmount: data.totalAmount !== undefined ? formatCurrency(data.totalAmount) : (data.amount !== undefined ? formatCurrency(data.amount) : prev.totalAmount),
            raw: { ...prev.raw, ...data },
          }))
        }
      } catch (err) {
        if (viewSeq !== viewSeqRef.current) return
        console.log('Payment detail lookup notice:', err?.response?.data?.message || err.message)
      }
    }
  }

  const renderToast = () => {
    if (!toastMessage) return null
    return (
      <div className={`product-toast-banner ${toastMessage.type}`}>
        {toastMessage.type === 'success' ? (
          <CheckCircle2 style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        ) : (
          <AlertCircle style={{ width: '18px', height: '18px', flexShrink: 0 }} />
        )}
        <span>{toastMessage.text}</span>
        <button
          type="button"
          onClick={() => setToastMessage(null)}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: 0,
            marginLeft: '8px',
            display: 'flex',
            alignItems: 'center',
          }}
          aria-label="Close notification"
        >
          <X style={{ width: '14px', height: '14px' }} />
        </button>
      </div>
    )
  }

  if (viewedPayment) {
    return <ViewPaymentDetail payment={viewedPayment} onBack={() => setViewedPayment(null)} />
  }

  return (
    <div className="payment-monitoring-view">
      {renderToast()}

      {/* Title */}
      <div className="payment-title-header">
        <h1>Payment Monitoring</h1>
        <p>Manage and Monitor all the payments</p>
      </div>

      {/* Stats row */}
      <div className="payment-stats-grid">
        <div 
          className={`payment-stat-card card-yellow clickable ${statusFilter === '' ? 'active-filter' : ''}`}
          onClick={() => { setStatusFilter(''); setCurrentPage(1); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="payment-stat-icon icon-yellow">
            <DollarSign />
          </div>
          <div className="payment-stat-value">{totalPaymentsCount}</div>
          <div className="payment-stat-label">
            Total Payments
            {totalRevenueAmount && (
              <span style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>
                Revenue: {totalRevenueAmount}{averageTransactionAmount ? ` (Avg: ${averageTransactionAmount})` : ''}
              </span>
            )}
          </div>
        </div>

        <div 
          className={`payment-stat-card card-green clickable ${statusFilter === 'Success' ? 'active-filter' : ''}`}
          onClick={() => { setStatusFilter(prev => prev === 'Success' ? '' : 'Success'); setCurrentPage(1); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="payment-stat-icon icon-green">
            <CheckCircle2 />
          </div>
          <div className="payment-stat-value">{totalPaidCount}</div>
          <div className="payment-stat-label">
            Paid Payments
            {totalPaidAmount && <span style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>{totalPaidAmount}</span>}
          </div>
        </div>

        <div 
          className={`payment-stat-card card-yellow clickable ${statusFilter === 'Pending' ? 'active-filter' : ''}`}
          onClick={() => { setStatusFilter(prev => prev === 'Pending' ? '' : 'Pending'); setCurrentPage(1); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="payment-stat-icon icon-yellow">
            <Clock />
          </div>
          <div className="payment-stat-value">{totalPendingCount}</div>
          <div className="payment-stat-label">
            Pending Payments
            {totalPendingAmount && <span style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>{totalPendingAmount}</span>}
          </div>
        </div>

        <div 
          className={`payment-stat-card card-pink clickable ${statusFilter === 'Refund' || statusFilter === 'Failed' ? 'active-filter' : ''}`}
          onClick={() => { setStatusFilter(prev => (prev === 'Refund' || prev === 'Failed') ? '' : 'Refund'); setCurrentPage(1); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="payment-stat-icon icon-pink">
            <AlertTriangle />
          </div>
          <div className="payment-stat-value">{totalFailedCount}</div>
          <div className="payment-stat-label">
            Failed / Refund
            {totalFailedAmount && <span style={{ display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>{totalFailedAmount}</span>}
          </div>
        </div>
      </div>

      {/* Main card panels */}
      <div className="dashboard-card-panel payment-main-card">
        {/* Table Filters Row */}
        <div className="table-filter-bar payment-filters-bar">
          <div className="table-search-wrapper" style={{ width: '280px' }}>
            <Search />
            <input
              type="text"
              placeholder="Search"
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
                <option value="">All Status</option>
                <option value="Success">Success / Paid</option>
                <option value="Pending">Pending</option>
                <option value="Refund">Refund</option>
                <option value="Failed">Failed</option>
              </select>
              <ChevronDown className="select-chevron" />
            </div>

            <button
              className="export-btn"
              onClick={() => fetchPayments(true)}
              disabled={loading}
              title="Refresh payments list"
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <RotateCw className={loading ? 'btn-spinner' : ''} size={15} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedPaymentIds.size}
          itemLabel="payment"
          pluralLabel="payments"
          loading={bulkDeleteLoading}
          onDeleteConfirm={handleBulkDeletePayments}
          onClear={() => setSelectedPaymentIds(new Set())}
        />

        {/* Table layout list */}
        <div className="admins-table-wrapper">
          <table className="admins-table payment-table">
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all payments on this page"
                    checked={paginatedPayments.length > 0 && paginatedPayments.every(p => selectedPaymentIds.has(String(p._id || p.id)))}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setSelectedPaymentIds(prev => {
                        const next = new Set(prev)
                        paginatedPayments.forEach(p => {
                          const key = String(p._id || p.id || '')
                          if (!key) return
                          if (checked) next.add(key)
                          else next.delete(key)
                        })
                        return next
                      })
                    }}
                  />
                </th>
                <th style={{ width: '80px' }}>Sr.No.</th>
                <th>Payment ID</th>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Method</th>
                <th>Date</th>
                <th>Status</th>
                <th style={{ width: '100px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: '#607d8b' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <Loader2 className="btn-spinner" size={20} color="var(--primary-color, #8b5cf6)" />
                      <span style={{ fontWeight: 500 }}>Loading payments...</span>
                    </div>
                  </td>
                </tr>
              ) : fetchError ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '36px', color: '#f43f5e' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertCircle size={18} />
                        <span>{fetchError}</span>
                      </div>
                      <button
                        onClick={() => fetchPayments(true)}
                        style={{
                          padding: '8px 16px',
                          backgroundColor: 'var(--primary-color, #8b5cf6)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontWeight: 600,
                          marginTop: '4px',
                        }}
                      >
                        Retry
                      </button>
                    </div>
                  </td>
                </tr>
              ) : paginatedPayments.length > 0 ? (
                paginatedPayments.map((p) => {
                  const payRowKey = String(p._id || p.id || '')
                  return (
                  <tr key={p.id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select payment ${p.paymentId || ''}`}
                        checked={selectedPaymentIds.has(payRowKey)}
                        onChange={() => {
                          if (!payRowKey) return
                          setSelectedPaymentIds(prev => {
                            const next = new Set(prev)
                            if (next.has(payRowKey)) next.delete(payRowKey)
                            else next.add(payRowKey)
                            return next
                          })
                        }}
                      />
                    </td>
                    <td style={{ fontWeight: '500' }}>{p.srNo}</td>
                    <td style={{ fontWeight: '500' }}>{p.paymentId}</td>
                    <td style={{ fontWeight: '500', color: '#607d8b' }}>{p.orderId}</td>
                    <td style={{ fontWeight: '600' }}>{p.customerName}</td>
                    <td style={{ fontWeight: '500' }}>{p.method}</td>
                    <td>{p.date}</td>
                    <td>
                      <span className={`payment-status-badge ${p.status ? p.status.toLowerCase() : 'success'}`}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <div className="payment-actions-row">
                        <button
                          className="payment-action-btn view"
                          onClick={() => handleViewPayment(p)}
                          aria-label="View Payment Details"
                        >
                          <Eye style={{ width: '16px', height: '16px', color: 'var(--primary-color, #8b5cf6)' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                    No payments found.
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
          extraText={selectedPaymentIds.size > 0 ? `${selectedPaymentIds.size} selected` : ''}
        />
      </div>
    </div>
  )
}

export default PaymentMonitoring
