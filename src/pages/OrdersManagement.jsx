import React, { useState, useEffect, useRef } from 'react'
import {
  ShoppingCart,
  CheckCircle2,
  RefreshCw,
  XCircle,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Star,
  MapPin,
  User,
  Store,
  CreditCard,
  TrendingDown,
  Check,
  AlertCircle,
  X,
  RotateCw,
  RotateCcw,
  Package,
  Layers,
  Tag,
  Palette,
  Calendar,
  ShieldCheck,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Copy,
  ExternalLink,
  Download,
  FileText,
  HelpCircle,
  MessageSquare,
  PlusCircle,
  Clock,
  AlertTriangle,
  Send,
  Truck
} from 'lucide-react'
import { getAllOrders, getOrderById, updateOrderStatus, cancelOrder, refundOrderPayment, deleteOrder } from '../services/superAdminService'
import { downloadInvoicePdf } from '../utils/invoicePdfGenerator'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './OrdersManagement.css'

/* ─────────────────────────────────────────
   Helper: format backend order item
   ───────────────────────────────────────── */
const isOrderLikeObject = (obj) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false
  return Boolean(
    obj._id ||
    obj.id ||
    obj.orderNumber ||
    obj.orderNo ||
    Array.isArray(obj.products) ||
    Array.isArray(obj.items) ||
    Array.isArray(obj.orderItems) ||
    obj.orderStatus ||
    obj.status
  )
}

const extractOrderPayload = (res) => {
  if (!res || typeof res !== 'object') return null
  if (res.success === false) return null
  if (res.statusCode && Number(res.statusCode) >= 400) return null
  const candidates = [
    res?.data?.order,
    res?.data?.data?.order,
    res?.data?.data,
    res?.order,
    res?.message?.order,
    res?.data,
    res?.message,
    res,
  ]
  for (const c of candidates) {
    if (isOrderLikeObject(c)) return c
  }
  return null
}

const pickMeaningful = (nextVal, prevVal) => {
  if (nextVal !== undefined && nextVal !== null) {
    if (typeof nextVal === 'string') {
      const trimmed = nextVal.trim()
      if (trimmed !== '' && trimmed !== '—') return nextVal
    } else {
      return nextVal
    }
  }
  return prevVal !== undefined ? prevVal : nextVal
}

const mergeFormattedOrder = (prev, formatted) => {
  if (!prev) return null
  if (!formatted) return prev
  const nextProducts = Array.isArray(formatted.products) && formatted.products.length > 0
    ? formatted.products
    : (Array.isArray(prev.products) ? prev.products : [])
  const nextProduct = (formatted.product && formatted.product.name && formatted.product.name !== '—')
    ? formatted.product
    : (prev.product || formatted.product || null)

  return {
    ...prev,
    ...formatted,
    id: pickMeaningful(formatted.id, prev.id) || prev.id,
    _id: formatted._id || prev._id,
    serialNumber: prev.serialNumber ?? formatted.serialNumber,
    orderNo: pickMeaningful(formatted.orderNo, prev.orderNo) || prev.orderNo || prev.id,
    customer: pickMeaningful(formatted.customer, prev.customer),
    vendor: pickMeaningful(formatted.vendor, prev.vendor),
    date: pickMeaningful(formatted.date, prev.date),
    amount: (formatted.raw?.amount !== undefined || formatted.raw?.totalAmount !== undefined || formatted.raw?.grandTotal !== undefined || formatted.raw?.total !== undefined)
      ? pickMeaningful(formatted.amount, prev.amount)
      : (prev.amount && prev.amount !== '—' ? prev.amount : pickMeaningful(formatted.amount, prev.amount)),
    payment: (formatted.raw?.paymentLabel || formatted.raw?.paymentStatus || formatted.raw?.payment || formatted.refundStatus)
      ? pickMeaningful(formatted.payment, prev.payment)
      : (prev.payment || formatted.payment),
    status: pickMeaningful(formatted.status, prev.status),
    paymentMethod: pickMeaningful(formatted.paymentMethod, prev.paymentMethod),
    transactionId: pickMeaningful(formatted.transactionId, prev.transactionId),
    amountRefunded: (formatted.amountRefunded !== undefined && formatted.amountRefunded !== null && formatted.amountRefunded !== 0)
      ? formatted.amountRefunded
      : (prev.amountRefunded ?? formatted.amountRefunded),
    refundStatus: formatted.refundStatus || prev.refundStatus || null,
    refunds: (Array.isArray(formatted.refunds) && formatted.refunds.length > 0) ? formatted.refunds : (prev.refunds || []),
    refundDetails: (formatted.refundDetails && Object.keys(formatted.refundDetails).length > 0) ? formatted.refundDetails : (prev.refundDetails || {}),
    paymentId: formatted.paymentId || prev.paymentId || null,
    complaint: formatted.complaint || prev.complaint || null,
    products: nextProducts,
    product: nextProduct,
    pricing: {
      product: pickMeaningful(formatted.pricing?.product, prev.pricing?.product),
      delivery: pickMeaningful(formatted.pricing?.delivery, prev.pricing?.delivery),
      total: pickMeaningful(formatted.pricing?.total, prev.pricing?.total),
      saved: pickMeaningful(formatted.pricing?.saved, prev.pricing?.saved),
    },
    vendorDetails: {
      name: pickMeaningful(formatted.vendorDetails?.name, prev.vendorDetails?.name),
      address: pickMeaningful(formatted.vendorDetails?.address, prev.vendorDetails?.address),
      gst: pickMeaningful(formatted.vendorDetails?.gst, prev.vendorDetails?.gst),
    },
    customerDetails: {
      name: pickMeaningful(formatted.customerDetails?.name, prev.customerDetails?.name),
      email: pickMeaningful(formatted.customerDetails?.email, prev.customerDetails?.email),
      phone: pickMeaningful(formatted.customerDetails?.phone, prev.customerDetails?.phone),
    },
    shipping: pickMeaningful(formatted.shipping, prev.shipping),
    createdAt: formatted.createdAt || prev.createdAt || null,
    raw: { ...(prev.raw || {}), ...(formatted.raw || {}) },
  }
}

const formatOrderItem = (item, index = 0, currentPage = 1, pageLimit = 10) => {
  if (!item) return null
  const rawOrderNumber = item.orderNumber || ''
  const orderNumber = rawOrderNumber ? (String(rawOrderNumber).startsWith('#') ? String(rawOrderNumber) : `#${rawOrderNumber}`) : '—'

  // Customer info (handles customerId object, customer object, user object, or string)
  let customerName = '—'
  let customerEmail = ''
  let customerPhone = ''
  const custObj = [item.customerId, item.customer, item.user].find(v => v && typeof v === 'object') || {}
  if (Object.keys(custObj).length > 0) {
    customerName = custObj.fullName || custObj.name || custObj.username || item.customerName || '—'
    customerEmail = custObj.email || ''
    customerPhone = custObj.mobile || custObj.phone || custObj.phoneNumber || ''
  } else if (item.customerName) {
    customerName = item.customerName
  } else if (typeof item.customer === 'string' && item.customer.trim()) {
    customerName = item.customer
  }

  // Vendor info (handles vendorId object, vendor object, seller object, or string)
  let vendorName = '—'
  let vendorAddress = ''
  let vendorGst = ''
  const vendObj = [item.vendorId, item.vendor, item.seller, item.store].find(v => v && typeof v === 'object') || {}
  if (Object.keys(vendObj).length > 0) {
    vendorName = vendObj.storeName || vendObj.shopName || vendObj.name || vendObj.fullName || vendObj.businessName || item.vendorName || '—'
    if (typeof vendObj.businessAddress === 'string' && vendObj.businessAddress.trim()) {
      vendorAddress = vendObj.businessAddress
    } else if (typeof vendObj.address === 'object' && vendObj.address !== null) {
      vendorAddress = [vendObj.address.street, vendObj.address.city, vendObj.address.state].filter(Boolean).join(' ')
    } else if (typeof vendObj.address === 'string' && vendObj.address.trim()) {
      vendorAddress = vendObj.address
    }
    vendorGst = vendObj.gstNumber || vendObj.gst || ''
  } else if (item.vendorName) {
    vendorName = item.vendorName
  } else if (typeof item.vendor === 'string' && item.vendor.trim()) {
    vendorName = item.vendor
  }

  // Products array extraction
  const rawProducts = Array.isArray(item.products) && item.products.length > 0
    ? item.products
    : (Array.isArray(item.items) && item.items.length > 0
      ? item.items
      : (Array.isArray(item.orderItems) && item.orderItems.length > 0
        ? item.orderItems
        : (item.product ? [item.product] : [])))

  const formattedProducts = rawProducts.map((p, pIdx) => {
    const pProd = [p.productId, p.product, p.productDetails].find(v => v && typeof v === 'object') || {}
    const prodIdStr = typeof p.productId === 'string' ? p.productId : (pProd._id || pProd.id || p.productId)
    const pName = p.productName || p.name || p.title || (typeof pProd === 'object' ? pProd.name || pProd.productName || pProd.title : null) || '—'
    const pImg = p.image || p.imageUrl || p.productImage || (typeof pProd === 'object' ? (pProd.image || pProd.imageUrl || (Array.isArray(pProd.images) ? pProd.images[0] : '')) : null) || ''
    const pSize = p.size || p.variant?.size || '—'
    const pColor = p.color || p.variant?.color || '—'
    const pQty = p.quantity || p.qty || 0
    const pRating = p.rating ?? null
    const pDiscount = p.discount ?? 0
    const pPriceNum = p.price !== undefined && p.price !== null ? p.price : (typeof pProd === 'object' ? pProd.price : null)
    const pPriceStr = pPriceNum !== null && pPriceNum !== undefined
      ? (typeof pPriceNum === 'number' ? `₹ ${pPriceNum.toLocaleString('en-IN')}` : String(pPriceNum))
      : '₹ 0'

    return {
      id: p._id || prodIdStr || p.id || `p-${pIdx}`,
      name: pName,
      image: pImg,
      size: pSize,
      color: pColor,
      qty: pQty,
      rating: pRating,
      discount: pDiscount,
      price: pPriceStr.startsWith('₹') ? pPriceStr : `₹ ${pPriceStr}`,
    }
  })

  const firstItem = formattedProducts.length > 0 ? formattedProducts[0] : null

  // Amount
  let amountStr = '₹ 0'
  const rawTotal = (item.amount !== undefined && item.amount !== null)
    ? item.amount
    : ((item.totalAmount !== undefined && item.totalAmount !== null)
      ? item.totalAmount
      : ((item.grandTotal !== undefined && item.grandTotal !== null) ? item.grandTotal : item.total))

  if (typeof rawTotal === 'number') {
    amountStr = `₹ ${rawTotal.toLocaleString('en-IN')}`
  } else if (typeof rawTotal === 'string') {
    amountStr = rawTotal ? (rawTotal.startsWith('₹') ? rawTotal : `₹ ${rawTotal}`) : '—'
  } else if (firstItem?.price) {
    amountStr = firstItem.price
  } else {
    amountStr = '—'
  }

  const rawPaymentStatus = (item.paymentLabel || item.paymentStatus || item.payment || '').toString().toUpperCase()
  const rawPaymentLower = rawPaymentStatus.toLowerCase()
  const paymentLabels = {
    PENDING: 'Pending',
    PAID: 'Paid',
    FAILED: 'Failed',
    REFUNDED: 'Refunded',
    REFUND: 'Refunded'
  }
  let paymentStr = paymentLabels[rawPaymentStatus]
  const rawRefunds = Array.isArray(item.refunds) ? item.refunds : []
  const latestRefund = rawRefunds.length > 0 ? rawRefunds[rawRefunds.length - 1] : (item.refundDetails || {})
  const amountRefundedVal = item.amountRefunded !== undefined
    ? item.amountRefunded
    : (item.totalRefunded !== undefined ? item.totalRefunded : (latestRefund.amount || latestRefund.refundAmount || 0))
  const refundStatusVal = item.refundStatus || latestRefund.status || latestRefund.refundStatus || (amountRefundedVal > 0 ? 'processed' : null)

  if (!paymentStr) {
    if (rawPaymentLower.includes('refund') || (amountRefundedVal && Number(amountRefundedVal) > 0) || refundStatusVal === 'processed' || refundStatusVal === 'PROCESSED') {
      paymentStr = 'Refunded'
    } else if (rawPaymentLower.includes('fail')) {
      paymentStr = 'Failed'
    } else if (rawPaymentLower.includes('paid') || rawPaymentLower.includes('success') || rawPaymentLower.includes('completed')) {
      paymentStr = 'Paid'
    } else {
      paymentStr = 'Pending'
    }
  }

  const rawOrderStatus = item.orderStatus || item.status || ''
  const statusStr = rawOrderStatus ? mapBackendToFrontendStatus(rawOrderStatus) : '—'

  // Payment method
  const paymentMethod = item.paymentMethod || item.paymentType || '—'
  const transactionId = item.transactionId || item.txnId || item.paymentId || '—'

  // Shipping
  const rawShip = item.shippingAddress || item.shipping || item.deliveryAddress || item.address
  const shippingAddress = typeof rawShip === 'object' && rawShip !== null
    ? [
        rawShip.address || rawShip.flat || rawShip.houseBuilding || rawShip.street || rawShip.addressLine1,
        rawShip.landmark,
        rawShip.city,
        rawShip.state,
        rawShip.pincode || rawShip.zipCode || rawShip.pin
      ].filter(Boolean).join(', ') || '—'
    : (typeof rawShip === 'string' && rawShip.trim() ? rawShip : '—')

  const rawCreated = item.createdAt || item.date || item.orderDate || null
  const formattedDate = rawCreated
    ? (() => {
        const d = new Date(rawCreated)
        return Number.isNaN(d.getTime()) ? String(rawCreated) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      })()
    : '—'

  return {
    id: orderNumber,
    _id: item._id,
    serialNumber: item.serialNumber ?? ((currentPage - 1) * pageLimit + index + 1),
    orderNo: orderNumber,
    customer: customerName,
    vendor: vendorName,
    date: formattedDate,
    amount: amountStr,
    payment: paymentStr,
    status: statusStr,
    paymentMethod,
    transactionId,
    amountRefunded: amountRefundedVal,
    refundStatus: refundStatusVal,
    refunds: rawRefunds,
    refundDetails: item.refundDetails || latestRefund,
    paymentId: item.paymentId || item.paymentOrderId || null,
    complaint: item.complaint || item.refundRequest || null,
    products: formattedProducts,
    product: firstItem,
    pricing: {
      product: amountStr,
      delivery: item.deliveryFee !== undefined ? (typeof item.deliveryFee === 'number' ? `₹ ${item.deliveryFee}` : item.deliveryFee) : '—',
      total: amountStr,
      saved: item.savings ? `₹ ${item.savings}` : '—'
    },
    vendorDetails: {
      name: vendorName,
      address: vendorAddress || '—',
      gst: vendorGst || '—'
    },
    customerDetails: {
      name: customerName,
      email: customerEmail || '—',
      phone: customerPhone || '—'
    },
    shipping: shippingAddress,
    createdAt: item.createdAt || item.date || item.orderDate || null,
    raw: item
  }
}

