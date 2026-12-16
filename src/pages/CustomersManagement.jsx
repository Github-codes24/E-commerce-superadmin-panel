import React, { useState, useRef, useEffect, useCallback } from 'react'
import { Users, UserCheck, UserX, ShieldAlert, Eye, Edit, Trash2, Search, ArrowLeft, Calendar, DollarSign, Box, Gift, ChevronLeft, ChevronRight, X, ArrowDown, RotateCw, AlertCircle, CheckCircle2, MapPin, ShoppingBag, Camera } from 'lucide-react'
import { getAllCustomers, getCustomerById, updateCustomer, updateCustomerStatus, deleteCustomer, getOrdersByCustomer } from '../services/superAdminService'
import TablePagination from '../components/TablePagination'
import BulkDeleteBar from '../components/BulkDeleteBar'
import './CustomersManagement.css'

// Helper for local persistence of customer status overrides
export const getStoredCustomerStatusOverrides = () => {
  try {
    const saved = localStorage.getItem('zyvora_customer_status_overrides')
    return saved ? JSON.parse(saved) : {}
  } catch {
    return {}
  }
}

export const saveCustomerStatusOverride = (id, status) => {
  try {
    const current = getStoredCustomerStatusOverrides()
    current[String(id)] = status
    localStorage.setItem('zyvora_customer_status_overrides', JSON.stringify(current))
  } catch (e) {
    console.warn('Failed to save status override:', e)
  }
}

// Helper for resolving customer status accurately
// Helper for resolving customer status accurately (Active, Inactive, Blocked)
export const resolveCustomerStatus = (c, overrides = null) => {
  if (!c) return 'active'

  // 1. Check explicit blocked / banned flags from live API
  if (c.isBlocked === true || c.isBanned === true) {
    return 'blocked'
  }

  // 2. Check explicit status string if provided by backend
  if (c.status) {
    const s = c.status.toString().toLowerCase()
    if (s === 'blocked' || s === 'banned') {
      return 'blocked'
    }
    if (s === 'inactive' || s === 'deactivated') {
      return 'inactive'
    }
    if (s === 'active') {
      return 'active'
    }
  }

  if (c.userStatus) {
    const us = c.userStatus.toString().toLowerCase()
    if (us === 'blocked' || us === 'banned') {
      return 'blocked'
    }
    if (us === 'inactive' || us === 'deactivated') {
      return 'inactive'
    }
    if (us === 'active') {
      return 'active'
    }
  }

  // 3. Check isActive flag
  if (c.isActive === false) {
    return 'inactive'
  }
  if (c.isActive === true) {
    return 'active'
  }

  // 4. Optional local overrides fallback only if backend omitted status fields
  const activeOverrides = overrides || getStoredCustomerStatusOverrides()
  const rawId = c._id || c.id
  if (rawId && activeOverrides[String(rawId)]) {
    const ov = String(activeOverrides[String(rawId)]).toLowerCase()
    if (ov === 'inactive' || ov === 'blocked' || ov === 'active') {
      return ov
    }
  }

  return 'active'
}

// Validation helper for Customer Name:
// Accepts only alphabets and spaces, max 50 characters, rejects special characters, digits, and alphanumeric values
export const validateCustomerName = (name) => {
  if (!name || !name.trim()) {
    return 'Full Name is required.'
  }
  const trimmed = name.trim()
  if (!/^[a-zA-Z\s]+$/.test(trimmed)) {
    return 'Name should accept only alphabets and spaces.'
  }
  if (trimmed.length > 50) {
    return 'Name cannot exceed 50 characters.'
  }
  return ''
}

// Validation helper for Customer Mobile Number:
// Accepts only 10 digits starting with 6, 7, 8, or 9
export const validateCustomerMobile = (mobile) => {
  if (!mobile || !mobile.toString().trim()) {
    return 'Mobile number is required.'
  }
  const cleanMobile = mobile.toString().trim()
  if (!/^\d+$/.test(cleanMobile)) {
    return 'Mobile number should accept only digits.'
  }
  if (!/^[6-9]/.test(cleanMobile)) {
    return 'Invalid mobile number. Mobile number must start with 6, 7, 8, or 9.'
  }
  if (cleanMobile.length !== 10) {
    return 'Mobile number must be exactly 10 digits.'
  }
  return ''
}

// Backend base URL helper for media/images
const getBackendBaseUrl = () => {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api'
  return apiBase.replace(/\/api\/?$/, '')
}

// Helper to convert relative image paths like /uploads/... to full URL
const getFullImageUrl = (imgUrl) => {
  if (!imgUrl || typeof imgUrl !== 'string') return ''
  const clean = imgUrl.trim()
  const lower = clean.toLowerCase()
  if (lower.includes('ws02.onrender.com') || lower.includes('localhost:') || lower.includes('via.placeholder.com')) {
    return ''
  }
  if ((lower.includes('onrender.com/uploads/') || lower.startsWith('/uploads/') || lower.startsWith('uploads/')) &&
      !lower.includes('aces3.ai') && !lower.includes('s3') && !lower.includes('cloudinary')) {
    return ''
  }
  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:') || clean.startsWith('blob:')) {
    return clean
  }
  const backendBase = getBackendBaseUrl()
  const cleanPath = clean.startsWith('/') ? clean : `/${clean}`
  return `${backendBase}${cleanPath}`
}

// Detect dummy/mock unsplash and placeholder avatars
const isDefaultAvatarUrl = (url) => {
  if (!url || typeof url !== 'string') return true
  return url.includes('unsplash.com') || url.includes('placeholder.com') || url.includes('default-avatar')
}

// Helper for customer initial
const getCustomerInitial = (cust) => {
  const name = cust?.name || cust?.fullName || cust?.email || 'C'
  return name.trim().charAt(0).toUpperCase() || 'C'
}

const requireSuperAdminSession = () => {
  const token = localStorage.getItem('token') || localStorage.getItem('adminToken')
  if (!token) {
    throw new Error('A login session is required to manage customers.')
  }
}

// Reusable Customer Avatar component that cleanly falls back to initial letter
const CustomerAvatar = ({ customer, size = 32, style = {} }) => {
  const [imgError, setImgError] = useState(false)
  const rawAvatar = customer?.avatar || customer?.image || customer?.profileImage
  const hasValidAvatar = rawAvatar && typeof rawAvatar === 'string' && !isDefaultAvatarUrl(rawAvatar) && !imgError

  if (hasValidAvatar) {
    return (
      <img
        src={getFullImageUrl(rawAvatar)}
        alt={customer?.name || 'Customer'}
        onError={() => setImgError(true)}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '50%',
          objectFit: 'cover',
          border: size > 40 ? '2px solid var(--primary-light, #d8c2ff)' : '1px solid var(--border-light, #e2e8f0)',
          ...style
        }}
      />
    )
  }

  const initial = getCustomerInitial(customer)
  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        backgroundColor: 'var(--primary-soft, #ede9fe)',
        color: 'var(--primary-dark, #6d28d9)',
        fontWeight: '700',
        fontSize: size > 40 ? '28px' : '13px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textTransform: 'uppercase',
        border: size > 40 ? '2px solid var(--primary-light, #d8c2ff)' : '1px solid var(--primary-light, #d8c2ff)',
        flexShrink: 0,
        userSelect: 'none',
        ...style
      }}
    >
      {initial}
    </div>
  )
}