/* ─────────────────────────────────────────
   Helper: status colour maps
   ───────────────────────────────────────── */
function getPaymentClass(payment) {
  switch (payment) {
    case 'Paid': return 'payment-paid'
    case 'Pending': return 'payment-pending'
    case 'Failed': return 'payment-failed'
    case 'Refund':
    case 'Refunded': return 'payment-refunded'
    default: return 'payment-pending'
  }
}

function getStatusClass(status) {
  switch (status) {
    case 'Pending': return 'status-pending'
    case 'Placed': return 'status-placed'
    case 'Processing': return 'status-processing'
    case 'Delivered': return 'status-delivered'
    case 'Out for Delivery':
      return 'status-out-of-delivery'
    case 'Shipped': return 'status-shipped'
    case 'Cancelled': return 'status-cancelled'
    case 'Ordered': return 'status-ordered'
    default: return 'status-ordered'
  }
}

const getOriginalPrice = (priceStr, discount) => {
  if (!priceStr) return '';
  const num = parseFloat(priceStr.replace(/[^\d]/g, ''));
  if (isNaN(num)) return '';
  const orig = Math.round(num / (1 - (discount || 0) / 100));
  return '₹ ' + orig.toLocaleString('en-IN');
};

const formatStepLabel = (lbl) => {
  if (lbl.toLowerCase() === 'ordered') return 'Ordered';
  if (lbl.toLowerCase() === 'shipped') return 'Shipped';
  if (lbl.toLowerCase() === 'out of delivery' || lbl.toLowerCase() === 'out of delivery') return 'Out for Delivery';
  if (lbl.toLowerCase() === 'delivered') return 'Delivered';
  return lbl;
};

export const mapFrontendToBackendStatus = (status) => {
  switch (status) {
    case 'Ordered':
    case 'Pending':
      return 'PLACED';
    case 'Processing':
      return 'PROCESSING';
    case 'Shipped':
      return 'SHIPPED';
    case 'Out for Delivery':
    case 'Out Of Delivery':
      return 'OUT_FOR_DELIVERY';
    case 'Delivered':
      return 'DELIVERED';
    case 'Cancelled':
      return 'CANCELLED';
    default:
      return status ? status.toUpperCase().replace(/\s+/g, '_') : 'PLACED';
  }
};

export const mapBackendToFrontendStatus = (status) => {
  if (!status) return 'Ordered';
  const s = status.toUpperCase().replace(/[\s-]+/g, '_');
  switch (s) {
    case 'PENDING':
      return 'Pending';
    case 'PLACED':
      return 'Placed';
    case 'ORDERED':
      return 'Ordered';
    case 'PROCESSING':
      return 'Processing';
    case 'SHIPPED':
      return 'Shipped';
    case 'OUT_FOR_DELIVERY':
      return 'Out for Delivery';
    case 'DELIVERED':
      return 'Delivered';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
};

/* ─────────────────────────────────────────
   Product Catalog Enrichment Helper
   ───────────────────────────────────────── */
const getEnrichedProductDetails = (prod, defaultVendor = null) => {
  if (!prod) return null
  const name = prod.name || prod.productName || prod.title || 'Product'

  const gallery = Array.isArray(prod.images) && prod.images.length > 0
    ? prod.images
    : (prod.image ? [prod.image] : [])

  const priceStr = prod.price ?? '—'
  const discountPercent = prod.discount !== undefined ? prod.discount : 0
  const numericPrice = typeof priceStr === 'number' ? priceStr : (parseInt(String(priceStr).replace(/[^\d]/g, '')) || 0)
  const originalPriceNum = discountPercent > 0 && discountPercent < 100 && numericPrice > 0
    ? Math.round(numericPrice / (1 - (discountPercent / 100)))
    : numericPrice
  const savedAmountNum = Math.max(0, originalPriceNum - numericPrice)

  const category = prod.category || prod.categoryId?.name || 'General'
  const brand = prod.brand || prod.brandName || '—'
  const sku = prod.sku || '—'
  const stock = prod.stock !== undefined ? prod.stock : '—'
  const sales = prod.sales !== undefined ? prod.sales : '—'
  const color = prod.color || '—'
  const size = prod.size || '—'
  const rating = prod.rating ?? '—'
  const returnPolicy = prod.returnPolicy || 'Standard Return Policy'
  const deliveryTime = prod.deliveryTime || 'Standard Delivery'
  const description = prod.desc || prod.description || '—'

  const tags = prod.tag
    ? (Array.isArray(prod.tag) ? prod.tag : String(prod.tag).split(',').map(s => s.trim()).filter(Boolean))
    : [category]

  const vendorName = prod.vendor?.name || prod.vendor || defaultVendor?.name || '—'
  const vendorAddress = prod.vendor?.address || defaultVendor?.address || '—'
  const vendorGst = prod.vendor?.gst || defaultVendor?.gst || '—'

  return {
    ...prod,
    name,
    productName: name,
    category,
    brand,
    sku,
    stock,
    sales,
    color,
    size,
    rating,
    price: numericPrice > 0 ? `₹ ${numericPrice.toLocaleString('en-IN')}` : String(priceStr),
    originalPrice: originalPriceNum > numericPrice ? `₹ ${originalPriceNum.toLocaleString('en-IN')}` : '',
    saved: savedAmountNum > 0 ? `₹ ${savedAmountNum.toLocaleString('en-IN')}` : '',
    discount: discountPercent,
    returnPolicy,
    deliveryTime,
    description,
    tags,
    images: gallery,
    image: gallery[0] || prod.image || '',
    vendorDetails: {
      name: vendorName,
      address: vendorAddress,
      gst: vendorGst
    },
    status: typeof stock === 'number' && stock === 0 ? 'out-of-stock' : 'active',
    addedDate: prod.createdAt ? new Date(prod.createdAt).toLocaleDateString('en-IN') : '—'
  }
}

/* ─────────────────────────────────────────
   Order Detail View
   ───────────────────────────────────────── */
function OrderDetailView({ 
  order, 
  onBack, 
  onUpdateStatus, 
  onCancelOrder,
  statusUpdating = false,
  cancellingOrder = false,
  onApproveRefund, 
  onRejectRefund, 
  onProcessRefund,
  refundingOrder = false,
  loading = false, 
  onRefresh 
}) {
  const [toastMessage, setToastMessage] = useState('')
  const [showApproveModal, setShowApproveModal] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [showCancelModal, setShowCancelModal] = useState(false)

  // Payment Refund Modal States (POST /api/super-admin/orders/:id/refund)
  const [showRefundModal, setShowRefundModal] = useState(false)
  const [refundAmount, setRefundAmount] = useState('')
  const [refundReason, setRefundReason] = useState('Partial refund for damaged product')
  const [customReason, setCustomReason] = useState('')
  const [refundSpeed, setRefundSpeed] = useState('normal')
  const [refundError, setRefundError] = useState('')
  const [refundSuccessData, setRefundSuccessData] = useState(null)
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false)

  const orderTotalNum = parseFloat(String(order.amount || 0).replace(/[^\d.]/g, '')) || 0
  const alreadyRefundedNum = Number(order.amountRefunded || order.totalRefunded || 0)
  const remainingRefundable = Math.max(0, orderTotalNum - alreadyRefundedNum)
  const numericMaxRefundable = remainingRefundable > 0 ? remainingRefundable : orderTotalNum

  const handleOpenRefundModal = (prefill = {}) => {
    setRefundError('')
    setRefundSuccessData(null)
    const initialAmount = prefill.amount !== undefined 
      ? String(prefill.amount) 
      : (numericMaxRefundable > 0 ? String(numericMaxRefundable) : '100')
    setRefundAmount(initialAmount)
    setRefundReason(prefill.reason || 'Partial refund for damaged product')
    setCustomReason(prefill.customReason || '')
    setRefundSpeed(prefill.speed || 'normal')
    setShowRefundModal(true)
  }

  const handleRefundSubmit = async (e) => {
    e.preventDefault()
    setRefundError('')

    const amtNum = parseFloat(refundAmount)
    if (isNaN(amtNum) || amtNum <= 0) {
      setRefundError('Please enter a valid refund amount greater than 0.')
      return
    }

    const finalReason = refundReason === 'Other' ? (customReason.trim() || 'Partial refund for damaged product') : refundReason

    try {
      setIsSubmittingRefund(true)
      if (onProcessRefund) {
        const targetOrderId = order._id || order.id
        const res = await onProcessRefund(targetOrderId, {
          amount: amtNum,
          reason: finalReason,
          speed: refundSpeed
        })

        if (res && res.success) {
          setRefundSuccessData(res.data)
          triggerToast(res.message || 'Refund request submitted successfully!')
        } else {
          setRefundError(res?.error || 'Failed to submit refund request.')
        }
      }
    } catch (err) {
      console.error('handleRefundSubmit error:', err)
      setRefundError(err?.response?.data?.message || err?.message || 'Failed to submit refund request.')
    } finally {
      setIsSubmittingRefund(false)
    }
  }

  // Need Help? & Complaints Portal States
  const [showNeedHelpModal, setShowNeedHelpModal] = useState(false)
  const [needHelpActiveTab, setNeedHelpActiveTab] = useState('track') // 'track' | 'raise'
  const [complaintFollowUpMsg, setComplaintFollowUpMsg] = useState('')
  const [complaintsList, setComplaintsList] = useState(() => {
    const list = []
    if (order.complaint) {
      list.push({
        ticketId: order.complaint.ticketId || '#TKT-98214',
        category: order.complaint.category || order.complaint.reason || 'Refund Request',
        subject: order.complaint.subject || `Complaint: ${order.complaint.reason || 'Product Issue'}`,
        description: order.complaint.description || `Customer requested refund of ${order.complaint.requestedAmount || 'amount'} due to: ${order.complaint.reason}`,
        status: order.complaint.status || 'Pending',
        priority: order.complaint.priority || 'High',
        date: order.complaint.requestDate || order.date || '—',
        timeline: [
          { title: 'Complaint Raised', time: order.complaint.requestDate || order.date || '—', done: true },
          { title: 'Resolution Action', time: order.complaint.status === 'Approved' ? 'Refund Approved' : 'In Progress', done: order.complaint.status === 'Approved' },
          { title: 'Closed / Resolved', time: order.complaint.refundStatus === 'Completed' ? 'Completed' : 'Pending', done: order.complaint.refundStatus === 'Completed' }
        ],
        adminResponse: order.complaint.adminResponse || 'Support request recorded.'
      })
    }
    return list
  })

  // New Complaint / Enquiry Form State
  const [newComplaintForm, setNewComplaintForm] = useState({
    category: 'Damaged / Defective Product',
    priority: 'High',
    subject: '',
    description: '',
    customerPhone: '',
  })
  const [submittingComplaint, setSubmittingComplaint] = useState(false)

  // Product Details / Catalog Modal States
  const [selectedProductModal, setSelectedProductModal] = useState(null)
  const [activeProductSlide, setActiveProductSlide] = useState(0)
  const [isProductLightboxOpen, setIsProductLightboxOpen] = useState(false)
  const [productLightboxZoom, setProductLightboxZoom] = useState(1)
  const [copiedNotification, setCopiedNotification] = useState(null)

  // Keyboard navigation for Lightbox and Modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isProductLightboxOpen) {
          setIsProductLightboxOpen(false)
          setProductLightboxZoom(1)
        } else if (selectedProductModal) {
          setSelectedProductModal(null)
        }
      } else if (isProductLightboxOpen && selectedProductModal?.images?.length > 1) {
        if (e.key === 'ArrowLeft') {
          setActiveProductSlide(prev => (prev === 0 ? selectedProductModal.images.length - 1 : prev - 1))
        } else if (e.key === 'ArrowRight') {
          setActiveProductSlide(prev => (prev >= selectedProductModal.images.length - 1 ? 0 : prev + 1))
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isProductLightboxOpen, selectedProductModal])

  const triggerToast = (msg) => {
    setToastMessage(msg)
    const t = setTimeout(() => {
      setToastMessage('')
    }, 2500)
    return () => clearTimeout(t)
  }

  const handleOpenProductModal = (prodItem) => {
    const enriched = getEnrichedProductDetails(prodItem, d.vendor)
    setSelectedProductModal(enriched)
    setActiveProductSlide(0)
    setIsProductLightboxOpen(false)
    setProductLightboxZoom(1)
  }

  const handleCopy = (text, label, e) => {
    e.stopPropagation()
    navigator.clipboard.writeText(text)
    triggerToast(`Copied ${label} to clipboard!`)
  }

  const rawAmount = typeof order.amount === 'number' 
    ? order.amount 
    : (parseInt(String(order.amount || 0).replace(/[^\d]/g, '')) || 0)
    
  const discountPercent = order.product?.discount ?? 0
  const originalVal = discountPercent >= 100
    ? rawAmount
    : Math.round(rawAmount / (1 - discountPercent / 100)) || rawAmount

  const fallback = {
    orderNo: order.orderNo || order.id || '—',
    status: order.status || '—',
    product: order.product || {
      name: '—',
      image: '',
      size: '—',
      color: '—',
      qty: 0,
      rating: null,
      discount: discountPercent,
      price: order.product?.price || order.amount || '—',
    },
    pricing: order.pricing || {
      product: order.amount || '—',
      delivery: '—',
      total: order.amount || '—',
      saved: discountPercent ? `₹ ${(originalVal - rawAmount).toLocaleString('en-IN')}` : '—'
    },
    vendor: { 
      name: order.vendorDetails?.name || (order.vendor && typeof order.vendor === 'object' ? (order.vendor.name || order.vendor.storeName) : order.vendor) || '—',
      address: order.vendorDetails?.address || '—',
      gst: order.vendorDetails?.gst || '—'
    },
    customer: { 
      name: order.customerDetails?.name || (order.customer && typeof order.customer === 'object' ? (order.customer.fullName || order.customer.name) : order.customer) || '—',
      email: order.customerDetails?.email || '—'
    },
    shipping: order.shipping || '—',
  }

  // Build dynamic details object matching the actual clicked order
  const d = {
    orderNo: order.orderNo || fallback.orderNo,
    status: order.status,
    products: order.products && order.products.length > 0 ? order.products : [order.product || fallback.product],
    product: {
      name: order.product?.name || fallback.product.name,
      image: order.product?.image || fallback.product.image,
      size: order.product?.size || fallback.product.size,
      color: order.product?.color || fallback.product.color,
      qty: order.product?.qty ?? fallback.product.qty,
      rating: order.product?.rating ?? fallback.product.rating,
      discount: discountPercent,
      price: order.product?.price || order.amount || '—',
    },
    pricing: {
      product: order.pricing?.product || fallback.pricing.product,
      delivery: order.pricing?.delivery || fallback.pricing.delivery,
      total: order.pricing?.total || fallback.pricing.total,
      saved: order.pricing?.saved || fallback.pricing.saved,
    },
    vendor: {
      name: order.vendorDetails?.name || (order.vendor && typeof order.vendor === 'object' ? (order.vendor.name || order.vendor.storeName) : order.vendor) || fallback.vendor.name,
      address: order.vendorDetails?.address || fallback.vendor.address,
      gst: order.vendorDetails?.gst || fallback.vendor.gst,
    },
    customer: {
      name: order.customerDetails?.name || (order.customer && typeof order.customer === 'object' ? (order.customer.fullName || order.customer.name) : order.customer) || fallback.customer.name,
      email: order.customerDetails?.email || fallback.customer.email,
    },
    shipping: order.shipping || fallback.shipping,
  }

  // Use real backend order.timeline when available, otherwise derive from status
  const getTimelineSteps = (status) => {
    const rawTimeline = Array.isArray(order.raw?.timeline) ? order.raw.timeline : (Array.isArray(order.timeline) ? order.timeline : [])
    if (rawTimeline.length > 0) {
      return rawTimeline.map((entry) => {
        const s = String(entry.status || '').toUpperCase()
        const label = mapBackendToFrontendStatus(s) || s
        const dt = entry.timestamp ? new Date(entry.timestamp).toLocaleString('en-IN') : '—'
        return {
          label,
          done: true,
          desc: entry.message || `Status updated to ${label}`,
          date: dt,
          isRed: s === 'CANCELLED',
        }
      })
    }

    if (status === 'Cancelled') {
      return [
        { label: 'Ordered', done: true, desc: 'Order placed.', date: order.date || '—' },
        { label: 'Cancelled', done: true, desc: 'Order cancelled.', date: '—', isRed: true },
      ]
    }

    const steps = ['Ordered', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered']
    const statusIndex = steps.indexOf(status)

    let activeIndex = statusIndex
    if (status === 'Pending' || status === 'Placed') activeIndex = 0
    if (status === 'Ordered') activeIndex = 0
    if (status === 'Processing') activeIndex = 1
    if (status === 'Shipped') activeIndex = 2
    if (status === 'Out for Delivery' || status === 'Out Of Delivery') activeIndex = 3
    if (status === 'Delivered') activeIndex = 4

    return [
      { label: 'Ordered', done: activeIndex >= 0, desc: 'Order placed.', date: order.date || '—' },
      { label: 'Processing', done: activeIndex >= 1, desc: 'Order is being processed.', date: '—' },
      { label: 'Shipped', done: activeIndex >= 2, desc: 'Order shipped.', date: '—' },
      { label: 'Out for Delivery', done: activeIndex >= 3, desc: 'Order is out for delivery.', date: '—' },
      { label: 'Delivered', done: activeIndex >= 4, desc: 'Order delivered.', date: '—' },
    ]
  }

  const timelineSteps = getTimelineSteps(d.status)
  const isCodOrder = ['COD', 'CASH ON DELIVERY'].includes(String(order.paymentMethod || '').trim().toUpperCase())

  // Raise Complaint / Enquiry Handler
  const handleRaiseComplaint = (e) => {
    e.preventDefault()
    if (!newComplaintForm.subject.trim() || !newComplaintForm.description.trim()) {
      triggerToast('Please provide both subject and detailed description.')
      return
    }

    setSubmittingComplaint(true)
    setTimeout(() => {
      const newTicketId = '#TKT-' + Math.floor(100000 + Math.random() * 900000)
      const currentDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      const currentTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

      const newTicket = {
        ticketId: newTicketId,
        category: newComplaintForm.category,
        priority: newComplaintForm.priority,
        subject: newComplaintForm.subject.trim(),
        description: newComplaintForm.description.trim(),
        status: 'Open',
        date: `${currentDate}, ${currentTime}`,
        timeline: [
          { title: 'Complaint / Enquiry Submitted', time: `${currentDate}, ${currentTime}`, done: true },
          { title: 'Under Review by Support Team', time: 'In Queue', done: false },
          { title: 'Resolution Action', time: 'Pending Investigation', done: false },
          { title: 'Ticket Resolved', time: 'Pending', done: false }
        ],
        adminResponse: 'Your enquiry has been assigned to a customer support specialist. A response will be provided within 2-4 business hours.'
      }

      setComplaintsList(prev => [newTicket, ...prev])
      setSubmittingComplaint(false)
      setNewComplaintForm({
        category: 'Damaged / Defective Product',
        priority: 'High',
        subject: '',
        description: '',
        customerPhone: '',
      })
      setNeedHelpActiveTab('track')
      triggerToast(`Complaint / Enquiry submitted! Ticket: ${newTicketId}`)
    }, 350)
  }

  // Follow-up message on a ticket
  const handleSendFollowUp = (ticketId) => {
    if (!complaintFollowUpMsg.trim()) return
    setComplaintsList(prev => prev.map(t => {
      if (t.ticketId === ticketId) {
        return {
          ...t,
          description: t.description + `\n\n[Customer Follow-up]: ${complaintFollowUpMsg.trim()}`
        }
      }
      return t
    }))
    setComplaintFollowUpMsg('')
    triggerToast('Follow-up message added to ticket.')
  }

  // Invoice Download in PDF format
  const handleDownloadInvoice = () => {
    try {
      const res = downloadInvoicePdf(order, d)
      triggerToast(`Invoice downloaded successfully (${res.filename})`)
    } catch (err) {
      console.error('Invoice download error:', err)
      triggerToast('Failed to generate PDF invoice.')
    }
  }

  return (
    <div className="orders-detail-view">
      {/* Custom Floating Toast */}
      {toastMessage && (
        <div className="orders-toast">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Payment Refund Modal (POST /api/super-admin/orders/:id/refund) */}
      {showRefundModal && (
        <div className="orders-modal-overlay" onClick={() => !isSubmittingRefund && setShowRefundModal(false)}>
          <div className="orders-modal" style={{ maxWidth: '490px', width: '92%' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ backgroundColor: '#fee2e2', padding: '6px', borderRadius: '8px', color: '#b91c1c', display: 'flex' }}>
                  <RotateCcw style={{ width: '18px', height: '18px' }} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '700', color: '#0f172a' }}>Payment Refund</h3>
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>Order {order.id || order._id}</span>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => !isSubmittingRefund && setShowRefundModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px' }}
                aria-label="Close"
              >
                <X style={{ width: '18px', height: '18px' }} />
              </button>
            </div>

            {refundSuccessData ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', padding: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#065f46', fontWeight: '600', marginBottom: '10px' }}>
                    <CheckCircle2 style={{ width: '18px', height: '18px', flexShrink: 0 }} />
                    <span>Refund Request Submitted Successfully!</span>
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#047857', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>Order ID: <strong style={{ fontFamily: 'monospace' }}>{refundSuccessData.orderId || order.id || order._id}</strong></div>
                    <div>Refund ID: <strong style={{ fontFamily: 'monospace' }}>{refundSuccessData.refundId || 'N/A'}</strong></div>
                    <div>Payment ID: <strong style={{ fontFamily: 'monospace' }}>{refundSuccessData.paymentId || 'N/A'}</strong></div>
                    <div>Refund Status: <span style={{ textTransform: 'capitalize', fontWeight: '600', color: '#059669' }}>{refundSuccessData.refundStatus || 'processed'}</span></div>
                    <div>Refund Amount: <strong style={{ fontSize: '14px' }}>₹{refundSuccessData.refundAmount}</strong></div>
                    <div>Speed: <strong>{refundSuccessData.refundSpeed || 'normal'}</strong></div>
                    <div>Total Refunded: <strong>₹{refundSuccessData.totalRefunded}</strong></div>
                    <div>Remaining: <strong>₹{refundSuccessData.remainingAmount !== undefined ? refundSuccessData.remainingAmount : 0}</strong></div>
                  </div>
                </div>

                <div className="orders-modal-buttons">
                  <button 
                    type="button" 
                    className="orders-modal-btn approve" 
                    onClick={() => {
                      setShowRefundModal(false)
                      setRefundSuccessData(null)
                    }}
                    style={{ width: '100%' }}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRefundSubmit}>
                <div className="orders-modal-details" style={{ marginBottom: '14px', backgroundColor: '#f8fafc', padding: '10px 14px', borderRadius: '8px', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#64748b' }}>Order Total:</span>
                    <strong>{order.amount}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#64748b' }}>Already Refunded:</span>
                    <strong style={{ color: '#b91c1c' }}>₹{order.amountRefunded || 0}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#64748b' }}>Payment Method:</span>
                    <strong>{order.paymentMethod || 'Online'}</strong>
                  </div>
                  {order.transactionId && order.transactionId !== 'Not available' && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b' }}>Transaction ID:</span>
                      <strong style={{ fontFamily: 'monospace', fontSize: '11px' }}>{order.transactionId}</strong>
                    </div>
                  )}
                </div>

                {refundError && (
                  <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px', fontSize: '12px', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <AlertCircle style={{ width: '16px', height: '16px', flexShrink: 0 }} />
                    <span>{refundError}</span>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Refund Amount (₹) <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <input 
                      type="number"
                      step="any"
                      min="1"
                      required
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder="e.g. 100"
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setRefundAmount(String(numericMaxRefundable))}
                        style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer', fontWeight: '500' }}
                      >
                        Full (₹{numericMaxRefundable})
                      </button>
                      {numericMaxRefundable > 10 && (
                        <button
                          type="button"
                          onClick={() => setRefundAmount(String(Math.round(numericMaxRefundable / 2)))}
                          style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer', fontWeight: '500' }}
                        >
                          50% (₹{Math.round(numericMaxRefundable / 2)})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRefundAmount('100')}
                        style={{ fontSize: '11px', padding: '3px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', background: '#f1f5f9', cursor: 'pointer', fontWeight: '500' }}
                      >
                        ₹100
                      </button>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Refund Reason <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <select
                      value={refundReason}
                      onChange={(e) => {
                        setRefundReason(e.target.value)
                        if (e.target.value !== 'Other') setCustomReason('')
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        fontSize: '13px',
                        outline: 'none',
                        marginBottom: refundReason === 'Other' ? '6px' : '0',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="Partial refund for damaged product">Partial refund for damaged product</option>
                      <option value="Defective or expired product received">Defective or expired product received</option>
                      <option value="Wrong item delivered">Wrong item delivered</option>
                      <option value="Customer cancellation before delivery">Customer cancellation before delivery</option>
                      <option value="Return requested and approved">Return requested and approved</option>
                      <option value="Other">Other / Custom Reason</option>
                    </select>

                    {refundReason === 'Other' && (
                      <input 
                        type="text"
                        placeholder="Please specify custom refund reason"
                        value={customReason}
                        onChange={(e) => setCustomReason(e.target.value)}
                        required
                        style={{
                          width: '100%',
                          padding: '8px 12px',
                          border: '1px solid #cbd5e1',
                          borderRadius: '6px',
                          fontSize: '13px',
                          outline: 'none',
                          boxSizing: 'border-box'
                        }}
                      />
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                      Refund Speed
                    </label>
                    <select
                      value={refundSpeed}
                      onChange={(e) => setRefundSpeed(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '6px',
                        fontSize: '13px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    >
                      <option value="normal">Normal (Standard 5-7 business days)</option>
                      <option value="optimum">Optimum (Instant if supported)</option>
                    </select>
                  </div>
                </div>

                <div className="orders-modal-buttons">
                  <button 
                    type="button" 
                    className="orders-modal-btn cancel" 
                    onClick={() => setShowRefundModal(false)}
                    disabled={isSubmittingRefund || refundingOrder}
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="orders-modal-btn approve"
                    disabled={isSubmittingRefund || refundingOrder}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#dc2626', borderColor: '#b91c1c' }}
                  >
                    {(isSubmittingRefund || refundingOrder) && (
                      <RotateCw className="spin-animation" style={{ width: '14px', height: '14px' }} />
                    )}
                    <span>{(isSubmittingRefund || refundingOrder) ? 'Processing Refund...' : 'Submit Refund'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Approve Refund Modal */}
      {showApproveModal && (
        <div className="orders-modal-overlay" onClick={() => setShowApproveModal(false)}>
          <div className="orders-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{isCodOrder ? 'Approve COD Refund' : 'Approve Online Refund'}</h3>
            <p>Are you sure you want to approve this refund?</p>
            <div className="orders-modal-details">
              <div>Refund Amount: <strong>{order.complaint?.requestedAmount}</strong></div>
              <div>Reason: <strong>{order.complaint?.reason}</strong></div>
              <div>Payment Method: <strong>{order.paymentMethod}</strong></div>
              {isCodOrder ? (
                <div>Refund Method: <strong>{order.complaint?.refundMethod || 'Managed by backend'}</strong></div>
              ) : (
                <div>Refund Destination: <strong>Original payment method</strong></div>
              )}
            </div>
            <div className="orders-modal-buttons">
              <button className="orders-modal-btn cancel" onClick={() => setShowApproveModal(false)}>Cancel</button>
              <button 
                className="orders-modal-btn approve" 
                onClick={() => {
                  if (onApproveRefund) {
                    onApproveRefund({
                      orderId: order.id,
                      refundRequestId: order.complaint?.id || 'N/A',
                      paymentMethod: order.paymentMethod,
                      refundAmount: order.complaint?.requestedAmount,
                      reason: order.complaint?.reason
                    })
                  }
                  setShowApproveModal(false)
                  triggerToast("Refund request approved successfully!")
                }}
              >
                Approve Refund
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Refund Modal */}
      {showRejectModal && (
        <div className="orders-modal-overlay" onClick={() => setShowRejectModal(false)}>
          <div className="orders-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Reject Refund Request</h3>
            <p>Are you sure you want to reject this request?</p>
            <div className="orders-modal-details">
              <div>Reason: <strong>{order.complaint?.reason}</strong></div>
            </div>
            <div className="orders-modal-buttons">
              <button className="orders-modal-btn cancel" onClick={() => setShowRejectModal(false)}>Cancel</button>
              <button 
                className="orders-modal-btn reject" 
                onClick={() => {
                  if (onRejectRefund) {
                    onRejectRefund({
                      orderId: order.id
                    })
                  }
                  setShowRejectModal(false)
                  triggerToast("Refund request rejected successfully!")
                }}
              >
                Reject Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Modal */}
      {showCancelModal && (
        <div className="orders-modal-overlay" onClick={() => !cancellingOrder && setShowCancelModal(false)}>
          <div className="orders-modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ color: '#b91c1c' }}>Cancel Order Confirmation</h3>
            <p>Are you sure you want to cancel this order? This action cannot be undone.</p>
            <div className="orders-modal-details">
              <div>Order ID: <strong>{order.id || order._id}</strong></div>
              <div>Customer: <strong>{d.customer.name}</strong></div>
              <div>Amount: <strong>{order.amount}</strong></div>
              <div>Current Status: <strong>{d.status}</strong></div>
            </div>
            <div className="orders-modal-buttons">
              <button 
                type="button" 
                className="orders-modal-btn cancel" 
                onClick={() => setShowCancelModal(false)}
                disabled={cancellingOrder}
              >
                Keep Order
              </button>
              <button 
                type="button" 
                className="orders-modal-btn danger" 
                disabled={cancellingOrder}
                onClick={async () => {
                  if (onCancelOrder) {
                    const ok = await onCancelOrder(order._id || order.id)
                    if (ok) {
                      setShowCancelModal(false)
                      triggerToast('Order cancelled successfully.')
                    }
                  }
                }}
              >
                {cancellingOrder ? 'Cancelling...' : 'Yes, Cancel Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="product-toast-banner success" style={{ marginBottom: '16px' }}>
          <CheckCircle2 style={{ width: '18px', height: '18px', flexShrink: 0 }} />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage('')}
            style={{
              background: 'none',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              padding: 0,
              marginLeft: '8px',
              display: 'flex',
              alignItems: 'center'
            }}
            aria-label="Close notification"
          >
            <X style={{ width: '14px', height: '14px' }} />
          </button>
        </div>
      )}

      {/* Back header with refresh option */}
      <div className="orders-detail-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="back-circle-btn" onClick={onBack} aria-label="Back to orders list">
            <ChevronLeft style={{ width: '18px', height: '18px' }} />
          </button>
          <h2>View Order Details</h2>
          {loading && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--primary-color, #8b5cf6)', fontWeight: '500' }}>
              <RotateCw className="spin-animation" style={{ width: '14px', height: '14px' }} />
              Updating details...
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button 
            type="button" 
            className="orders-download-invoice-btn"
            onClick={handleDownloadInvoice}
            title="Download Invoice in PDF format"
          >
            <Download style={{ width: '14px', height: '14px' }} />
            <span>Download Invoice</span>
          </button>
          {onRefresh && (
            <button 
              className="orders-refresh-btn" 
              onClick={() => {
                onRefresh()
                triggerToast('Orders refreshed successfully')
              }} 
              title="Refresh Order Details"
              disabled={loading}
            >
              <RotateCw className={loading ? 'spin-animation' : ''} style={{ width: '16px', height: '16px' }} />
            </button>
          )}
        </div>
      </div>

      {/* Order number + status badge + Status updaters */}
      <div className="orders-detail-id-row">
        <div className="orders-title-info" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span className="orders-detail-order-no">Order {order.id || order._id}</span>
          <span className="orders-detail-invoice-no">Invoice ID: {d.orderNo}</span>
          <button 
            type="button" 
            className="orders-download-invoice-btn"
            onClick={handleDownloadInvoice}
            title="Download Invoice in PDF format"
          >
            <Download style={{ width: '14px', height: '14px' }} />
            <span>Download Invoice (PDF)</span>
          </button>
        </div>
        
        <div className="orders-detail-actions-panel">
          <div className="orders-action-select-group">
            <label htmlFor="order-status-dropdown">Status:</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <select 
                id="order-status-dropdown"
                value={d.status}
                disabled={statusUpdating || cancellingOrder || d.status === 'Cancelled'}
                onChange={(e) => {
                  if (e.target.value === 'Cancelled') {
                    setShowCancelModal(true)
                  } else if (onUpdateStatus) {
                    onUpdateStatus(e.target.value)
                  }
                }}
                className="orders-action-select"
                title={d.status === 'Cancelled' ? 'Cancelled order status cannot be updated.' : 'Change Order Status'}
              >
                <option value="Pending">Pending</option>
                <option value="Placed">Placed</option>
                <option value="Ordered">Ordered (Placed)</option>
                <option value="Processing">Processing</option>
                <option value="Shipped">Shipped</option>
                <option value="Out for Delivery">Out for Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="Cancelled">Cancelled</option>
              </select>
              {statusUpdating && (
                <RotateCw className="spin-animation" style={{ width: '15px', height: '15px', color: 'var(--primary-color, #8b5cf6)' }} />
              )}
            </div>
          </div>

          {d.status !== 'Delivered' && d.status !== 'Cancelled' && (
            <button
              type="button"
              className="orders-cancel-btn"
              onClick={() => setShowCancelModal(true)}
              disabled={statusUpdating || cancellingOrder}
              title="Cancel this order"
            >
              <XCircle style={{ width: '14px', height: '14px' }} />
              {cancellingOrder ? 'Cancelling...' : 'Cancel Order'}
            </button>
          )}

          {/* Refund Payment Action Button */}
          {order.paymentMethod !== 'Cash on Delivery' && (
            <button
              type="button"
              className="orders-refund-btn"
              onClick={() => handleOpenRefundModal()}
              title="Issue payment refund"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: '600',
                borderRadius: '8px',
                cursor: 'pointer'
              }}
            >
              <RotateCcw style={{ width: '13px', height: '13px' }} />
              Refund Payment
            </button>
          )}

          <div className="orders-action-select-group" style={{ display: 'flex', flexDirection: 'column', gap: '2px', alignItems: 'flex-start' }}>
            <span className="payment-label" style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)' }}>
              Method: <strong style={{ color: 'var(--text-dark)' }}>{order.paymentMethod || 'Online'}</strong>
            </span>
            <span className="payment-label" style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text-muted)' }}>
              Transaction: <strong style={{ color: 'var(--text-dark)', fontFamily: 'monospace' }}>{order.transactionId || 'Not available'}</strong>
            </span>
          </div>

          <div className="orders-action-select-group">
            <span className="payment-label" style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)' }}>Payment:</span>
            <span className={`orders-status-badge ${getPaymentClass(order.payment)}`} style={{ textTransform: 'capitalize', fontSize: '12px', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              ● {order.payment === 'Refund' ? 'Refunded' : order.payment}
            </span>
          </div>

          <span className={`orders-status-badge ${getStatusClass(d.status)}`}>
            {d.status}
          </span>
        </div>
      </div>

      {/* Tracking Timeline */}
      <div className="orders-timeline-card">
        <div className="orders-timeline">
          {timelineSteps.map((step, idx) => (
            <div key={idx} className={`timeline-step ${step.done ? 'done' : ''}`}>
              <div className="timeline-dot-line">
                <div className={`timeline-dot ${step.done ? 'done' : ''} ${step.isRed ? 'red' : ''}`}>
                  {step.done && <Check className="timeline-check-icon" />}
                </div>
                {idx < timelineSteps.length - 1 && (
                  <div className={`timeline-connector ${timelineSteps[idx + 1].done ? 'done' : ''} ${timelineSteps[idx + 1].isRed ? 'red' : ''}`} />
                )}
              </div>
              <div className="timeline-info">
                <span className={`timeline-label ${step.done ? 'done' : ''} ${step.isRed ? 'red' : ''}`}>
                  {step.label}
                </span>
                <p className="timeline-desc">{step.desc}</p>
                <span className="timeline-date">{step.date}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Customer Complaint / Refund Request Section */}
      <div className="orders-side-card orders-complaint-section" style={{ boxShadow: '0 4px 20px rgba(0, 0, 0, 0.02)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <h3 className="orders-complaint-section-title" style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-dark)', margin: 0 }}>
            Customer Complaint / Refund Request
          </h3>
          <button 
            type="button"
            className="side-card-btn"
            onClick={() => {
              setNeedHelpActiveTab('track')
              setShowNeedHelpModal(true)
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: '600',
              color: 'var(--primary-dark, #6d28d9)',
              backgroundColor: 'var(--primary-soft, #ede9fe)',
              borderColor: 'var(--primary-light, #d8c2ff)'
            }}
          >
            <HelpCircle style={{ width: '13px', height: '13px' }} />
            Need Help & Complaints Portal ({complaintsList.length})
          </button>
        </div>
        
        {!order.complaint ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '4px 0' }}>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>No formal refund request filed on this order.</p>
            <button 
              type="button" 
              className="need-help-action-btn"
              onClick={() => {
                setNeedHelpActiveTab('raise')
                setShowNeedHelpModal(true)
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 13px',
                fontSize: '12px',
                fontWeight: '600',
                backgroundColor: 'var(--primary-soft, #ede9fe)',
                border: '1px solid var(--primary-light, #d8c2ff)',
                borderRadius: '8px',
                cursor: 'pointer',
                color: 'var(--primary-dark, #6d28d9)'
              }}
            >
              <PlusCircle style={{ width: '13px', height: '13px', color: 'var(--primary-color, #8b5cf6)' }} />
              Raise Complaint / Enquiry
            </button>
          </div>
        ) : (
          <div className="orders-complaint-details" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', fontSize: '13px', color: 'var(--text-muted)' }}>
            <div>Reason: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.reason}</strong></div>
            <div>Requested Amount: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.requestedAmount}</strong></div>
            <div>Request Date: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.requestDate}</strong></div>
            <div>Order Status: <strong style={{ color: 'var(--text-dark)' }}>{order.status}</strong></div>
            <div>Payment Method: <strong style={{ color: 'var(--text-dark)' }}>{order.paymentMethod}</strong></div>
            
            {isCodOrder && (
              <div>Refund Method: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.refundMethod || 'Managed by backend'}</strong></div>
            )}
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              Request Status: 
              <span className={`orders-status-badge ${order.complaint.status === 'Approved' ? 'status-delivered' : order.complaint.status === 'Rejected' ? 'status-cancelled' : 'status-shipped'}`} style={{ padding: '3px 8px', fontSize: '11px' }}>
                ● {order.complaint.status}
              </span>
            </div>

            {order.complaint.status === 'Approved' && order.complaint.refundStatus && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  Refund Status:
                  <span className={`orders-status-badge ${order.complaint.refundStatus === 'Completed' ? 'status-delivered' : 'status-shipped'}`} style={{ padding: '3px 8px', fontSize: '11px' }}>
                    ● {order.complaint.refundStatus}
                  </span>
                </div>
                {order.complaint.refundDate && (
                  <div>Refund Date: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.refundDate}</strong></div>
                )}
                {order.complaint.refundMethod && (
                  <div>Refund Destination: <strong style={{ color: 'var(--text-dark)' }}>{order.complaint.refundMethod}</strong></div>
                )}
              </>
            )}

            {/* Approval / Rejection actions */}
            {order.complaint.status === 'Pending' && (
              <div style={{ gridColumn: '1 / -1', marginTop: '12px', display: 'flex', gap: '12px', alignItems: 'center' }}>
                {order.status !== 'Delivered' ? (
                  <span style={{ color: '#ea580c', fontWeight: '600', fontSize: '12px' }}>
                    ⚠️ Refund is available after delivery confirmation. Current Order Status: {order.status}
                  </span>
                ) : (
                  <>
                    <button 
                      className="orders-refund-btn" 
                      onClick={() => setShowRejectModal(true)}
                      style={{ backgroundColor: '#f1f5f9', color: '#475569', borderColor: '#cbd5e1' }}
                    >
                      Reject Request
                    </button>
                    <button 
                      className="orders-refund-btn" 
                      onClick={() => {
                        const parsedAmt = order.complaint?.requestedAmount ? parseFloat(String(order.complaint.requestedAmount).replace(/[^\d.]/g, '')) : undefined
                        handleOpenRefundModal({
                          amount: parsedAmt,
                          reason: order.complaint?.reason || 'Partial refund for damaged product'
                        })
                      }}
                    >
                      Approve & Refund
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Product + Side panels */}
      <div className="orders-detail-main-grid">
        {/* Left column */}
        <div className="orders-detail-left">
          {/* Products List (Supports multiple products in an order) */}
          {d.products && d.products.length > 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-dark)', margin: '0 0 4px 0' }}>
                Order Products ({d.products.length})
              </h3>
              {d.products.map((prod, pIdx) => (
                <div 
                  key={prod.id || pIdx}
                  className="orders-product-card interactive"
                  onClick={() => handleOpenProductModal(prod)}
                  title="Click to view complete product catalog details"
                >
                  <img
                    src={prod.image}
                    alt={prod.name}
                    className="orders-product-img"
                    onError={(e) => { e.currentTarget.style.display = 'none' }}
                  />
                  <div className="orders-product-info">
                    <span className="orders-product-category-tag">ITEM #{pIdx + 1}</span>
                    <h3 className="orders-product-name">{prod.name}</h3>
                    
                    <div className="orders-product-meta-tags">
                      <span className="meta-tag">Size: <strong>{prod.size}</strong></span>
                      <span className="meta-tag">Color: <strong>{prod.color}</strong></span>
                      <span className="meta-tag">Qty: <strong>{prod.qty}</strong></span>
                    </div>

                    <div className="orders-product-rating">
                      <Star className="star-icon" />
                      <span>{prod.rating} Rating</span>
                    </div>
                    <div className="orders-product-price-row">
                      <span className="orders-final-price">{prod.price}</span>
                      <span className="orders-original-price">{getOriginalPrice(prod.price, prod.discount)}</span>
                      <span className="orders-discount-badge">{prod.discount}% OFF</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div 
              className="orders-product-card interactive"
              onClick={() => handleOpenProductModal(d.product)}
              title="Click to view complete product catalog details"
            >
              <img
                src={d.product.image}
                alt={d.product.name}
                className="orders-product-img"
                onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=200&h=200' }}
              />
              <div className="orders-product-info">
                <span className="orders-product-category-tag">PLATFORM PRODUCT</span>
                <h3 className="orders-product-name">{d.product.name}</h3>
                
                <div className="orders-product-meta-tags">
                  <span className="meta-tag">Size: <strong>{d.product.size}</strong></span>
                  <span className="meta-tag">Color: <strong>{d.product.color}</strong></span>
                  <span className="meta-tag">Qty: <strong>{d.product.qty}</strong></span>
                </div>

                <div className="orders-product-rating">
                  <Star className="star-icon" />
                  <span>{d.product.rating} Rating</span>
                </div>
                <div className="orders-product-price-row">
                  <span className="orders-final-price">{d.product.price}</span>
                  <span className="orders-original-price">{getOriginalPrice(d.product.price, d.product.discount)}</span>
                  <span className="orders-discount-badge">{d.product.discount}% OFF</span>
                </div>
              </div>
            </div>
          )}

          {/* Pricing Summary */}
          <div className="orders-pricing-card">
            <div className="pricing-header">
              <h3>Pricing Details</h3>
            </div>
            <div className="pricing-row">
              <span>Total Product Price</span>
              <span>{d.pricing.product}</span>
            </div>
            <div className="pricing-row">
              <span>Delivery Charges</span>
              <span className="delivery-free">{d.pricing.delivery}</span>
            </div>
            <div className="pricing-row total">
              <span>Total Amount</span>
              <span className="total-value">{d.pricing.total}</span>
            </div>
            
            <div className="pricing-footer-flex" style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', width: '100%' }}>
                <div className="orders-prepaid-badge" style={{ margin: 0 }}>
                  <CreditCard style={{ width: '14px', height: '14px' }} />
                  <span>{order.paymentMethod === 'Cash on Delivery' ? 'Cash on Delivery' : 'Prepaid Order'}</span>
                </div>
                {parseFloat(d.pricing.saved.replace(/[^\d]/g, '')) > 0 && (
                  <div className="orders-savings-note" style={{ margin: 0 }}>
                    🎉 You saved {d.pricing.saved} on this order
                  </div>
                )}
              </div>
              <div className="payment-metadata-rows" style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px', width: '100%' }}>
                <div>Payment Method: <strong style={{ color: 'var(--text-dark)' }}>{order.paymentMethod || 'Online'}</strong></div>
                <div>Transaction ID: <strong style={{ color: 'var(--text-dark)', fontFamily: 'monospace' }}>{order.transactionId || 'Not available'}</strong></div>

                {Number(order.amountRefunded || 0) > 0 && (
                  <div style={{
                    marginTop: '8px',
                    padding: '8px 12px',
                    backgroundColor: '#fee2e2',
                    border: '1px solid #fecaca',
                    borderRadius: '8px',
                    fontSize: '12px',
                    color: '#991b1b',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}>
                    <div style={{ fontWeight: '700', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Refund Status</span>
                      <span style={{ fontSize: '11px', textTransform: 'uppercase', backgroundColor: '#ef4444', color: '#fff', padding: '1px 6px', borderRadius: '4px' }}>
                        {order.refundStatus || 'Processed'}
                      </span>
                    </div>
                    <div>Total Refunded: <strong>₹{order.amountRefunded}</strong></div>
                    {order.refundDetails?.refundId && (
                      <div style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                        Refund ID: {order.refundDetails.refundId}
                      </div>
                    )}
                  </div>
                )}

                {!isCodOrder && (
                  <button 
                    type="button"
                    className="orders-refund-btn"
                    onClick={() => handleOpenRefundModal()}
                    title="Process Refund for this Order"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      width: '100%',
                      marginTop: '8px',
                      padding: '8px 14px',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      cursor: 'pointer'
                    }}
                  >
                    <RotateCcw style={{ width: '14px', height: '14px' }} />
                    <span>Process Payment Refund</span>
                  </button>
                )}

                <button 
                  type="button"
                  className="orders-download-invoice-btn"
                  onClick={handleDownloadInvoice}
                  title="Download Tax Invoice in PDF"
                  style={{
                    justifyContent: 'center',
                    gap: '8px',
                    width: '100%',
                    marginTop: '10px',
                    padding: '9px 14px',
                  }}
                >
                  <FileText style={{ width: '14px', height: '14px' }} />
                  <span>Download Invoice (PDF)</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="orders-detail-right">
          {/* Vendor Details */}
          <div className="orders-side-card interactive" onClick={(e) => handleCopy(d.vendor.name, 'Vendor Name', e)}>
            <div className="orders-side-card-header">
              <Store style={{ width: '16px', height: '16px' }} />
              Vendor Details
            </div>
            <div className="orders-side-content">
              <p className="orders-side-value bold">{d.vendor.name}</p>
              <div className="side-card-section">
                <p className="orders-side-label">Business Address</p>
                <p className="orders-side-value address-text">{d.vendor.address}</p>
              </div>
              <div className="side-card-section">
                <p className="orders-side-label">GST Number</p>
                <p className="orders-side-value gst-badge">{d.vendor.gst}</p>
              </div>
              <div className="side-card-actions">
                <button className="side-card-btn" onClick={(e) => handleCopy(d.vendor.gst, 'GST Number', e)}>
                  Copy GST
                </button>
                <button className="side-card-btn" onClick={(e) => handleCopy(d.vendor.address, 'Business Address', e)}>
                  Copy Address
                </button>
              </div>
            </div>
          </div>

          {/* Customer Details */}
          <div className="orders-side-card interactive" onClick={(e) => handleCopy(d.customer.name, 'Customer Name', e)}>
            <div className="orders-side-card-header">
              <User style={{ width: '16px', height: '16px' }} />
              Customer Details
            </div>
            <div className="orders-side-content">
              <div className="customer-profile-row">
                <div className="customer-avatar-initials">
                  {d.customer.name ? d.customer.name.split(' ').map(n=>n[0]).join('') : 'C'}
                </div>
                <div>
                  <p className="orders-side-value bold">{d.customer.name}</p>
                  <p className="orders-side-value email-text">{d.customer.email}</p>
                </div>
              </div>
              <div className="side-card-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <a 
                  href={`mailto:${d.customer.email}`} 
                  className="side-card-btn" 
                  onClick={(e) => e.stopPropagation()}
                  style={{ textDecoration: 'none' }}
                >
                  Send Email
                </a>
                <button className="side-card-btn" onClick={(e) => handleCopy(d.customer.email, 'Customer Email', e)}>
                  Copy Email
                </button>
                <button 
                  type="button"
                  className="side-card-btn" 
                  onClick={(e) => {
                    e.stopPropagation()
                    setNeedHelpActiveTab('track')
                    setShowNeedHelpModal(true)
                  }}
                  style={{
                    backgroundColor: 'var(--primary-soft, #ede9fe)',
                    color: 'var(--primary-dark, #6d28d9)',
                    borderColor: 'var(--primary-light, #d8c2ff)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontWeight: '600'
                  }}
                >
                  <HelpCircle style={{ width: '13px', height: '13px' }} />
                  Need Help?
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated Need Help? Section */}
          <div className="orders-side-card need-help-side-card">
            <div className="orders-side-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <HelpCircle style={{ width: '16px', height: '16px', color: 'var(--primary-color, #8b5cf6)' }} />
                <span>Need Help?</span>
              </div>
              <span style={{ 
                fontSize: '11px', 
                padding: '2px 8px', 
                borderRadius: '12px', 
                backgroundColor: complaintsList.some(c => c.status === 'Open' || c.status === 'Pending') ? '#fef3c7' : 'var(--primary-soft, #ede9fe)',
                color: complaintsList.some(c => c.status === 'Open' || c.status === 'Pending') ? '#92400e' : 'var(--primary-dark, #6d28d9)',
                fontWeight: '600' 
              }}>
                {complaintsList.filter(c => c.status !== 'Resolved').length} Active
              </span>
            </div>
            <div className="orders-side-content">
              <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 12px 0', lineHeight: '1.45' }}>
                Order issues, cancellations, or refund queries? Raise complaints, submit enquiries & track status.
              </p>

              <div className="need-help-btn-group" style={{ display: 'flex', gap: '8px', flexDirection: 'column' }}>
                <button 
                  type="button"
                  className="need-help-primary-btn"
                  onClick={() => {
                    setNeedHelpActiveTab('raise')
                    setShowNeedHelpModal(true)
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '9px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: 'var(--primary-color, #8b5cf6)',
                    color: '#ffffff',
                    fontWeight: '600',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(139, 92, 246, 0.25)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <PlusCircle style={{ width: '15px', height: '15px' }} />
                  Raise Complaint / Enquiry
                </button>

                <button 
                  type="button"
                  className="need-help-secondary-btn"
                  onClick={() => {
                    setNeedHelpActiveTab('track')
                    setShowNeedHelpModal(true)
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontWeight: '600',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Clock style={{ width: '15px', height: '15px', color: '#64748b' }} />
                  Track Complaint Status ({complaintsList.length})
                </button>
              </div>

              {complaintsList.length > 0 && (
                <div 
                  onClick={() => {
                    setNeedHelpActiveTab('track')
                    setShowNeedHelpModal(true)
                  }}
                  style={{
                    marginTop: '12px',
                    padding: '10px 12px',
                    backgroundColor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    cursor: 'pointer'
                  }}
                  title="Click to view full ticket details & timeline"
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '700', color: '#1e293b' }}>{complaintsList[0].ticketId}</span>
                    <span className={`ticket-status-pill ${complaintsList[0].status.toLowerCase().replace(/\s+/g, '-')}`} style={{ fontSize: '10px', padding: '2px 7px' }}>
                      {complaintsList[0].status}
                    </span>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#475569', fontWeight: '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {complaintsList[0].subject}
                  </div>
                  <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '3px' }}>
                    {complaintsList[0].category} • {complaintsList[0].date}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Shipping Address */}
          <div className="orders-side-card interactive" onClick={(e) => handleCopy(d.shipping, 'Shipping Address', e)}>
            <div className="orders-side-card-header">
              <MapPin style={{ width: '16px', height: '16px' }} />
              Shipping Address
            </div>
            <div className="orders-side-content">
              <p className="orders-side-value bold">{d.customer.name}</p>
              <p className="orders-side-value address-text shipping-text">{d.shipping}</p>
              <div className="side-card-actions">
                <button className="side-card-btn" onClick={(e) => handleCopy(d.shipping, 'Shipping Address', e)}>
                  Copy Address
                </button>
                <a 
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.shipping)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="side-card-btn"
                  onClick={(e) => e.stopPropagation()}
                  style={{ textDecoration: 'none' }}
                >
                  View on Map
                </a>
              </div>
            </div>
          </div>

          {/* RoutikQ Shipping & Courier Card (Ready for RoutikQ API integration) */}
          <div className="orders-side-card" style={{ borderColor: '#c7d2fe', backgroundColor: '#fafaff' }}>
            <div className="orders-side-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <Truck style={{ width: '16px', height: '16px', color: '#4f46e5' }} />
                Courier &amp; Shipping (RoutikQ)
              </span>
              <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', backgroundColor: '#e0e7ff', color: '#3730a3' }}>
                {order.raw?.shipping?.shipmentStatus || (order.raw?.awbCode ? 'AWB ASSIGNED' : 'READY')}
              </span>
            </div>
            <div className="orders-side-content" style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Method</span>
                <strong style={{ textTransform: 'uppercase' }}>{order.raw?.shippingMethod || 'standard'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Courier Partner</span>
                <strong>{order.raw?.courierName || order.raw?.shipping?.courierName || 'Pending Assignment'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>AWB Number</span>
                <strong style={{ fontFamily: 'monospace' }}>{order.raw?.awbCode || order.raw?.shipping?.awb || 'Not generated'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)' }}>Weight / Box</span>
                <strong>
                  {order.raw?.shipping?.weightKg || 0.5} kg •{' '}
                  {order.raw?.shipping?.dimensions
                    ? `${order.raw.shipping.dimensions.lengthCm || 20}×${order.raw.shipping.dimensions.breadthCm || 15}×${order.raw.shipping.dimensions.heightCm || 10} cm`
                    : '20×15×10 cm'}
                </strong>
              </div>
              <div className="side-card-actions" style={{ marginTop: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="side-card-btn"
                  style={{ backgroundColor: '#4f46e5', color: '#ffffff', borderColor: '#4f46e5' }}
                  onClick={() => triggerToast('RoutikQ Shipment API will be connected in the shipping setup step.')}
                >
                  Ship via RoutikQ
                </button>
                <button
                  type="button"
                  className="side-card-btn"
                  disabled={!order.raw?.shipping?.labelUrl}
                  onClick={() => order.raw?.shipping?.labelUrl && window.open(order.raw.shipping.labelUrl, '_blank', 'noopener,noreferrer')}
                >
                  Label PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Product Details & Catalog Modal */}
      {selectedProductModal && (
        <div 
          className="orders-product-modal-overlay"
          onClick={() => {
            setSelectedProductModal(null)
            setIsProductLightboxOpen(false)
            setProductLightboxZoom(1)
          }}
        >
          <div 
            className="orders-product-modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="orders-product-modal-header">
              <div className="orders-product-modal-title-box">
                <div className="orders-product-modal-eyebrow">
                  <span className="orders-product-modal-cat-badge">{selectedProductModal.category}</span>
                  <span className="orders-product-modal-sku-badge">{selectedProductModal.sku}</span>
                </div>
                <h3 className="orders-product-modal-title">{selectedProductModal.name}</h3>
              </div>

              <div className="orders-product-modal-header-actions">
                <span className={`orders-product-modal-status-pill ${selectedProductModal.status}`}>
                  ● {selectedProductModal.status === 'out-of-stock' ? 'Out of Stock' : 'In Stock'}
                </span>
                <button
                  type="button"
                  className="orders-product-modal-close-btn"
                  onClick={() => setSelectedProductModal(null)}
                  title="Close Product Details (Esc)"
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="orders-product-modal-body">
              <div className="orders-product-modal-grid">
                
                {/* Left Column: Image Slider + Specs */}
                <div className="orders-product-modal-left">
                  {/* Slider Card */}
                  <div 
                    className="orders-product-slider-card"
                    onClick={() => {
                      setIsProductLightboxOpen(true)
                      setProductLightboxZoom(1)
                    }}
                    title="Click to Enlarge / Fullscreen"
                  >
                    {selectedProductModal.images?.length > 1 && (
                      <button
                        type="button"
                        className="orders-product-slider-nav-btn prev"
                        onClick={(e) => {
                          e.stopPropagation()
                          setActiveProductSlide(prev => (prev === 0 ? selectedProductModal.images.length - 1 : prev - 1))
                        }}
                        title="Previous Image"
                      >
                        <ChevronLeft style={{ width: '18px', height: '18px' }} />
                      </button>
                    )}

                    <img 
                      src={selectedProductModal.images?.[activeProductSlide] || selectedProductModal.image} 
                      alt={selectedProductModal.name}
                      className="orders-product-slider-img"
                      onError={(e) => {
                        e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=400&h=400'
                      }}
                    />

                    <button
                      type="button"
                      className="orders-product-enlarge-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        setIsProductLightboxOpen(true)
                        setProductLightboxZoom(1)
                      }}
                      title="Open in Full Screen (Enlarge)"
                    >
                      <Maximize2 style={{ width: '13px', height: '13px' }} />
                      <span>Enlarge</span>
                    </button>

                    {selectedProductModal.images?.length > 1 && (
                      <div className="orders-product-slide-counter">
                        {activeProductSlide + 1} / {selectedProductModal.images.length}
                      </div>
                    )}

                    {selectedProductModal.images?.length > 1 && (
                      <button
                        type="button"
                        className="orders-product-slider-nav-btn next"
                        onClick={(e) => {
                          e.stopPropagation()
                          setActiveProductSlide(prev => (prev >= selectedProductModal.images.length - 1 ? 0 : prev + 1))
                        }}
                        title="Next Image"
                      >
                        <ChevronRight style={{ width: '18px', height: '18px' }} />
                      </button>
                    )}
                  </div>

                  {/* Thumbnails */}
                  {selectedProductModal.images?.length > 1 && (
                    <div className="orders-product-modal-thumbs">
                      {selectedProductModal.images.map((img, tIdx) => (
                        <img 
                          key={tIdx}
                          src={img}
                          alt={`Thumbnail angle ${tIdx + 1}`}
                          className={`orders-product-modal-thumb ${tIdx === activeProductSlide ? 'active' : ''}`}
                          onClick={() => setActiveProductSlide(tIdx)}
                          onError={(e) => {
                            e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=200&h=200'
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Product Specification Card */}
                  <div className="orders-product-spec-card">
                    <div className="orders-product-spec-title">
                      <Package style={{ width: '15px', height: '15px', color: 'var(--primary-color, #8b5cf6)' }} />
                      Product Specifications
                    </div>
                    <div className="orders-product-spec-list">
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Layers style={{ width: '14px', height: '14px' }} /> Category
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.category}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Tag style={{ width: '14px', height: '14px' }} /> Brand
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.brand}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Package style={{ width: '14px', height: '14px' }} /> SKU
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.sku}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Palette style={{ width: '14px', height: '14px' }} /> Color
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.color}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          Size
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.size}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Calendar style={{ width: '14px', height: '14px' }} /> Catalog Date
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.addedDate}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <ShieldCheck style={{ width: '14px', height: '14px' }} /> Return Policy
                        </span>
                        <span className="orders-product-spec-val">{selectedProductModal.returnPolicy}</span>
                      </div>
                      <div className="orders-product-spec-row">
                        <span className="orders-product-spec-key">
                          <Truck style={{ width: '14px', height: '14px', color: 'var(--primary-color, #8b5cf6)' }} /> Expected Delivery
                        </span>
                        <span className="orders-product-spec-val" style={{ color: 'var(--primary-dark, #6d28d9)', fontWeight: '700' }}>
                          {selectedProductModal.deliveryTime || 'Delivery within 3–5 business days'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Pricing, Stats, Description, Vendor */}
                <div className="orders-product-modal-right">
                  {/* Price Banner */}
                  <div className="orders-product-price-banner">
                    <div className="orders-product-price-left">
                      <span className="orders-product-price-main">{selectedProductModal.price}</span>
                      {selectedProductModal.originalPrice && (
                        <span className="orders-product-price-orig">{selectedProductModal.originalPrice}</span>
                      )}
                      {selectedProductModal.discount > 0 && (
                        <span className="orders-product-discount-badge">{selectedProductModal.discount}% OFF</span>
                      )}
                    </div>
                    {selectedProductModal.saved && (
                      <div className="orders-product-savings-callout">
                        🎉 Save {selectedProductModal.saved}
                      </div>
                    )}
                  </div>

                  {/* Expected Delivery Banner */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--primary-soft, #ede9fe)',
                      border: '1px solid var(--primary-light, #d8c2ff)',
                      marginBottom: '16px'
                    }}
                  >
                    <Truck style={{ width: '20px', height: '20px', color: 'var(--primary-color, #8b5cf6)', flexShrink: 0 }} />
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: 'var(--primary-dark, #6d28d9)' }}>
                        {selectedProductModal.deliveryTime || 'Delivery within 3–5 business days'}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)' }}>
                        Standard doorstep delivery with live tracking & courier updates
                      </span>
                    </div>
                  </div>

                  {/* Rating */}
                  <div className="orders-product-rating-row">
                    <div className="orders-product-rating-stars">
                      <Star style={{ width: '16px', height: '16px', fill: '#f59e0b', color: '#f59e0b' }} />
                      <Star style={{ width: '16px', height: '16px', fill: '#f59e0b', color: '#f59e0b' }} />
                      <Star style={{ width: '16px', height: '16px', fill: '#f59e0b', color: '#f59e0b' }} />
                      <Star style={{ width: '16px', height: '16px', fill: '#f59e0b', color: '#f59e0b' }} />
                      <Star style={{ width: '16px', height: '16px', fill: '#f59e0b', color: '#f59e0b' }} />
                    </div>
                    <strong>{selectedProductModal.rating ?? '—'}</strong>
                    <span>({selectedProductModal.reviewCount ?? 0} Customer Reviews)</span>
                  </div>

                  {/* RoutikQ Logistics & Wallet UI Banner (Ready for Integration) */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '14px 18px',
          marginBottom: '18px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Truck style={{ width: '20px', height: '20px' }} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>
              RoutikQ Courier &amp; Fulfillment Hub
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Wallet Balance: <strong>—</strong> • Default Mode: <strong>Surface / Air</strong> • Pickup Warehouse: <strong>Ready for Sync</strong>
            </div>
          </div>
        </div>
        <span style={{ fontSize: '11.5px', fontWeight: '700', padding: '5px 12px', borderRadius: '999px', backgroundColor: '#e0e7ff', color: '#3730a3' }}>
          Shipping UI Ready (Pending API Keys)
        </span>
      </div>

      {/* Stats Cards */}
                  <div className="orders-product-stat-cards">
                    <div className="orders-product-stat-box">
                      <span className="orders-product-stat-val">{selectedProductModal.stock ?? '—'} units</span>
                      <span className="orders-product-stat-lbl">Stock Availability</span>
                    </div>
                    <div className="orders-product-stat-box">
                      <span className="orders-product-stat-val">{selectedProductModal.sales ?? 0}</span>
                      <span className="orders-product-stat-lbl">Total Sales / Units</span>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="orders-product-desc-box">
                    <div className="orders-product-desc-title">Product Description</div>
                    <p className="orders-product-desc-text">{selectedProductModal.description}</p>
                  </div>

                  {/* Tags */}
                  {selectedProductModal.tags && selectedProductModal.tags.length > 0 && (
                    <div className="orders-product-tags-box">
                      <div className="orders-product-tags-title">Tags & Search Keywords</div>
                      <div className="orders-product-tags-flex">
                        {selectedProductModal.tags.map((tg, idx) => (
                          <span key={idx} className="orders-product-tag-chip">
                            #{tg}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Vendor Info Box */}
                  <div className="orders-product-vendor-info-box">
                    <div className="orders-product-vendor-header">
                      <div className="orders-product-vendor-title">
                        <Store style={{ width: '15px', height: '15px', color: 'var(--primary-color, #8b5cf6)' }} />
                        Vendor & Manufacturer Details
                      </div>
                      <span className="orders-product-spec-val" style={{ fontSize: '11px', color: '#64748b' }}>
                        GST: {selectedProductModal.vendorDetails?.gst || '27AAAA0000A1Z5'}
                      </span>
                    </div>
                    <div className="orders-product-vendor-content">
                      <div className="orders-product-vendor-name">{selectedProductModal.vendorDetails?.name}</div>
                      <div>{selectedProductModal.vendorDetails?.address}</div>
                    </div>
                  </div>
                </div>

              </div>
            </div>

            {/* Modal Footer */}
            <div className="orders-product-modal-footer">
              <button
                type="button"
                className="orders-product-footer-btn secondary"
                onClick={(e) => handleCopy(selectedProductModal.sku, 'Product SKU', e)}
              >
                <Copy style={{ width: '14px', height: '14px' }} />
                <span>Copy SKU</span>
              </button>
              <button
                type="button"
                className="orders-product-footer-btn secondary"
                onClick={(e) => {
                  const detailsText = `${selectedProductModal.name} | SKU: ${selectedProductModal.sku} | Price: ${selectedProductModal.price} | Brand: ${selectedProductModal.brand} | Category: ${selectedProductModal.category}`
                  handleCopy(detailsText, 'Product Details', e)
                }}
              >
                <Copy style={{ width: '14px', height: '14px' }} />
                <span>Copy Product Details</span>
              </button>
              <button
                type="button"
                className="orders-product-footer-btn primary"
                onClick={() => setSelectedProductModal(null)}
              >
                Done / Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Fullscreen Modal */}
      {isProductLightboxOpen && selectedProductModal && (
        <div 
          className="orders-product-lightbox-overlay"
          onClick={() => {
            setIsProductLightboxOpen(false)
            setProductLightboxZoom(1)
          }}
        >
          <div 
            className="orders-product-lightbox-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="orders-product-lightbox-header">
              <div className="orders-product-lightbox-title">
                <h4>{selectedProductModal.name}</h4>
                <span>Image {activeProductSlide + 1} of {selectedProductModal.images?.length || 1}</span>
              </div>
              <div className="orders-product-lightbox-actions">
                <button
                  type="button"
                  className="orders-product-lightbox-action-btn"
                  onClick={() => setProductLightboxZoom(prev => (prev >= 2.5 ? 1 : prev + 0.5))}
                  title={productLightboxZoom > 1 ? "Reset Zoom" : "Zoom In"}
                >
                  {productLightboxZoom > 1 ? (
                    <ZoomOut style={{ width: '16px', height: '16px' }} />
                  ) : (
                    <ZoomIn style={{ width: '16px', height: '16px' }} />
                  )}
                  <span>{Math.round(productLightboxZoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  className="orders-product-lightbox-action-btn close"
                  onClick={() => {
                    setIsProductLightboxOpen(false)
                    setProductLightboxZoom(1)
                  }}
                  title="Close Full Screen (Esc)"
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div className="orders-product-lightbox-stage">
              {selectedProductModal.images?.length > 1 && (
                <button
                  type="button"
                  className="orders-product-lightbox-nav-btn prev"
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveProductSlide(prev => (prev === 0 ? selectedProductModal.images.length - 1 : prev - 1))
                  }}
                  title="Previous Image (Left Arrow)"
                >
                  <ChevronLeft style={{ width: '24px', height: '24px' }} />
                </button>
              )}

              <div className="orders-product-lightbox-img-wrap">
                <img 
                  src={selectedProductModal.images?.[activeProductSlide] || selectedProductModal.image} 
                  alt={selectedProductModal.name}
                  className="orders-product-lightbox-img"
                  style={{
                    transform: `scale(${productLightboxZoom})`,
                    cursor: productLightboxZoom > 1 ? 'zoom-out' : 'zoom-in'
                  }}
                  onClick={() => setProductLightboxZoom(prev => (prev === 1 ? 1.8 : 1))}
                  onError={(e) => {
                    e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=800&h=800'
                  }}
                />
              </div>

              {selectedProductModal.images?.length > 1 && (
                <button
                  type="button"
                  className="orders-product-lightbox-nav-btn next"
                  onClick={(e) => {
                    e.stopPropagation()
                    setActiveProductSlide(prev => (prev >= selectedProductModal.images.length - 1 ? 0 : prev + 1))
                  }}
                  title="Next Image (Right Arrow)"
                >
                  <ChevronRight style={{ width: '24px', height: '24px' }} />
                </button>
              )}
            </div>

            {/* Lightbox Thumbs */}
            {selectedProductModal.images?.length > 1 && (
              <div className="orders-product-lightbox-thumbs">
                {selectedProductModal.images.map((img, lIdx) => (
                  <img 
                    key={lIdx}
                    src={img}
                    alt={`Thumb ${lIdx + 1}`}
                    className={`orders-product-lightbox-thumb ${lIdx === activeProductSlide ? 'active' : ''}`}
                    onClick={() => {
                      setActiveProductSlide(lIdx)
                      setProductLightboxZoom(1)
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Need Help? Support & Complaints Portal Modal */}
      {showNeedHelpModal && (
        <div className="need-help-modal-overlay" onClick={() => setShowNeedHelpModal(false)}>
          <div className="need-help-modal-card" onClick={(e) => e.stopPropagation()}>
            {/* Header */}
            <div className="need-help-modal-header">
              <div>
                <h3>
                  <HelpCircle style={{ width: '20px', height: '20px', color: 'var(--primary-color, #8b5cf6)' }} />
                  Need Help? Customer Support & Complaints Portal
                </h3>
                <p>Order {order.id || order._id} • Customer: {d.customer.name} ({d.customer.email})</p>
              </div>
              <button 
                type="button" 
                className="need-help-close-btn"
                onClick={() => setShowNeedHelpModal(false)}
                aria-label="Close Help Modal"
              >
                <X style={{ width: '16px', height: '16px' }} />
              </button>
            </div>

            {/* Tabs */}
            <div className="need-help-tabs">
              <button 
                type="button"
                className={`need-help-tab-btn ${needHelpActiveTab === 'track' ? 'active' : ''}`}
                onClick={() => setNeedHelpActiveTab('track')}
              >
                <Clock style={{ width: '15px', height: '15px' }} />
                <span>Track Complaint Status</span>
                <span className="need-help-tab-badge">{complaintsList.length}</span>
              </button>
              <button 
                type="button"
                className={`need-help-tab-btn ${needHelpActiveTab === 'raise' ? 'active' : ''}`}
                onClick={() => setNeedHelpActiveTab('raise')}
              >
                <PlusCircle style={{ width: '15px', height: '15px' }} />
                <span>Raise New Complaint / Enquiry</span>
              </button>
            </div>

            {/* Body */}
            <div className="need-help-modal-body">
              {needHelpActiveTab === 'track' ? (
                <div>
                  {complaintsList.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                      <HelpCircle style={{ width: '40px', height: '40px', color: '#94a3b8', margin: '0 auto 12px auto' }} />
                      <h4 style={{ margin: '0 0 6px 0', color: '#1e293b' }}>No complaints or enquiries yet</h4>
                      <p style={{ margin: '0 0 16px 0', fontSize: '13px' }}>Need help with refunds, returns, cancellations or delivery?</p>
                      <button 
                        type="button"
                        className="orders-modal-btn approve"
                        onClick={() => setNeedHelpActiveTab('raise')}
                      >
                        Raise Complaint Now
                      </button>
                    </div>
                  ) : (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                        <span style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>
                          Viewing {complaintsList.length} registered enquiry / complaint ticket(s)
                        </span>
                        <button 
                          type="button"
                          onClick={() => setNeedHelpActiveTab('raise')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '6px 12px',
                            fontSize: '12px',
                            fontWeight: '600',
                            backgroundColor: 'var(--primary-soft, #ede9fe)',
                            color: 'var(--primary-dark, #6d28d9)',
                            border: '1px solid var(--primary-light, #d8c2ff)',
                            borderRadius: '8px',
                            cursor: 'pointer'
                          }}
                        >
                          <PlusCircle style={{ width: '13px', height: '13px' }} />
                          + Raise Another Ticket
                        </button>
                      </div>

                      {complaintsList.map((ticket) => (
                        <div key={ticket.ticketId} className="help-ticket-card">
                          <div className="help-ticket-header">
                            <span className="help-ticket-id">{ticket.ticketId}</span>
                            <div className="help-ticket-badges">
                              <span className={`ticket-priority-pill ${ticket.priority.toLowerCase()}`}>
                                {ticket.priority} Priority
                              </span>
                              <span className={`ticket-status-pill ${ticket.status.toLowerCase().replace(/\s+/g, '-')}`}>
                                ● {ticket.status}
                              </span>
                            </div>
                          </div>

                          <div style={{ fontSize: '12px', color: 'var(--primary-dark, #6d28d9)', fontWeight: '600', marginBottom: '4px' }}>
                            Category: {ticket.category}
                          </div>
                          <h4 className="help-ticket-subject">{ticket.subject}</h4>
                          <p className="help-ticket-desc" style={{ whiteSpace: 'pre-line' }}>{ticket.description}</p>

                          {/* Progress Nodes */}
                          <div className="help-ticket-timeline-row">
                            {ticket.timeline && ticket.timeline.map((step, sIdx) => (
                              <div key={sIdx} className="help-timeline-node">
                                <span className="help-node-title" style={{ color: step.done ? 'var(--primary-dark, #6d28d9)' : '#64748b' }}>
                                  {step.done ? (
                                    <CheckCircle2 style={{ width: '13px', height: '13px', color: 'var(--primary-color, #8b5cf6)' }} />
                                  ) : (
                                    <span style={{ width: '13px', height: '13px', borderRadius: '50%', border: '2px solid #cbd5e1', display: 'inline-block' }} />
                                  )}
                                  {step.title}
                                </span>
                                <span className="help-node-time">{step.time}</span>
                              </div>
                            ))}
                          </div>

                          {/* Admin Response */}
                          {ticket.adminResponse && (
                            <div className="help-response-box">
                              <div className="help-response-title">Support Team & Admin Response:</div>
                              <p className="help-response-text">{ticket.adminResponse}</p>
                            </div>
                          )}

                          {/* Quick Follow-up Section */}
                          <div style={{ marginTop: '14px', display: 'flex', gap: '8px' }}>
                            <input 
                              type="text"
                              placeholder="Write a follow-up reply or query to support..."
                              value={complaintFollowUpMsg}
                              onChange={(e) => setComplaintFollowUpMsg(e.target.value)}
                              style={{
                                flex: 1,
                                padding: '8px 12px',
                                fontSize: '12.5px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '6px',
                                outline: 'none'
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSendFollowUp(ticket.ticketId)
                              }}
                            />
                            <button 
                              type="button"
                              onClick={() => handleSendFollowUp(ticket.ticketId)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '8px 14px',
                                backgroundColor: 'var(--primary-color, #8b5cf6)',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '8px',
                                fontSize: '12px',
                                fontWeight: '600',
                                cursor: 'pointer'
                              }}
                            >
                              <Send style={{ width: '12px', height: '12px' }} />
                              Reply
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <form className="raise-complaint-form" onSubmit={handleRaiseComplaint}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
                    <div className="form-group-help">
                      <label htmlFor="complaint-category">Issue / Enquiry Category <span style={{ color: '#ef4444' }}>*</span></label>
                      <select 
                        id="complaint-category"
                        value={newComplaintForm.category}
                        onChange={(e) => setNewComplaintForm(prev => ({ ...prev, category: e.target.value }))}
                        required
                      >
                        <option value="Damaged / Defective Product">Damaged / Defective Product</option>
                        <option value="Refund Request / Status Enquiry">Refund Request / Status Enquiry</option>
                        <option value="Order Cancellation Request">Order Cancellation Request</option>
                        <option value="Delivery Delay & Tracking Issue">Delivery Delay & Tracking Issue</option>
                        <option value="Wrong Item or Size Received">Wrong Item or Size Received</option>
                        <option value="Payment & Billing Query">Payment & Billing Query</option>
                        <option value="Other Order Enquiry">Other Order Enquiry</option>
                      </select>
                    </div>

                    <div className="form-group-help">
                      <label htmlFor="complaint-priority">Priority Level <span style={{ color: '#ef4444' }}>*</span></label>
                      <select 
                        id="complaint-priority"
                        value={newComplaintForm.priority}
                        onChange={(e) => setNewComplaintForm(prev => ({ ...prev, priority: e.target.value }))}
                        required
                      >
                        <option value="Normal">Normal (Standard Query)</option>
                        <option value="High">High (Needs Rapid Resolution)</option>
                        <option value="Urgent">Urgent (Damaged / Cancel / Refund)</option>
                        <option value="Low">Low (General Feedback)</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group-help">
                    <label htmlFor="complaint-subject">Subject / Title <span style={{ color: '#ef4444' }}>*</span></label>
                    <input 
                      id="complaint-subject"
                      type="text"
                      placeholder="e.g. Received damaged headphones with broken outer packaging"
                      value={newComplaintForm.subject}
                      onChange={(e) => setNewComplaintForm(prev => ({ ...prev, subject: e.target.value }))}
                      required
                    />
                  </div>

                  <div className="form-group-help">
                    <label htmlFor="complaint-description">Detailed Description & Complaint Details <span style={{ color: '#ef4444' }}>*</span></label>
                    <textarea 
                      id="complaint-description"
                      rows={4}
                      placeholder="Please explain what happened with your order, cancellation, or refund request. Include any relevant details like delivery timing, packaging state, or preferred refund method..."
                      value={newComplaintForm.description}
                      onChange={(e) => setNewComplaintForm(prev => ({ ...prev, description: e.target.value }))}
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', backgroundColor: '#f8fafc', padding: '12px 14px', borderRadius: '8px' }}>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Customer Name</span>
                      <strong style={{ fontSize: '13px', color: '#0f172a' }}>{d.customer.name}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Registered Email</span>
                      <strong style={{ fontSize: '13px', color: '#0f172a' }}>{d.customer.email}</strong>
                    </div>
                  </div>

                  <div className="raise-complaint-actions">
                    <button 
                      type="button" 
                      className="orders-modal-btn cancel"
                      onClick={() => setNeedHelpActiveTab('track')}
                      disabled={submittingComplaint}
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit" 
                      className="orders-modal-btn approve"
                      disabled={submittingComplaint}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: 'var(--primary-color, #8b5cf6)'
                      }}
                    >
                      {submittingComplaint ? (
                        <>
                          <RotateCw className="spin-animation" style={{ width: '14px', height: '14px' }} />
                          Submitting Ticket...
                        </>
                      ) : (
                        <>
                          <Send style={{ width: '14px', height: '14px' }} />
                          Submit Complaint / Enquiry
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ─────────────────────────────────────────
   Main Component
───────────────────────────────────────── */
function OrdersManagement({ initialSearchQuery }) {
  const [ordersList, setOrdersList] = useState([])
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery || '')
  const [statusFilter, setStatusFilter] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('')
  const [summary, setSummary] = useState(null)
  const [selectedOrderIds, setSelectedOrderIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)
  const [viewedOrder, setViewedOrder] = useState(null)
  const [orderDetailLoading, setOrderDetailLoading] = useState(false)
  const [orderDetailError, setOrderDetailError] = useState(null)
  const viewOrderSeqRef = useRef(0)

  // API State
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [statusUpdating, setStatusUpdating] = useState(false)
  const [cancellingOrder, setCancellingOrder] = useState(false)
  const [fetchError, setFetchError] = useState(null)
  const [toastMessage, setToastMessage] = useState(null)

  // Manual refresh with loading indicator & success toast
  const handleManualRefresh = async () => {
    try {
      setIsRefreshing(true)
      const [success] = await Promise.all([
        fetchOrders(),
        new Promise(resolve => setTimeout(resolve, 600))
      ])
      showToast(success ? 'Orders refreshed successfully' : 'Unable to refresh orders.', success ? 'success' : 'error')
    } catch (err) {
      console.error('Refresh orders error:', err)
      showToast('Unable to refresh orders.', 'error')
    } finally {
      setIsRefreshing(false)
    }
  }

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [paginationData, setPaginationData] = useState({
    currentPage: 1,
    totalPages: 1,
    totalOrders: 0,
    limit: 10
  })

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type })
    setTimeout(() => {
      setToastMessage(prev => (prev?.text === text ? null : prev))
    }, 4000)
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
            alignItems: 'center'
          }}
          aria-label="Close notification"
        >
          <X style={{ width: '14px', height: '14px' }} />
        </button>
      </div>
    )
  }

  // Fetch All Orders from Backend API (GET /api/superadmin/orders)
  const fetchOrders = async () => {
    try {
      setLoading(true)
      setFetchError(null)

      const params = {
        page: currentPage,
        limit: itemsPerPage,
      }
      if (searchQuery.trim()) {
        params.search = searchQuery.trim()
      }
      if (statusFilter) {
        params.status = statusFilter
      }
      if (paymentFilter) {
        params.paymentStatus = paymentFilter
      }

      const res = await getAllOrders(params)
      const ordersData = res?.data?.orders || res?.orders || (Array.isArray(res?.data) ? res.data : [])
      const pagination = res?.data?.pagination || res?.pagination
      if (!Array.isArray(ordersData) || !pagination || typeof pagination !== 'object') {
        throw new Error('Orders API returned an unexpected response.')
      }

      const page = Number(pagination.currentPage) || currentPage || 1
      const limit = Number(pagination.limit) || itemsPerPage
      setOrdersList(ordersData.map((item, idx) => formatOrderItem(item, idx, page, limit)).filter(Boolean))
      const summaryData = (res?.data?.summary && typeof res.data.summary === 'object')
        ? res.data.summary
        : (res?.summary && typeof res.summary === 'object' ? res.summary : null)
      setSummary(summaryData)
      setPaginationData({
        currentPage: page,
        limit,
        totalOrders: Number(pagination.totalOrders ?? ordersData.length) || 0,
        totalPages: Number(pagination.totalPages) || 1
      })
      setCurrentPage(page)
      return true
    } catch (err) {
      console.error('Failed to fetch orders:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to fetch orders.'
      setFetchError(errorMsg)
      setOrdersList([])
      setSummary(null)
      return false
    } finally {
      setLoading(false)
    }
  }

  // Fetch Single Order By ID (GET /api/super-admin/orders/:id)
  const handleViewOrder = async (order) => {
    const reqSeq = ++viewOrderSeqRef.current
    setViewedOrder(order)
    setOrderDetailLoading(false)
    setOrderDetailError(null)

    const orderId = order._id || order.id || order.orderId
    if (!orderId) return

    const isValidMongoId = typeof orderId === 'string' && /^[0-9a-fA-F]{24}$/.test(orderId)
    if (!isValidMongoId) {
      // Local or mock order: already displayed with full details
      return
    }

    try {
      setOrderDetailLoading(true)
      const res = await getOrderById(orderId)
      if (reqSeq !== viewOrderSeqRef.current) return
      const data = extractOrderPayload(res)

      if (data) {
        const formatted = formatOrderItem(data)
        setViewedOrder(prev => mergeFormattedOrder(prev, formatted))
      }
    } catch (err) {
      if (reqSeq !== viewOrderSeqRef.current) return
      console.warn('Failed to fetch order details by ID from backend:', err?.message || err)
      // Do not throw intrusive toast if order details are already locally present
      if (err?.response?.status !== 404) {
        const errorMsg = err?.response?.data?.message || err?.message || 'Failed to load order details.'
        setOrderDetailError(errorMsg)
      }
    } finally {
      if (reqSeq === viewOrderSeqRef.current) {
        setOrderDetailLoading(false)
      }
    }
  }

  // Refresh Single Order Details
  const handleRefreshOrderDetails = async (order) => {
    const targetOrder = order || viewedOrder
    if (!targetOrder) return

    const reqSeq = ++viewOrderSeqRef.current
    setOrderDetailLoading(true)
    const orderId = targetOrder._id || targetOrder.id || targetOrder.orderId
    const isValidMongoId = typeof orderId === 'string' && /^[0-9a-fA-F]{24}$/.test(orderId)

    if (isValidMongoId) {
      try {
        const res = await getOrderById(orderId)
        if (reqSeq !== viewOrderSeqRef.current) return
        const data = extractOrderPayload(res)
        if (data) {
          const formatted = formatOrderItem(data)
          setViewedOrder(prev => mergeFormattedOrder(prev || targetOrder, formatted))
        }
      } catch (err) {
        console.warn('Failed to refresh order from backend:', err?.message || err)
      } finally {
        if (reqSeq === viewOrderSeqRef.current) {
          setOrderDetailLoading(false)
        }
      }
    } else {
      // Local/mock order: provide smooth refresh feedback animation
      setTimeout(() => {
        if (reqSeq === viewOrderSeqRef.current) {
          setOrderDetailLoading(false)
        }
      }, 400)
    }
  }

  // Reset page when filters or search change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, statusFilter, paymentFilter])

  // Fetch orders on mount and parameter changes
  useEffect(() => {
    fetchOrders()
  }, [currentPage, itemsPerPage, statusFilter, paymentFilter])

  // Debounced search
  useEffect(() => {
    const handler = setTimeout(() => {
      fetchOrders()
    }, 400)
    return () => clearTimeout(handler)
  }, [searchQuery])

  useEffect(() => {
    if (initialSearchQuery !== undefined && initialSearchQuery.trim()) {
      setSearchQuery(initialSearchQuery)
      const found = ordersList.find((o) => o.id?.toLowerCase() === initialSearchQuery.toLowerCase().trim() || o.orderNo?.toLowerCase() === initialSearchQuery.toLowerCase().trim())
      if (found) {
        handleViewOrder(found)
      } else {
        const cleanQuery = initialSearchQuery.trim()
        if (cleanQuery.length > 5) {
          getOrderById(cleanQuery)
            .then(res => {
              const data = extractOrderPayload(res)
              if (data) {
                const formatted = formatOrderItem(data)
                if (formatted) setViewedOrder(formatted)
              }
            })
            .catch(() => {
              setViewedOrder(null)
            })
        } else {
          setViewedOrder(null)
        }
      }
    }
  }, [initialSearchQuery])

  const formatSummaryCount = (value) => {
    if (value === undefined || value === null) return '—'
    const count = Number(value)
    return Number.isFinite(count) ? count.toLocaleString() : '—'
  }

  const stats = [
    { id: 'total', filterVal: '', label: 'Total Orders', value: formatSummaryCount(summary?.totalOrders), icon: ShoppingCart, bg: '#ffecb3', iconColor: '#3b82f6' },
    { id: 'delivered', filterVal: 'DELIVERED', label: 'Delivered Orders', value: formatSummaryCount(summary?.deliveredOrders), icon: CheckCircle2, bg: '#c8e6c9', iconColor: '#2ecc71' },
    { id: 'processing', filterVal: 'PROCESSING', label: 'Processing Orders', value: formatSummaryCount(summary?.processingOrders), icon: RefreshCw, bg: '#b2dfdb', iconColor: '#3b82f6' },
    { id: 'cancelled', filterVal: 'CANCELLED', label: 'Cancelled Orders', value: formatSummaryCount(summary?.cancelledOrders), icon: XCircle, bg: '#ffcdd2', iconColor: '#f43f5e' },
  ]

  const filteredOrders = ordersList
  const totalItems = paginationData.totalOrders
  const totalPages = Math.max(1, paginationData.totalPages)
  const startIndex = (paginationData.currentPage - 1) * paginationData.limit
  const paginatedOrders = ordersList

  const handleSelectAll = (e) => {
    const checked = e.target.checked
    setSelectedOrderIds(prev => {
      const next = new Set(prev)
      filteredOrders.forEach(o => {
        const key = String(o._id || o.id || '')
        if (!key) return
        if (checked) next.add(key)
        else next.delete(key)
      })
      return next
    })
  }

  const handleRowSelect = (rowKey) => {
    if (!rowKey) return
    setSelectedOrderIds(prev => {
      const next = new Set(prev)
      if (next.has(rowKey)) next.delete(rowKey)
      else next.add(rowKey)
      return next
    })
  }

  const handleBulkDeleteOrders = async () => {
    const keys = Array.from(selectedOrderIds)
    if (!keys.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    let lastError = ''
    const deletedSet = new Set()
    try {
      for (const key of keys) {
        const ord = ordersList.find(o => String(o._id || o.id) === key)
        const targetId = ord?._id || ord?.id || key
        try {
          await deleteOrder(targetId)
          deletedSet.add(key)
          successCount++
        } catch (err) {
          failCount++
          lastError = err?.response?.data?.message || err?.message || lastError
        }
      }
      if (deletedSet.size > 0) {
        setOrdersList(prev => prev.filter(o => !deletedSet.has(String(o._id || o.id))))
        setSelectedOrderIds(new Set())
        await fetchOrders()
        showToast(`${successCount} order${successCount === 1 ? '' : 's'} deleted successfully.`, 'success')
      }
      if (failCount > 0) {
        showToast(lastError || `${failCount} order${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  // Update Order Status (PATCH /api/super-admin/orders/:id/status)
  const handleUpdateOrderStatus = async (newStatus) => {
    if (!viewedOrder) return
    const orderId = viewedOrder._id || viewedOrder.id || viewedOrder.orderId
    if (!orderId) {
      showToast('Order ID not found.', 'error')
      return
    }

    if (newStatus === 'Cancelled') {
      return handleCancelOrder(orderId)
    }

    if (viewedOrder.status === 'Cancelled') {
      showToast('Cancelled order status cannot be updated.', 'error')
      return
    }

    const backendStatus = mapFrontendToBackendStatus(newStatus)
    const isValidMongoId = typeof orderId === 'string' && /^[0-9a-fA-F]{24}$/.test(orderId)

    try {
      setStatusUpdating(true)
      let updatedStatus = newStatus

      if (isValidMongoId) {
        const res = await updateOrderStatus(orderId, backendStatus)
        const updatedStatusBackend = res?.data?.orderStatus || backendStatus
        updatedStatus = mapBackendToFrontendStatus(updatedStatusBackend)
      }

      const successMsg = 'Order status updated successfully.'

      // Update both ordersList and viewedOrder
      setOrdersList(prev => prev.map(o => (o._id === orderId || o.id === orderId || o.id === viewedOrder.id) ? { ...o, status: updatedStatus } : o))
      setViewedOrder(prev => (prev ? { ...prev, status: updatedStatus } : prev))
      showToast(successMsg, 'success')
      await fetchOrders()
    } catch (err) {
      console.error('Failed to update order status:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to update order status.'
      showToast(errorMsg, 'error')
    } finally {
      setStatusUpdating(false)
    }
  }

  // Cancel Order (PATCH /api/super-admin/orders/:id/cancel)
  const handleCancelOrder = async (orderId) => {
    const targetId = orderId || viewedOrder?._id || viewedOrder?.id || viewedOrder?.orderId
    if (!targetId) {
      showToast('Order ID not found.', 'error')
      return false
    }

    const currentOrder = viewedOrder || ordersList.find(o => o.id === targetId || o._id === targetId)
    if (currentOrder?.status === 'Cancelled' && currentOrder?.isCancelled) {
      showToast('Order is already cancelled.', 'error')
      return true
    }

    try {
      setCancellingOrder(true)
      const isValidMongoId = typeof targetId === 'string' && /^[0-9a-fA-F]{24}$/.test(targetId)
      let successMsg = 'Order cancelled successfully.'

      if (isValidMongoId) {
        const res = await cancelOrder(targetId)
        if (res?.message) successMsg = res.message
      }

      // Update both ordersList and viewedOrder
      setOrdersList(prev => prev.map(o => (o._id === targetId || o.id === targetId || o.id === viewedOrder?.id) ? { ...o, status: 'Cancelled', isCancelled: true } : o))
      setViewedOrder(prev => (prev ? { ...prev, status: 'Cancelled', isCancelled: true } : prev))
      showToast(successMsg, 'success')
      await fetchOrders()
      return true
    } catch (err) {
      console.error('Failed to cancel order:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to cancel order.'
      showToast(errorMsg, 'error')
      return false
    } finally {
      setCancellingOrder(false)
    }
  }

  const [refundingOrderId, setRefundingOrderId] = useState(null)

  // Payment Refund (POST /api/super-admin/orders/:id/refund)
  const handleProcessRefund = async (orderId, refundPayload) => {
    try {
      setRefundingOrderId(orderId)
      const res = await refundOrderPayment(orderId, refundPayload)
      const refundData = res?.data || {}
      const targetId = orderId

      // Update state in ordersList
      setOrdersList(prev => prev.map(o => {
        if (o.id === targetId || o._id === targetId || o.id === viewedOrder?.id || o._id === viewedOrder?._id) {
          const newAmountRefunded = refundData.totalRefunded !== undefined 
            ? refundData.totalRefunded 
            : (refundData.refundAmount !== undefined ? refundData.refundAmount : refundPayload.amount)
          return {
            ...o,
            payment: 'Refunded',
            paymentStatus: (refundData.remainingAmount === 0) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
            amountRefunded: newAmountRefunded,
            remainingAmount: refundData.remainingAmount !== undefined ? refundData.remainingAmount : 0,
            refundStatus: refundData.refundStatus || 'processed',
            refundDetails: {
              ...(o.refundDetails || {}),
              refundId: refundData.refundId,
              paymentId: refundData.paymentId,
              refundAmount: refundData.refundAmount || refundPayload.amount,
              refundStatus: refundData.refundStatus || 'processed',
              refundSpeed: refundData.refundSpeed || refundPayload.speed || 'normal',
              totalRefunded: refundData.totalRefunded || newAmountRefunded,
              remainingAmount: refundData.remainingAmount !== undefined ? refundData.remainingAmount : 0,
              date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
            },
            complaint: o.complaint ? {
              ...o.complaint,
              status: 'Approved',
              refundStatus: 'Completed',
              refundId: refundData.refundId
            } : o.complaint
          }
        }
        return o
      }))

      // Update viewedOrder state
      setViewedOrder(prev => {
        if (!prev) return null
        const newAmountRefunded = refundData.totalRefunded !== undefined 
          ? refundData.totalRefunded 
          : (refundData.refundAmount !== undefined ? refundData.refundAmount : refundPayload.amount)
        return {
          ...prev,
          payment: 'Refund',
          paymentStatus: (refundData.remainingAmount === 0) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          amountRefunded: newAmountRefunded,
          remainingAmount: refundData.remainingAmount !== undefined ? refundData.remainingAmount : 0,
          refundStatus: refundData.refundStatus || 'processed',
          refundDetails: {
            ...(prev.refundDetails || {}),
            refundId: refundData.refundId,
            paymentId: refundData.paymentId,
            refundAmount: refundData.refundAmount || refundPayload.amount,
            refundStatus: refundData.refundStatus || 'processed',
            refundSpeed: refundData.refundSpeed || refundPayload.speed || 'normal',
            totalRefunded: refundData.totalRefunded || newAmountRefunded,
            remainingAmount: refundData.remainingAmount !== undefined ? refundData.remainingAmount : 0,
            date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          },
          complaint: prev.complaint ? {
            ...prev.complaint,
            status: 'Approved',
            refundStatus: 'Completed',
            refundId: refundData.refundId
          } : prev.complaint
        }
      })

      showToast(res?.message || 'Refund request submitted successfully.', 'success')
      return { success: true, data: refundData, message: res?.message || 'Refund request submitted successfully.' }
    } catch (err) {
      console.warn('Backend refundOrderPayment error:', err)
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to submit refund request.'
      return { success: false, error: errorMsg }
    } finally {
      setRefundingOrderId(null)
    }
  }

  if (viewedOrder) {
    return (
      <OrderDetailView 
        order={viewedOrder} 
        loading={orderDetailLoading}
        statusUpdating={statusUpdating}
        cancellingOrder={cancellingOrder}
        onRefresh={() => handleRefreshOrderDetails(viewedOrder)}
        onBack={() => {
          viewOrderSeqRef.current += 1
          setOrderDetailLoading(false)
          setViewedOrder(null)
        }} 
        onUpdateStatus={handleUpdateOrderStatus}
        onCancelOrder={handleCancelOrder}
        onProcessRefund={handleProcessRefund}
        refundingOrder={Boolean(refundingOrderId)}
        onApproveRefund={(refundData) => {
          setOrdersList(prev => prev.map(o => {
            if (o.id === viewedOrder.id) {
              return {
                ...o,
                complaint: {
                  ...o.complaint,
                  status: 'Approved',
                  refundStatus: 'Processing'
                }
              }
            }
            return o
          }))
          setViewedOrder(prev => {
            if (prev) {
              return {
                ...prev,
                complaint: {
                  ...prev.complaint,
                  status: 'Approved',
                  refundStatus: 'Processing'
                }
              }
            }
            return prev
          })
        }}
        onRejectRefund={(refundData) => {
          setOrdersList(prev => prev.map(o => {
            if (o.id === viewedOrder.id) {
              return {
                ...o,
                complaint: {
                  ...o.complaint,
                  status: 'Rejected'
                }
              }
            }
            return o
          }))
          setViewedOrder(prev => {
            if (prev) {
              return {
                ...prev,
                complaint: {
                  ...prev.complaint,
                  status: 'Rejected'
                }
              }
            }
            return prev
          })
        }}
      />
    )
  }

  return (
    <div className="orders-management-view">
      {/* Toast Notification */}
      {renderToast()}

      {/* Page title */}
      <div className="orders-page-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1>Orders</h1>
          <p>Manage all Orders Placed on the platform.</p>
        </div>
        <button 
          className="orders-refresh-btn" 
          onClick={handleManualRefresh} 
          title="Refresh Orders"
          disabled={loading || isRefreshing}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            width: 'auto',
            padding: '8px 16px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: (loading || isRefreshing) ? '#f8fafc' : '#ffffff',
            cursor: (loading || isRefreshing) ? 'not-allowed' : 'pointer',
            fontWeight: '600',
            fontSize: '13px',
            color: '#1e293b',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
            transition: 'all 0.15s ease'
          }}
        >
          <RotateCw className={(loading || isRefreshing) ? 'spin-animation' : ''} style={{ width: '16px', height: '16px', color: (loading || isRefreshing) ? '#3b82f6' : 'currentColor' }} />
          <span>{(loading || isRefreshing) ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* Active Refresh Loading Indicator Banner */}
      {isRefreshing && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          padding: '12px 18px',
          marginBottom: '18px',
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: '10px',
          color: '#1d4ed8',
          fontSize: '13.5px',
          fontWeight: '600',
          boxShadow: '0 2px 8px rgba(59, 130, 246, 0.1)'
        }}>
          <RotateCw className="spin-animation" style={{ width: '16px', height: '16px', flexShrink: 0 }} />
          <span>Refreshing orders list, please wait...</span>
        </div>
      )}

      {/* RoutikQ Logistics & Wallet UI Banner (Ready for Integration) */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          padding: '14px 18px',
          marginBottom: '18px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#eef2ff', color: '#4f46e5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Truck style={{ width: '20px', height: '20px' }} />
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>
              RoutikQ Courier &amp; Fulfillment Hub
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Wallet Balance: <strong>—</strong> • Default Mode: <strong>Surface / Air</strong> • Pickup Warehouse: <strong>Ready for Sync</strong>
            </div>
          </div>
        </div>
        <span style={{ fontSize: '11.5px', fontWeight: '700', padding: '5px 12px', borderRadius: '999px', backgroundColor: '#e0e7ff', color: '#3730a3' }}>
          Shipping UI Ready (Pending API Keys)
        </span>
      </div>

      {/* Stats Cards */}
      <div className="orders-stats-grid">
        {stats.map((s) => {
          const Icon = s.icon
          const isActive = statusFilter === s.filterVal
          return (
            <div 
              key={s.id} 
              className={`orders-stat-card clickable ${isActive ? 'active-filter' : ''}`} 
              style={{ backgroundColor: s.bg, cursor: 'pointer', color: s.iconColor }}
              onClick={() => setStatusFilter(s.filterVal)}
            >
              <div className="orders-stat-icon" style={{ color: s.iconColor }}>
                <Icon />
              </div>
              <div className="orders-stat-value">{s.value}</div>
              <div className="orders-stat-label">{s.label}</div>
            </div>
          )
        })}
      </div>

      {/* Table Card */}
      <div className="dashboard-card-panel">
        {/* Filters */}
        <div className="table-filter-bar">
          <div className="table-search-wrapper">
            <Search />
            <input
              type="text"
              placeholder="Search by order ID, customer, vendor, mobile, or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="orders-filter-selects">
            <div className="orders-select-wrapper">
              <select
                className="status-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="PLACED">Placed</option>
                <option value="ORDERED">Ordered</option>
                <option value="PROCESSING">Processing</option>
                <option value="SHIPPED">Shipped</option>
                <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <ChevronDown className="select-chevron" />
            </div>

            <div className="orders-select-wrapper">
              <select
                className="status-select"
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
              >
                <option value="">All Payments</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>
              <ChevronDown className="select-chevron" />
            </div>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedOrderIds.size}
          itemLabel="order"
          pluralLabel="orders"
          loading={bulkDeleteLoading}
          onDeleteConfirm={handleBulkDeleteOrders}
          onClear={() => setSelectedOrderIds(new Set())}
        />

        {/* Table */}
        <div className="admins-table-wrapper">
          <table className="admins-table orders-table">
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all orders on this page"
                    checked={paginatedOrders.length > 0 && paginatedOrders.every(o => selectedOrderIds.has(String(o._id || o.id)))}
                    onChange={handleSelectAll}
                  />
                </th>
                <th style={{ width: '60px', textAlign: 'center' }}>Sr.No.</th>
                <th>Order ID</th>
                <th>Customer Name</th>
                <th>Vendor Name</th>
                <th>Amount</th>
                <th>Payment</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && ordersList.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '40px' }}>
                    <div className="orders-loading-state">
                      <RotateCw className="spin-animation" style={{ width: '28px', height: '28px', color: '#3b82f6' }} />
                      <span>Loading orders...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedOrders.length > 0 ? (
                paginatedOrders.map((order) => {
                  const ordRowKey = String(order._id || order.id || '')
                  return (
                  <tr key={order.id || order._id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select order ${order.id || ''}`}
                        checked={selectedOrderIds.has(ordRowKey)}
                        onChange={() => handleRowSelect(ordRowKey)}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: '500', color: '#64748b' }}>
                      {order.serialNumber}
                    </td>
                    <td className="order-id-cell">{order.id}</td>
                    <td>{order.customer}</td>
                    <td>{order.vendor}</td>
                    <td className="order-amount-cell">{order.amount}</td>
                    <td>
                      <span className={`orders-payment-badge ${getPaymentClass(order.payment)}`}>
                        {order.payment}
                      </span>
                    </td>
                    <td>
                      <span className={`orders-status-badge ${getStatusClass(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        className="orders-view-btn"
                        aria-label={`View order ${order.id}`}
                        onClick={() => handleViewOrder(order)}
                        title="View Order Details"
                      >
                        <Eye style={{ width: '16px', height: '16px' }} />
                      </button>
                    </td>
                  </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                    {fetchError ? `Unable to load orders: ${fetchError}` : 'No orders found matching criteria.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Entries and Pagination */}
        <TablePagination
          currentPage={paginationData.currentPage || currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={paginationData.limit || itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(nextLimit)
            setCurrentPage(1)
          }}
          loading={loading}
          extraText={selectedOrderIds.size > 0 ? `${selectedOrderIds.size} selected` : ''}
        />
      </div>
    </div>
  )
}

export default OrdersManagement