function CustomersManagement({ initialFilter = 'all' }) {
  // Navigation and overlay states
  const [viewedCustomer, setViewedCustomer] = useState(null)
  const [customerDetailsLoading, setCustomerDetailsLoading] = useState(false)
  const [customerDetailsError, setCustomerDetailsError] = useState(null)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [editFormData, setEditFormData] = useState({
    fullName: '',
    email: '',
    mobile: '',
    isVerified: true
  })
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')
  const [editFieldErrors, setEditFieldErrors] = useState({
    fullName: '',
    mobile: '',
    email: ''
  })
  const [statusUpdatingId, setStatusUpdatingId] = useState(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const [deletingCustomerId, setDeletingCustomerId] = useState(null)
  const [showCalendar, setShowCalendar] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState(() => {
    try {
      const pending = sessionStorage.getItem('customers_initial_filter')
      if (pending) {
        sessionStorage.removeItem('customers_initial_filter')
        return pending
      }
    } catch {}
    return initialFilter || 'all'
  })

  // Listen to filter updates from external navigations
  useEffect(() => {
    if (initialFilter && initialFilter !== 'all') {
      setStatusFilter(initialFilter)
      setCurrentPage(1)
    }
  }, [initialFilter])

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

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [customersList, setCustomersList] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const [paginationData, setPaginationData] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0
  })
  const fetchRequestRef = useRef(0)
  const viewRequestRef = useRef(0)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [draftStartDate, setDraftStartDate] = useState('')
  const [draftEndDate, setDraftEndDate] = useState('')

  // Fetch Single Customer By ID and Customer Orders (GET /api/superadmin/customers/:id and GET /api/superadmin/orders)
  const handleViewCustomer = async (customer) => {
    const viewReqId = ++viewRequestRef.current
    setViewedCustomer(customer)
    setCustomerDetailsError(null)

    const customerId = customer._id || customer.id
    if (!customerId) {
      setCustomerDetailsError('Customer ID is unavailable.')
      return
    }

    try {
      requireSuperAdminSession()
      setCustomerDetailsLoading(true)
      const [customerRes, ordersRes] = await Promise.allSettled([
        getCustomerById(customerId),
        getOrdersByCustomer(customerId)
      ])
      if (viewReqId !== viewRequestRef.current) return

      if (customerRes.status === 'rejected') throw customerRes.reason
      const customerData = customerRes.status === 'fulfilled' ? (customerRes.value?.data || customerRes.value?.customer || customerRes.value) : null
      const cust = customerData?.customer || ((customerData?._id || customerData?.id) ? customerData : null)
      if (!cust) throw new Error('Customer details could not be loaded.')
      const customerOrdersData = ordersRes.status === 'fulfilled' 
        ? (ordersRes.value?.data?.orders || ordersRes.value?.orders || (Array.isArray(ordersRes.value?.data) ? ordersRes.value.data : [])) 
        : []

      const addresses = Array.isArray(customerData?.addresses) ? [...customerData.addresses] : []
      const cart = customerData?.cart || {}
      const orders = customerOrdersData.length > 0 ? customerOrdersData : (Array.isArray(customerData?.orders) ? customerData.orders : [])

      // If customer has no saved addresses in DB, check if orders contain shippingAddress
      if (addresses.length === 0 && orders.length > 0) {
        orders.forEach(o => {
          if (o.shippingAddress && (o.shippingAddress.address || o.shippingAddress.city)) {
            const exists = addresses.some(a => (a.street || a.address) === o.shippingAddress.address)
            if (!exists) {
              addresses.push({
                _id: o._id,
                addressType: 'Shipping Address',
                street: o.shippingAddress.address || '',
                city: o.shippingAddress.city || '',
                state: o.shippingAddress.state || '',
                pincode: o.shippingAddress.pincode || o.shippingAddress.zipCode || ''
              })
            }
          }
        })
      }

      const resolvedCustId = cust._id || cust.id || customerId
      const rawName = cust.fullName || cust.name || customer.fullName || ''
      const rawEmail = cust.email ?? customer.email ?? ''
      const rawPhone = cust.mobile ?? cust.phone ?? customer.mobile ?? customer.phone ?? ''
      const rawAvatar = cust.avatar || cust.profileImage || cust.image || customer.avatar || ''
      const rawStatus = resolveCustomerStatus(cust, {})
      const rawJoinedOn = cust.joinedOn || customer.joinedOn || (cust.createdAt
        ? new Date(cust.createdAt).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
        : '')

      // Real order counts and spent calculations
      const realOrdersCount = orders.length > 0 ? orders.length : (cust.totalOrders !== undefined ? cust.totalOrders : (customer.orders !== undefined ? customer.orders : 0))
      const realSpentSum = orders.length > 0
        ? orders.reduce((sum, o) => sum + (Number(o.totalAmount || o.amount || 0) || 0), 0)
        : (typeof cust.totalSpent === 'number' ? cust.totalSpent : 0)
      const realSpentStr = realOrdersCount > 0 ? `₹${realSpentSum.toLocaleString('en-IN')}` : (customer.spent || '₹0')
      const realReturnsCount = orders.length > 0
        ? orders.filter(o => ['cancelled', 'returned'].includes((o.orderStatus || o.status || '').toLowerCase())).length
        : (cust.returnedOrders !== undefined ? cust.returnedOrders : (customer.returns !== undefined ? customer.returns : 0))

      // Map live orders for display with real product details and images
      const mappedOrders = orders.map((ord, idx) => {
        const orderItemsList = Array.isArray(ord.items) && ord.items.length > 0
          ? ord.items
          : (Array.isArray(ord.products) ? ord.products : [])
        const firstProduct = orderItemsList[0] || {}
        const prodObj = firstProduct.productId || firstProduct.product || firstProduct
        let pName = typeof prodObj === 'object' ? (prodObj.name || prodObj.title || prodObj.productName) : (firstProduct.name || firstProduct.title || firstProduct.productName)
        if (!pName) pName = 'Product details unavailable'
        if (orderItemsList.length > 1) {
          pName += ` (+ ${orderItemsList.length - 1} more items)`
        }

        const rawImg = (typeof prodObj === 'object' ? (prodObj.images?.[0] || prodObj.image) : (firstProduct.image || firstProduct.img)) || ''
        const pImage = rawImg ? getFullImageUrl(rawImg) : ''
        
        const detailsParts = []
        const brand = firstProduct.brandName || (typeof prodObj === 'object' ? prodObj.brandName : null)
        if (brand) detailsParts.push(`Brand: ${brand}`)
        const size = firstProduct.variant?.size || firstProduct.size
        if (size) detailsParts.push(`Size: ${size}`)
        const color = firstProduct.variant?.color || firstProduct.color
        if (color) detailsParts.push(`Color: ${color}`)
        const qty = firstProduct.quantity || 1
        detailsParts.push(`Qty: ${qty}`)

        const orderNumStr = ord.orderNumber || ord.orderNo || `Order#${(ord._id || '').slice(-8).toUpperCase() || (idx + 1)}`
        const priceNum = ord.totalAmount !== undefined ? ord.totalAmount : (ord.amount !== undefined ? ord.amount : ord.price)
        const priceStr = priceNum !== undefined ? `₹ ${Number(priceNum).toLocaleString('en-IN')}` : '₹ 0'
        const formattedStatus = ord.orderStatus || ord.status || 'Placed'
        
        let statusType = formattedStatus.toLowerCase().replace(/\s+/g, '-')
        if (statusType.includes('cancel')) statusType = 'cancelled'
        else if (statusType.includes('deliver')) statusType = 'delivered'
        else if (statusType.includes('shipp')) statusType = 'shipped'
        else if (statusType.includes('process')) statusType = 'processing'
        else if (statusType.includes('place')) statusType = 'placed'

        const orderTimeStr = ord.createdAt
          ? new Date(ord.createdAt).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'Recent'

        return {
          id: ord._id || ord.id || idx + 1,
          orderNum: orderNumStr,
          title: pName,
          details: detailsParts.join('   ') || 'Standard Item',
          discount: ord.discount ? `${ord.discount}%` : null,
          price: priceStr,
          time: orderTimeStr,
          status: formattedStatus,
          statusType: statusType,
          image: pImage
        }
      })

      setViewedCustomer(prev => ({
        ...(prev || customer),
        ...cust,
        id: resolvedCustId,
        _id: resolvedCustId,
        name: rawName,
        email: rawEmail,
        phone: rawPhone,
        status: rawStatus,
        isBlocked: Boolean(cust.isBlocked === true || cust.isBanned === true || rawStatus === 'blocked'),
        joinedOn: rawJoinedOn,
        orders: realOrdersCount,
        spent: realSpentStr,
        returns: realReturnsCount,
        addresses,
        cart,
        ordersList: mappedOrders,
        avatar: isDefaultAvatarUrl(rawAvatar) ? '' : rawAvatar
      }))
    } catch (err) {
      if (viewReqId !== viewRequestRef.current) return
      console.error('Failed to fetch customer by ID / orders:', err)
      setCustomerDetailsError(err?.response?.data?.message || err?.message || 'Customer not found.')
    } finally {
      if (viewReqId === viewRequestRef.current) {
        setCustomerDetailsLoading(false)
      }
    }
  }

  // Close Edit Customer Modal
  const handleCloseEdit = () => {
    setEditingCustomer(null)
    setEditError('')
    setEditFieldErrors({
      fullName: '',
      mobile: '',
      email: ''
    })
  }

  // Open Edit Customer Modal
  const handleOpenEdit = (customer) => {
    setEditingCustomer(customer)
    setEditFormData({
      fullName: customer.fullName || customer.name || '',
      email: customer.email && customer.email !== '—' ? customer.email : '',
      mobile: customer.mobile ? String(customer.mobile) : (customer.phone ? String(customer.phone) : ''),
      status: customer.status || 'active',
      isVerified: customer.isVerified !== undefined ? customer.isVerified : true,
      avatar: customer.avatar || customer.profileImage || ''
    })
    setEditError('')
    setEditFieldErrors({
      fullName: '',
      mobile: '',
      email: ''
    })
  }

  // Name input change handler with instant validation feedback and 50 character limit
  const handleNameChange = (e) => {
    let val = e.target.value
    if (val.length > 50) {
      val = val.slice(0, 50)
    }
    setEditFormData(prev => ({ ...prev, fullName: val }))
    if (val.trim()) {
      if (!/^[a-zA-Z\s]+$/.test(val)) {
        setEditFieldErrors(prev => ({ ...prev, fullName: 'Name should accept only alphabets and spaces.' }))
      } else if (val.trim().length > 50) {
        setEditFieldErrors(prev => ({ ...prev, fullName: 'Name cannot exceed 50 characters.' }))
      } else {
        setEditFieldErrors(prev => ({ ...prev, fullName: '' }))
      }
    } else if (editFieldErrors.fullName) {
      setEditFieldErrors(prev => ({ ...prev, fullName: 'Full Name is required.' }))
    }
    if (editError) setEditError('')
  }

  const handleNameBlur = () => {
    setEditFieldErrors(prev => ({ ...prev, fullName: validateCustomerName(editFormData.fullName) }))
  }

  // Mobile number input change handler with instant validation (starts with 6, 7, 8, or 9 and max 10 digits)
  const handleMobileChange = (e) => {
    const rawVal = e.target.value
    // Filter non-digits and enforce maximum 10 digits limit
    const val = rawVal.replace(/\D/g, '').slice(0, 10)
    setEditFormData(prev => ({ ...prev, mobile: val }))

    if (rawVal && !/^\d+$/.test(rawVal)) {
      setEditFieldErrors(prev => ({ ...prev, mobile: 'Mobile number should accept only digits.' }))
    } else if (val.length > 0) {
      if (!['6', '7', '8', '9'].includes(val[0])) {
        setEditFieldErrors(prev => ({ ...prev, mobile: 'Invalid mobile number. Mobile number must start with 6, 7, 8, or 9.' }))
      } else if (val.length < 10) {
        setEditFieldErrors(prev => ({ ...prev, mobile: 'Mobile number must be exactly 10 digits.' }))
      } else {
        setEditFieldErrors(prev => ({ ...prev, mobile: '' }))
      }
    } else if (editFieldErrors.mobile) {
      setEditFieldErrors(prev => ({ ...prev, mobile: 'Mobile number is required.' }))
    }
    if (editError) setEditError('')
  }

  const handleMobileBlur = () => {
    setEditFieldErrors(prev => ({ ...prev, mobile: validateCustomerMobile(editFormData.mobile) }))
  }

  // Submit Customer Update (PUT /api/superadmin/customers/:id)
  const handleEditSubmit = async (e) => {
    e.preventDefault()
    setEditError('')

    const nameError = validateCustomerName(editFormData.fullName)
    const mobileError = validateCustomerMobile(editFormData.mobile)
    let emailError = ''
    if (!editFormData.email.trim()) {
      emailError = 'Email is required.'
    }

    if (nameError || mobileError || emailError) {
      setEditFieldErrors({
        fullName: nameError,
        mobile: mobileError,
        email: emailError
      })
      setEditError(nameError || mobileError || emailError)
      return
    }

    const customerId = editingCustomer?._id
    if (!customerId) {
      setEditError('Customer ID is unavailable.')
      return
    }

    let profileSaved = false
    try {
      requireSuperAdminSession()
      setEditLoading(true)

      const targetStatus = String(editFormData.status || editingCustomer.status || 'active').toLowerCase()
      const updatedPayload = {
        fullName: editFormData.fullName.trim(),
        email: editFormData.email.trim(),
        mobile: editFormData.mobile.trim(),
        isVerified: editFormData.isVerified
      }

      await updateCustomer(customerId, updatedPayload)
      profileSaved = true

      const currentStatus = String(editingCustomer.status || '').toLowerCase()
      if (targetStatus !== currentStatus) {
        await updateCustomerStatus(customerId, { isActive: targetStatus === 'active' })
      }

      if (viewedCustomer?._id === customerId) {
        setViewedCustomer(prev => prev ? ({
          ...prev,
          name: updatedPayload.fullName,
          fullName: updatedPayload.fullName,
          email: updatedPayload.email,
          phone: updatedPayload.mobile,
          mobile: updatedPayload.mobile,
          status: targetStatus,
          isActive: targetStatus === 'active',
          isVerified: updatedPayload.isVerified
        }) : null)
      }

      await fetchCustomers()
      showToast('Customer updated successfully.', 'success')
      handleCloseEdit()
    } catch (err) {
      console.error('Update customer error:', err)
      if (profileSaved) await fetchCustomers()
      const errorMessage = err?.response?.data?.message || err?.message || 'Failed to update customer.'
      setEditError(errorMessage)
      showToast(errorMessage, 'error')
    } finally {
      setEditLoading(false)
    }
  }

  // Format single customer item from API
  const formatCustomerItem = (customer) => {
    const rawAvatar = customer.avatar || customer.profileImage || customer.image || ''
    return {
      ...customer,
      id: customer._id,
      name: customer.fullName || '',
      email: customer.email || '',
      mobile: customer.mobile || '',
      phone: customer.mobile || '',
      joinedOn: customer.joinedOn || '',
      status: String(customer.status || '').toLowerCase(),
      isBlocked: customer.isBlocked === true,
      orders: customer.totalOrders ?? customer.orders ?? 0,
      spent: typeof customer.totalSpent === 'number'
        ? `₹${customer.totalSpent.toLocaleString('en-IN')}`
        : customer.totalSpent || '₹0',
      returns: customer.returnedOrders ?? customer.returns ?? 0,
      avatar: isDefaultAvatarUrl(rawAvatar) ? '' : rawAvatar
    }
  }

  const fetchCustomers = useCallback(async (requestedPage = currentPage) => {
    const requestId = ++fetchRequestRef.current
    setLoading(true)
    setFetchError(null)
    try {
      requireSuperAdminSession()
      const response = await getAllCustomers({
        page: requestedPage,
        limit: Math.min(itemsPerPage, 100),
        search: searchQuery,
        ...(statusFilter !== 'all' ? { status: statusFilter.toUpperCase() } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {})
      })

      if (
        !Array.isArray(response?.data) ||
        !response.summary ||
        typeof response.summary !== 'object' ||
        !response.pagination ||
        typeof response.pagination !== 'object'
      ) {
        throw new Error('The Customers API returned an unexpected response.')
      }

      if (requestId !== fetchRequestRef.current) return

      setSummary(response.summary)
      setCustomersList(response.data.map(formatCustomerItem))
      setPaginationData(response.pagination)
      const totalPagesCount = Number(response.pagination.totalPages || 0)
      if (totalPagesCount > 0 && currentPage > totalPagesCount) {
        setCurrentPage(totalPagesCount)
      }
    } catch (err) {
      if (requestId !== fetchRequestRef.current) return
      console.error('Failed to fetch customers:', err)
      setCustomersList([])
      setPaginationData({ page: requestedPage, limit: itemsPerPage, total: 0, totalPages: 0 })
      const errorMsg = err?.response?.data?.message || err?.message || 'Failed to fetch customers.'
      setFetchError(errorMsg)
    } finally {
      if (requestId === fetchRequestRef.current) setLoading(false)
    }
  }, [currentPage, endDate, itemsPerPage, searchQuery, startDate, statusFilter])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  // Calendar state hooks
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth())
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear())

  // Close calendar popup on click outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (showCalendar && !e.target.closest('.calendar-dropdown-wrapper')) {
        setShowCalendar(false)
      }
    }
    window.addEventListener('click', handleOutsideClick)
    return () => {
      window.removeEventListener('click', handleOutsideClick)
    }
  }, [showCalendar])

  const handleUpdateCustomerStatus = async (customer, newStatus) => {
    const customerId = customer._id || customer.id
    const validStatus = (newStatus || '').toLowerCase()
    if (!customerId || !['active', 'inactive', 'blocked'].includes(validStatus)) return

    try {
      requireSuperAdminSession()
      setStatusUpdatingId(customerId)
      const statusPayload = validStatus === 'blocked'
        ? { userStatus: 'BLOCKED' }
        : { isActive: validStatus === 'active' }
      await updateCustomerStatus(customerId, statusPayload)
      if ((viewedCustomer?._id || viewedCustomer?.id) === customerId) {
        setViewedCustomer(prev => prev ? {
          ...prev,
          status: validStatus,
          isActive: validStatus === 'active',
          isBlocked: validStatus === 'blocked'
        } : null)
      }
      await fetchCustomers()
      showToast(`Customer marked as ${validStatus} successfully.`, 'success')
    } catch (err) {
      console.error('Failed to update customer status:', err)
      showToast(err?.response?.data?.message || err?.message || 'Failed to update customer status.', 'error')
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const handleToggleBan = async (customer) => {
    const customerId = customer._id || customer.id
    if (!customerId) return
    const isBlocking = !(customer.isBlocked || customer.status === 'blocked')
    try {
      requireSuperAdminSession()
      setStatusUpdatingId(customerId)
      await updateCustomerStatus(customerId, { userStatus: isBlocking ? 'BLOCKED' : 'ACTIVE' })
      if ((viewedCustomer?._id || viewedCustomer?.id) === customerId) {
        setViewedCustomer(prev => prev ? {
          ...prev,
          status: isBlocking ? 'blocked' : 'active',
          isActive: !isBlocking,
          isBlocked: isBlocking
        } : null)
      }
      await fetchCustomers()
      showToast(isBlocking ? 'Customer blocked successfully.' : 'Customer unblocked successfully.', 'success')
    } catch (err) {
      console.error('Failed to update customer block status:', err)
      showToast(err?.response?.data?.message || err?.message || 'Failed to update customer block status.', 'error')
    } finally {
      setStatusUpdatingId(null)
    }
  }

  const [selectedCustomerIds, setSelectedCustomerIds] = useState(new Set())
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)

  // Confirm delete customer (DELETE /api/superadmin/customers/:id)
  const handleDeleteConfirm = async () => {
    if (!deletingCustomerId) return

    const targetId = deletingCustomerId
    try {
      requireSuperAdminSession()
      setDeleteLoading(true)
      await deleteCustomer(targetId)
      if (viewedCustomer?._id === targetId) {
        setViewedCustomer(null)
      }
      setSelectedCustomerIds(prev => {
        const next = new Set(prev)
        next.delete(String(targetId))
        return next
      })
      setDeletingCustomerId(null)
      await fetchCustomers()
      showToast('Customer deleted successfully.', 'success')
    } catch (err) {
      console.error('Delete customer error:', err)
      showToast(err?.response?.data?.message || err?.message || 'Failed to delete customer.', 'error')
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleBulkDeleteCustomers = async () => {
    const ids = Array.from(selectedCustomerIds)
    if (!ids.length) return
    setBulkDeleteLoading(true)
    let successCount = 0
    let failCount = 0
    try {
      requireSuperAdminSession()
      for (const id of ids) {
        try {
          await deleteCustomer(id)
          successCount++
          if (viewedCustomer?._id === id) setViewedCustomer(null)
        } catch {
          failCount++
        }
      }
      if (successCount > 0) {
        setSelectedCustomerIds(new Set())
        await fetchCustomers()
        showToast(`${successCount} customer${successCount === 1 ? '' : 's'} deleted successfully.`, 'success')
      }
      if (failCount > 0) {
        showToast(`${failCount} customer${failCount === 1 ? '' : 's'} could not be deleted.`, 'error')
      }
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  const totalItems = Number(paginationData.total) || 0
  const totalPages = Number(paginationData.totalPages) || 0
  const displayedPage = Number(paginationData.page) || currentPage
  const pageLimit = Number(paginationData.limit) || itemsPerPage
  const startIndex = (displayedPage - 1) * pageLimit
  const paginatedCustomers = customersList

  // Calendar render helpers
  const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]
  const yearsList = [2020, 2021, 2022, 2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030]

  const getCalendarCells = () => {
    const totalDays = new Date(selectedYear, selectedMonth + 1, 0).getDate()
    const startingDayIndex = new Date(selectedYear, selectedMonth, 1).getDay()
    const emptyDaysBefore = Array(startingDayIndex).fill(null)
    const monthDays = Array.from({ length: totalDays }, (_, i) => i + 1)
    return [...emptyDaysBefore, ...monthDays]
  }

  const getCalendarDate = (day) => {
    const month = String(selectedMonth + 1).padStart(2, '0')
    const date = String(day).padStart(2, '0')
    return `${selectedYear}-${month}-${date}`
  }

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11)
      setSelectedYear(prev => prev - 1)
    } else {
      setSelectedMonth(prev => prev - 1)
    }
  }

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0)
      setSelectedYear(prev => prev + 1)
    } else {
      setSelectedMonth(prev => prev + 1)
    }
  }



  // Render Edit Customer Modal
  const renderEditModal = () => {
    if (!editingCustomer) return null
    return (
      <div className="modal-overlay" onClick={handleCloseEdit}>
        <div className="customer-edit-modal-box" onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: '700', margin: 0 }}>Edit Customer</h3>
            <button 
              type="button" 
              onClick={handleCloseEdit} 
              style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              aria-label="Close"
            >
              <X style={{ width: '18px', height: '18px' }} />
            </button>
          </div>

          {editError && (
            <div 
              className="edit-customer-error-banner"
              style={{ 
                backgroundColor: '#ffebee', 
                color: '#c62828', 
                padding: '10px 14px', 
                borderRadius: '8px', 
                fontSize: '13px', 
                marginBottom: '16px', 
                border: '1px solid #ffcdd2',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <AlertCircle style={{ width: '16px', height: '16px', flexShrink: 0 }} />
              <span>{editError}</span>
            </div>
          )}

          <form onSubmit={handleEditSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Customer Profile Photo Upload & Change Section */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ position: 'relative', width: '96px', height: '96px' }}>
                <CustomerAvatar
                  customer={{ ...editingCustomer, avatar: editFormData.avatar }}
                  size={96}
                  style={{ border: '2.5px solid #8b5cf6', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <button
                  type="button"
                  title="Upload / Change Photo"
                  onClick={() => document.getElementById('customer-photo-file-input').click()}
                  style={{
                    position: 'absolute',
                    bottom: '0px',
                    right: '0px',
                    backgroundColor: '#1e293b',
                    color: '#ffffff',
                    border: '2px solid #ffffff',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.25)',
                    transition: 'transform 0.15s ease'
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                  onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                >
                  <Camera style={{ width: '16px', height: '16px' }} />
                </button>
                <input
                  type="file"
                  id="customer-photo-file-input"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files[0]
                    if (file) {
                      const reader = new FileReader()
                      reader.onloadend = () => {
                        setEditFormData(prev => ({ ...prev, avatar: reader.result }))
                      }
                      reader.readAsDataURL(file)
                    }
                  }}
                />
              </div>
              <span style={{ fontSize: '12px', color: '#64748b', marginTop: '8px', fontWeight: '500' }}>
                Upload / Change Profile Photo
              </span>
            </div>

            <div className="form-field-item">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label htmlFor="customer-edit-fullname" style={{ fontSize: '12px', fontWeight: '600', color: '#374151', margin: 0 }}>
                  Full Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <span style={{ fontSize: '11px', color: (editFormData.fullName?.length || 0) >= 50 ? '#ef4444' : '#64748b', fontWeight: '500' }}>
                  {(editFormData.fullName?.length || 0)}/50
                </span>
              </div>
              <input 
                id="customer-edit-fullname"
                name="fullName"
                type="text" 
                maxLength={50}
                value={editFormData.fullName} 
                onChange={handleNameChange}
                onBlur={handleNameBlur}
                placeholder="Enter Full Name (Max 50 characters)"
                className={editFieldErrors.fullName ? 'customer-input-error' : ''}
                style={{ 
                  width: '100%', 
                  padding: '10px 12px', 
                  borderRadius: '8px', 
                  border: editFieldErrors.fullName ? '1px solid #ef4444' : '1px solid #cfd8dc', 
                  backgroundColor: editFieldErrors.fullName ? '#fef2f2' : '#ffffff',
                  fontSize: '14px', 
                  boxSizing: 'border-box' 
                }} 
              />
              {editFieldErrors.fullName && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {editFieldErrors.fullName}
                </span>
              )}
            </div>

            <div className="form-field-item">
              <label htmlFor="customer-edit-email" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '6px', color: '#374151' }}>
                Email <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input 
                id="customer-edit-email"
                name="email"
                type="email" 
                value={editFormData.email} 
                onChange={(e) => {
                  const val = e.target.value
                  setEditFormData(prev => ({ ...prev, email: val }))
                  if (editFieldErrors.email) {
                    setEditFieldErrors(prev => ({ ...prev, email: val.trim() ? '' : 'Email is required.' }))
                  }
                  if (editError) setEditError('')
                }}
                onBlur={() => {
                  if (!editFormData.email.trim()) {
                    setEditFieldErrors(prev => ({ ...prev, email: 'Email is required.' }))
                  } else {
                    setEditFieldErrors(prev => ({ ...prev, email: '' }))
                  }
                }}
                placeholder="Enter Email"
                className={editFieldErrors.email ? 'customer-input-error' : ''}
                style={{ 
                  width: '100%', 
                  padding: '10px 12px', 
                  borderRadius: '8px', 
                  border: editFieldErrors.email ? '1px solid #ef4444' : '1px solid #cfd8dc', 
                  backgroundColor: editFieldErrors.email ? '#fef2f2' : '#ffffff',
                  fontSize: '14px', 
                  boxSizing: 'border-box' 
                }} 
              />
              {editFieldErrors.email && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {editFieldErrors.email}
                </span>
              )}
            </div>

            <div className="form-field-item">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label htmlFor="customer-edit-mobile" style={{ fontSize: '12px', fontWeight: '600', color: '#374151', margin: 0 }}>
                  Mobile Number <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '500' }}>
                  Starts with 6, 7, 8, or 9
                </span>
              </div>
              <input 
                id="customer-edit-mobile"
                name="mobile"
                type="tel" 
                inputMode="numeric"
                maxLength={10}
                value={editFormData.mobile} 
                onChange={handleMobileChange}
                onBlur={handleMobileBlur}
                placeholder="Enter 10-digit Mobile Number (starts with 6-9)"
                className={editFieldErrors.mobile ? 'customer-input-error' : ''}
                style={{ 
                  width: '100%', 
                  padding: '10px 12px', 
                  borderRadius: '8px', 
                  border: editFieldErrors.mobile ? '1px solid #ef4444' : '1px solid #cfd8dc', 
                  backgroundColor: editFieldErrors.mobile ? '#fef2f2' : '#ffffff',
                  fontSize: '14px', 
                  boxSizing: 'border-box' 
                }} 
              />
              {editFieldErrors.mobile && (
                <span className="field-validation-error">
                  <AlertCircle style={{ width: '13px', height: '13px', flexShrink: 0 }} />
                  {editFieldErrors.mobile}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              <input 
                type="checkbox" 
                id="isVerifiedCheckbox" 
                checked={editFormData.isVerified} 
                onChange={(e) => setEditFormData({ ...editFormData, isVerified: e.target.checked })} 
                style={{ width: '16px', height: '16px', cursor: 'pointer' }}
              />
              <label htmlFor="isVerifiedCheckbox" style={{ fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: '#374151' }}>
                Is Verified Account
              </label>
            </div>

            {/* Customer Status Selection (Active, Inactive, Blocked) */}
            <div className="form-field-item" style={{ marginTop: '4px' }}>
              <label htmlFor="customer-edit-status" style={{ fontSize: '12px', fontWeight: '600', display: 'block', marginBottom: '6px', color: '#374151' }}>
                Customer Status
              </label>
              <select
                id="customer-edit-status"
                name="status"
                value={editFormData.status || 'active'}
                onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cfd8dc',
                  fontSize: '14px',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                  boxSizing: 'border-box'
                }}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
              <button 
                type="button" 
                className="btn-delete-cancel" 
                onClick={handleCloseEdit} 
                disabled={editLoading}
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="btn-save-green" 
                disabled={editLoading}
                style={{ padding: '8px 20px', borderRadius: '8px', backgroundColor: '#8b5cf6', color: '#ffffff', border: 'none', fontWeight: '600', cursor: editLoading ? 'not-allowed' : 'pointer' }}
              >
                {editLoading ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )
  }

  // Render Customer profile view
  if (viewedCustomer) {
    const profileStats = [
      { id: 'orders', label: 'Total Orders', value: viewedCustomer.orders !== undefined ? viewedCustomer.orders : 0, icon: Box },
      { id: 'spent', label: 'Total Spent', value: viewedCustomer.spent || '₹0', icon: DollarSign },
      { id: 'returns', label: 'Returned Orders', value: viewedCustomer.returns !== undefined ? viewedCustomer.returns : 0, icon: Gift }
    ]

    return (
      <div className="customer-profile-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {renderToast()}
        {/* Header section with back chevron button */}
        <div className="form-workspace-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button 
              className="back-circle-btn" 
              aria-label="Back to Customer list"
              onClick={() => {
                setViewedCustomer(null)
                setCustomerDetailsError(null)
              }}
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
            <h2 style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-dark, #0f172a)', margin: 0 }}>Customer Profile</h2>
          </div>
          {customerDetailsLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--primary-color, #8b5cf6)', fontWeight: '600' }}>
              <RotateCw style={{ width: '15px', height: '15px', animation: 'spin 1s linear infinite' }} />
              <span>Fetching live customer details...</span>
            </div>
          )}
        </div>

        {customerDetailsError && (
          <div style={{ backgroundColor: '#fff3e0', color: '#e65100', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', border: '1px solid #ffe0b2' }}>
            {customerDetailsError}
          </div>
        )}

        {/* Top Header Card */}
        <div className={`admin-profile-card ${viewedCustomer.status === 'active' ? 'customer-profile-card-green' : (viewedCustomer.status === 'inactive' ? 'customer-profile-card-amber' : 'customer-profile-card-red')}`}>
          <div className="admin-profile-row" style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>
            <div className="admin-profile-left">
              <CustomerAvatar customer={viewedCustomer} size={80} />
              <div className="admin-profile-info" style={{ gap: '6px', marginLeft: '12px' }}>
                <h3 style={{ fontSize: '20px', fontWeight: '700', textTransform: 'none', color: 'var(--text-dark, #0f172a)', fontFamily: 'var(--admin-font)' }}>{viewedCustomer.name}</h3>
                <span style={{ fontSize: '14px', color: 'var(--text-muted, #64748b)', fontWeight: '500', fontFamily: 'var(--admin-font)' }}>{viewedCustomer.email}</span>
                <span style={{ fontSize: '14px', color: 'var(--text-muted, #64748b)', fontWeight: '500', fontFamily: 'var(--admin-font)' }}>{viewedCustomer.phone}</span>
                {viewedCustomer.joinedOn && (
                  <span style={{ fontSize: '12px', color: 'var(--text-subtle, #94a3b8)', fontFamily: 'var(--admin-font)' }}>Joined: {viewedCustomer.joinedOn}</span>
                )}
              </div>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button 
                type="button" 
                className="btn-profile-edit"
                onClick={() => handleOpenEdit(viewedCustomer)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Edit style={{ width: '14px', height: '14px' }} />
                <span>Edit Profile</span>
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <select 
                  className={`admin-status-badge-select ${viewedCustomer.status}`}
                  value={viewedCustomer.status}
                  onChange={(e) => handleUpdateCustomerStatus(viewedCustomer, e.target.value)}
                  disabled={statusUpdatingId === (viewedCustomer._id || viewedCustomer.id)}
                  style={{
                    padding: '8px 24px', 
                    fontSize: '13px', 
                    fontWeight: '700',
                    borderRadius: '8px',
                    cursor: statusUpdatingId === (viewedCustomer._id || viewedCustomer.id) ? 'not-allowed' : 'pointer'
                  }}
                  title="Change customer status"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="blocked">Blocked</option>
                </select>
                {statusUpdatingId === (viewedCustomer._id || viewedCustomer.id) && (
                  <RotateCw style={{ width: '13px', height: '13px', animation: 'spin 1s linear infinite' }} />
                )}
              </div>
              <button
                type="button"
                className={viewedCustomer.isBlocked ? 'btn-profile-edit' : 'btn-profile-block'}
                onClick={() => handleToggleBan(viewedCustomer)}
                disabled={statusUpdatingId === (viewedCustomer._id || viewedCustomer.id)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px' }}
              >
                <ShieldAlert style={{ width: '14px', height: '14px' }} />
                {viewedCustomer.isBlocked ? 'Unblock' : 'Block'}
              </button>
            </div>
          </div>
        </div>

        {/* Mini Stats Card list */}
        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '18px' }}>
          {profileStats.map((stat) => {
            const Icon = stat.icon
            return (
              <div key={stat.id} className="stat-card">
                <div className="stat-icon-wrapper">
                  <Icon />
                </div>
                <div className="stat-label">{stat.label}</div>
                <div className="stat-value">{stat.value}</div>
              </div>
            )
          })}
        </div>

        {/* Saved Addresses Panel (if available) */}
        {viewedCustomer.addresses && viewedCustomer.addresses.length > 0 && (
          <div className="dashboard-card-panel">
            <div className="panel-header-row" style={{ borderBottom: '1px solid var(--border-light, #e2e8f0)', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin style={{ width: '18px', height: '18px', color: 'var(--primary-color, #8b5cf6)' }} />
                <h2 className="panel-title" style={{ fontSize: '16px' }}>Saved Addresses ({viewedCustomer.addresses.length})</h2>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
              {viewedCustomer.addresses.map((addr, aIdx) => (
                <div key={addr._id || aIdx} style={{ padding: '14px', borderRadius: '10px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'var(--bg-stripe, #fafbfc)' }}>
                  <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-dark, #0f172a)', marginBottom: '4px' }}>
                    {addr.addressType || addr.type || `Address #${aIdx + 1}`}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', lineHeight: '1.5' }}>
                    {addr.street || addr.addressLine1 || addr.address || ''}<br />
                    {addr.city ? `${addr.city}, ` : ''}{addr.state ? `${addr.state} ` : ''}{addr.pincode || addr.zipCode || ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Order History Panel */}
        <div className="dashboard-card-panel">
          <div className="panel-header-row" style={{ borderBottom: '1px solid var(--border-light, #e2e8f0)', paddingBottom: '12px', marginBottom: '16px' }}>
            <h2 className="panel-title" style={{ fontSize: '16px' }}>
              Order History {viewedCustomer.ordersList && viewedCustomer.ordersList.length > 0 ? `(${viewedCustomer.ordersList.length})` : ''}
            </h2>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {viewedCustomer.ordersList && viewedCustomer.ordersList.length > 0 ? (
              viewedCustomer.ordersList.map((ord) => (
                <div key={ord.id} className="order-history-card-item">
                  <div className="order-card-left-block">
                    {ord.image ? (
                      <img
                        src={ord.image}
                        alt={ord.title}
                        className="order-product-thumbnail"
                        onError={(e) => { e.currentTarget.style.visibility = 'hidden' }}
                      />
                    ) : (
                      <div
                        className="order-product-thumbnail"
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}
                      >
                        <Box style={{ width: '24px', height: '24px' }} />
                      </div>
                    )}
                    <div className="order-info-details">
                      <span className="order-number-title">{ord.orderNum}</span>
                      <span className="order-product-name">{ord.title}</span>
                      <span className="order-attributes-text">{ord.details}</span>
                      <div className="order-price-line">
                        {ord.discount && (
                          <span className="discount-green-arrow">
                            <ArrowDown style={{ width: '13px', height: '13px', display: 'inline', strokeWidth: '3' }} />
                            {ord.discount}
                          </span>
                        )}
                        <span className="price-text-bold">{ord.price}</span>
                      </div>
                    </div>
                  </div>

                  <div className="order-status-right-block">
                    <span className={`order-status-label ${ord.statusType}`}>
                      {ord.status}
                    </span>
                    <span className="order-time-ago">{ord.time}</span>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <ShoppingBag style={{ width: '44px', height: '44px', color: '#cbd5e1', marginBottom: '12px' }} />
                <h3 style={{ fontSize: '15px', fontWeight: '600', color: '#334155', margin: '0 0 4px 0' }}>No Orders Found</h3>
                <p style={{ fontSize: '13px', color: '#94a3b8', margin: 0 }}>This customer has not placed any orders yet.</p>
              </div>
            )}
          </div>
        </div>

        {/* Edit Customer Modal Overlay inside Customer Profile View */}
        {renderEditModal()}
      </div>
    )
  }

  const stats = [
    {
      id: 'total',
      filterVal: 'all',
      label: 'Total Customers',
      value: summary?.totalCustomers ?? '—',
      icon: Users,
      background: '#ffecb3',
      color: '#3b82f6'
    },
    {
      id: 'active',
      filterVal: 'active',
      label: 'Active Customers',
      value: summary?.activeCustomers ?? '—',
      icon: UserCheck,
      background: '#c8e6c9',
      color: '#2ecc71'
    },
    {
      id: 'inactive',
      filterVal: 'inactive',
      label: 'Inactive Customers',
      value: summary?.inactiveCustomers ?? '—',
      icon: UserX,
      background: '#fff3e0',
      color: '#f59e0b'
    },
    {
      id: 'blocked',
      filterVal: 'blocked',
      label: 'Blocked Customers',
      value: summary?.blockedCustomers ?? '—',
      icon: ShieldAlert,
      background: '#ffcdd2',
      color: '#f43f5e'
    }
  ]

  return (
    <div className="customers-management-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {renderToast()}
      {/* Title Header with Refresh Button */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', marginBottom: '4px' }}>Customers</h1>
          <p style={{ color: '#607d8b', fontSize: '13px' }}>
            Manage all customers and their activities on the platform.
          </p>
        </div>
        <button 
          type="button"
          className="btn-profile-edit"
          style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '10px 18px', backgroundColor: '#fff', cursor: 'pointer', borderRadius: '8px', border: '1px solid #cfd8dc', fontSize: '13px', fontWeight: '600' }}
          onClick={() => fetchCustomers()}
          disabled={loading}
          title="Refresh Customers"
        >
          <RotateCw style={{ width: '15px', height: '15px', animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Error Alert Banner */}
      {fetchError && (
        <div style={{
          backgroundColor: '#ffebee',
          color: '#c62828',
          padding: '12px 16px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '14px',
          border: '1px solid #ffcdd2',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span><strong>Notice:</strong> {fetchError.includes('jwt expired') ? 'Login session expired. Please log in again to sync live data.' : fetchError}</span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setFetchError(null)}
              style={{
                backgroundColor: '#fff',
                color: '#c62828',
                border: '1px solid #c62828',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => fetchCustomers()}
              style={{
                backgroundColor: '#c62828',
                color: '#fff',
                border: 'none',
                padding: '6px 12px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600'
              }}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Stats Cards Row */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        {stats.map((stat) => {
          const Icon = stat.icon
          const isActive = statusFilter === stat.filterVal
          return (
            <div 
              key={stat.id} 
              className={`stat-card clickable ${isActive ? 'active-filter' : ''}`} 
              onClick={() => {
                setStatusFilter(stat.filterVal)
                setCurrentPage(1)
              }}
              title={`Click to filter by ${stat.label}`}
            >
              <div className="stat-icon-wrapper">
                <Icon />
              </div>
              <div className="stat-label">{stat.label}</div>
              <div className="stat-value">{stat.value}</div>
            </div>
          )
        })}
      </div>

      {/* Filter and Table Panel */}
      <div className="dashboard-card-panel" style={{ paddingBottom: selectedCustomerIds.size > 0 ? '80px' : '24px' }}>
        <div className="table-filter-bar">
          <div className="table-search-wrapper">
            <Search />
            <input 
              type="text" 
              placeholder="Search Customer..." 
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <select 
              className="status-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setCurrentPage(1)
              }}
            >
              <option value="all">Select Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="blocked">Blocked</option>
            </select>

            {/* Datepicker trigger */}
            <div className="calendar-dropdown-wrapper" style={{ position: 'relative' }}>
              <button 
                type="button" 
                className="btn-profile-edit"
                style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px', borderColor: '#cfd8dc', whiteSpace: 'nowrap' }}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!showCalendar) {
                    setDraftStartDate(startDate)
                    setDraftEndDate(endDate)
                  }
                  setShowCalendar(!showCalendar)
                }}
              >
                <Calendar style={{ width: '16px', height: '16px' }} />
                {startDate ? `${startDate} – ${endDate || startDate}` : 'Date Range'}
              </button>
              {(startDate || endDate) && (
                <button 
                  type="button" 
                  onClick={() => {
                    setStartDate('')
                    setEndDate('')
                    setDraftStartDate('')
                    setDraftEndDate('')
                    setCurrentPage(1)
                  }}
                  style={{
                    position: 'absolute',
                    right: '-24px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#f43f5e',
                    display: 'flex',
                    alignItems: 'center',
                    padding: 4
                  }}
                  title="Clear date filter"
                >
                  <X style={{ width: '14px', height: '14px' }} />
                </button>
              )}

              {/* Datepicker popup */}
              {showCalendar && (
                <div className="calendar-card-dropdown" onClick={(e) => e.stopPropagation()}>
                  <div className="calendar-header">
                    <button 
                      type="button" 
                      className="calendar-btn-nav"
                      onClick={handlePrevMonth}
                    >
                      <ChevronLeft style={{ width: '16px', height: '16px' }} />
                    </button>
                    <div className="calendar-selects">
                      <select 
                        className="calendar-select" 
                        value={monthsList[selectedMonth]}
                        onChange={(e) => setSelectedMonth(monthsList.indexOf(e.target.value))}
                      >
                        {monthsList.map(m => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                      <select 
                        className="calendar-select" 
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                      >
                        {yearsList.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>
                    <button 
                      type="button" 
                      className="calendar-btn-nav"
                      onClick={handleNextMonth}
                    >
                      <ChevronRight style={{ width: '16px', height: '16px' }} />
                    </button>
                  </div>

                  <div className="calendar-weekdays">
                    {weekdays.map(d => <span key={d}>{d}</span>)}
                  </div>

                  <div className="calendar-days-grid">
                    {getCalendarCells().map((day, index) => {
                      if (day === null) {
                        return <div key={`empty-${index}`} className="calendar-day-cell empty" />
                      }
                      const date = getCalendarDate(day)
                      const isSelected = date === draftStartDate || date === draftEndDate
                      return (
                        <div 
                          key={`day-${day}`}
                          className={`calendar-day-cell ${isSelected ? 'selected' : ''}`}
                          onClick={() => {
                            if (!draftStartDate || draftEndDate) {
                              setDraftStartDate(date)
                              setDraftEndDate('')
                            } else if (date < draftStartDate) {
                              setDraftStartDate(date)
                              setDraftEndDate(draftStartDate)
                            } else {
                              setDraftEndDate(date)
                            }
                          }}
                        >
                          {day}
                        </div>
                      )
                    })}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>
                      {draftStartDate ? `${draftStartDate} – ${draftEndDate || 'Select end date'}` : 'Choose a start date'}
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn-profile-edit"
                        onClick={() => setShowCalendar(false)}
                        style={{ padding: '6px 10px' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="btn-profile-edit"
                        disabled={!draftStartDate}
                        onClick={() => {
                          setStartDate(draftStartDate)
                          setEndDate(draftEndDate || draftStartDate)
                          setCurrentPage(1)
                          setShowCalendar(false)
                        }}
                        style={{ padding: '6px 10px', opacity: draftStartDate ? 1 : 0.5 }}
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <BulkDeleteBar
          selectedCount={selectedCustomerIds.size}
          itemLabel="customer"
          pluralLabel="customers"
          loading={bulkDeleteLoading}
          onDeleteConfirm={handleBulkDeleteCustomers}
          onClear={() => setSelectedCustomerIds(new Set())}
        />

        {/* Customer Records Table */}
        <div className="admins-table-wrapper">
          <table className="admins-table">
            <thead>
              <tr>
                <th style={{ width: '48px', textAlign: 'center' }}>
                  <input
                    type="checkbox"
                    className="table-bulk-checkbox"
                    aria-label="Select all customers on this page"
                    checked={paginatedCustomers.length > 0 && paginatedCustomers.every(c => selectedCustomerIds.has(String(c._id || c.id)))}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setSelectedCustomerIds(prev => {
                        const next = new Set(prev)
                        paginatedCustomers.forEach(c => {
                          const key = String(c._id || c.id || '')
                          if (!key) return
                          if (checked) next.add(key)
                          else next.delete(key)
                        })
                        return next
                      })
                    }}
                  />
                </th>
                <th style={{ width: '60px', textAlign: 'center' }}>S.No.</th>
                <th>Customer Name</th>
                <th>Mobile Number</th>
                <th>Email</th>
                <th>Joined On</th>
                <th>Status</th>
                <th style={{ width: '190px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <RotateCw style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} />
                      <span>Loading customers...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedCustomers.length > 0 ? (
                paginatedCustomers.map((customer) => {
                  const rowKey = String(customer._id || customer.id || '')
                  return (
                  <tr key={customer._id}>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        className="table-bulk-checkbox"
                        aria-label={`Select ${customer.fullName || 'customer'}`}
                        checked={selectedCustomerIds.has(rowKey)}
                        onChange={() => {
                          if (!rowKey) return
                          setSelectedCustomerIds(prev => {
                            const next = new Set(prev)
                            if (next.has(rowKey)) next.delete(rowKey)
                            else next.add(rowKey)
                            return next
                          })
                        }}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: '500', color: '#64748b' }}>
                      {customer.serialNumber ?? '—'}
                    </td>
                    <td 
                      style={{ fontWeight: '700', cursor: 'pointer' }}
                      className="table-link-name"
                      onClick={() => handleViewCustomer(customer)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <CustomerAvatar customer={customer} size={32} />
                        <span>{customer.fullName}</span>
                      </div>
                    </td>
                    <td>{customer.mobile}</td>
                    <td>{customer.email || '—'}</td>
                    <td>{customer.joinedOn || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          className={`admin-status-badge ${customer.status}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '4px 10px',
                            borderRadius: '20px',
                            fontSize: '11px',
                            fontWeight: 700,
                            backgroundColor: customer.status === 'active' ? '#e8f5e9' : customer.status === 'blocked' ? '#ffebee' : '#fff3e0',
                            color: customer.status === 'active' ? '#2e7d32' : customer.status === 'blocked' ? '#c62828' : '#b45309',
                            border: `1px solid ${customer.status === 'active' ? '#c8e6c9' : customer.status === 'blocked' ? '#ffcdd2' : '#fde68a'}`
                          }}
                        >
                          {customer.status === 'active' ? 'Active' : customer.status === 'inactive' ? 'Inactive' : customer.status === 'blocked' ? 'Blocked' : '—'}
                        </span>
                        {customer.isBlocked && customer.status !== 'blocked' && (
                          <span
                            className="admin-status-badge blocked"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '4px 10px',
                              borderRadius: '20px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: '#ffebee',
                              color: '#c62828',
                              border: '1px solid #ffcdd2'
                            }}
                          >
                            Blocked
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div className="action-icon-group">
                        <button
                          className={`btn-action-icon ${customer.status === 'active' ? 'ban-active' : 'ban-inactive'}`}
                          title={customer.status === 'active' ? 'Deactivate Customer' : 'Activate Customer'}
                          aria-label={customer.status === 'active' ? 'Deactivate Customer' : 'Activate Customer'}
                          onClick={() => handleUpdateCustomerStatus(customer, customer.status === 'active' ? 'inactive' : 'active')}
                          disabled={statusUpdatingId === (customer._id || customer.id)}
                          style={{ opacity: statusUpdatingId === (customer._id || customer.id) ? 0.6 : 1 }}
                        >
                          {statusUpdatingId === (customer._id || customer.id) ? (
                            <RotateCw style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
                          ) : (
                            <ShieldAlert style={{ width: '16px', height: '16px' }} />
                          )}
                        </button>

                        <button
                          className={`btn-action-icon ${customer.isBlocked ? 'ban-blocked' : 'ban-active'}`}
                          title={customer.isBlocked ? 'Unblock Customer' : 'Block Customer'}
                          aria-label={customer.isBlocked ? 'Unblock Customer' : 'Block Customer'}
                          onClick={() => handleToggleBan(customer)}
                          disabled={statusUpdatingId === (customer._id || customer.id)}
                          style={{ opacity: statusUpdatingId === (customer._id || customer.id) ? 0.6 : 1 }}
                        >
                          <ShieldAlert style={{ width: '16px', height: '16px' }} />
                        </button>
                        
                        {/* View Details Profile Link */}
                        <button 
                          className="btn-action-icon view-details"
                          title="View Details"
                          onClick={() => handleViewCustomer(customer)}
                        >
                          <Eye style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Edit Customer Trigger */}
                        <button 
                          className="btn-action-icon view-details"
                          title="Edit Customer"
                          onClick={() => handleOpenEdit(customer)}
                        >
                          <Edit style={{ width: '16px', height: '16px' }} />
                        </button>

                        {/* Delete record trigger */}
                        <button 
                          className="btn-action-icon delete-record"
                          title="Delete Customer"
                          onClick={() => setDeletingCustomerId(customer._id || customer.id)}
                        >
                          <Trash2 style={{ width: '16px', height: '16px' }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                    {fetchError ? 'Customers could not be loaded. Please retry.' : 'No customers found matching criteria.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Entries and Pagination */}
        <TablePagination
          currentPage={displayedPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={pageLimit}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(nextLimit) => {
            setItemsPerPage(nextLimit)
            setCurrentPage(1)
          }}
          loading={loading}
          extraText={selectedCustomerIds.size > 0 ? `${selectedCustomerIds.size} selected` : ''}
        />
      </div>

      {/* Edit Customer Modal Overlay */}
      {renderEditModal()}

      {/* Delete Confirmation Modal Overlay */}
      {deletingCustomerId && (
        <div className="modal-overlay" onClick={() => !deleteLoading && setDeletingCustomerId(null)}>
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">Delete</div>
            <div className="delete-modal-subtitle">Are You Sure Want To Delete?</div>
            <div className="delete-modal-buttons">
              <button 
                type="button" 
                className="btn-delete-cancel"
                onClick={() => setDeletingCustomerId(null)}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="btn-delete-confirm"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
                aria-label="OK"
                title="OK"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {deleteLoading && <RotateCw style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                <span>{deleteLoading ? 'Deleting...' : 'Delete'}</span>
                <span style={{ position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>OK</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CustomersManagement
