import React, { useState, useEffect, useCallback, useRef } from 'react'
import {
  UserPlus,
  Store,
  RotateCcw,
  Package,
  CreditCard,
  ArrowLeft,
  Clock,
  Calendar,
  CheckCheck,
  Bell,
  RotateCw,
  X,
  ExternalLink,
  MailCheck,
  MailOpen,
  Info,
  ChevronRight
} from 'lucide-react'
import {
  getNotifications,
  getAllOrders,
  getAllVendors,
  getAllCustomers,
  getAllProducts
} from '../services/superAdminService'
import './Notifications.css'

function formatTimestamp(timestampStr) {
  if (!timestampStr) {
    return {
      relative: '—',
      fullFormatted: '—',
      dateFormatted: '',
      timeFormatted: ''
    }
  }
  try {
    const date = new Date(timestampStr)
    if (isNaN(date.getTime())) {
      return {
        relative: String(timestampStr),
        fullFormatted: String(timestampStr),
        dateFormatted: '',
        timeFormatted: ''
      }
    }

    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHours = Math.floor(diffMin / 60)
    const diffDays = Math.floor(diffHours / 24)

    const dateFormatted = date.toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
    const timeFormatted = date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
    const fullFormatted = `${dateFormatted} • ${timeFormatted}`

    let relative = ''
    if (diffMin < 1) {
      relative = 'Just now'
    } else if (diffMin < 60) {
      relative = `${diffMin}m ago`
    } else if (diffHours < 24) {
      relative = `${diffHours}h ago`
    } else if (diffDays === 1) {
      relative = 'Yesterday'
    } else if (diffDays < 7) {
      relative = `${diffDays} days ago`
    } else {
      relative = dateFormatted
    }

    return {
      relative,
      fullFormatted,
      dateFormatted,
      timeFormatted
    }
  } catch {
    return {
      relative: String(timestampStr),
      fullFormatted: String(timestampStr),
      dateFormatted: '',
      timeFormatted: ''
    }
  }
}

const getCategoryIcon = (category = '') => {
  const cat = String(category).toLowerCase()
  if (cat.includes('customer') || cat.includes('user')) return UserPlus
  if (cat.includes('vendor') || cat.includes('store')) return Store
  if (cat.includes('order') || cat.includes('return')) return RotateCcw
  if (cat.includes('inventory') || cat.includes('stock') || cat.includes('product')) return Package
  if (cat.includes('payment') || cat.includes('payout')) return CreditCard
  return Bell
}

const extractList = (res, keys = []) => {
  for (const k of keys) {
    if (Array.isArray(res?.data?.[k])) return res.data[k]
    if (Array.isArray(res?.message?.[k])) return res.message[k]
    if (Array.isArray(res?.[k])) return res[k]
  }
  if (Array.isArray(res?.data)) return res.data
  if (Array.isArray(res)) return res
  return []
}

const formatDetailLabel = (key) =>
  String(key || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())

const formatCurrencyValue = (val) => {
  const num = Number(val)
  if (!Number.isFinite(num)) return ''
  return `₹${num.toLocaleString('en-IN')}`
}

const resolveNavigationTarget = (category = '') => {
  const cat = String(category).toLowerCase()
  if (cat.includes('vendor') || cat.includes('store')) return { tab: 'Vendor Management', label: 'Open Vendor Management' }
  if (cat.includes('order') || cat.includes('return')) return { tab: 'Order Management', label: 'Open Order Management' }
  if (cat.includes('customer') || cat.includes('user')) return { tab: 'Customer Management', label: 'Open Customer Management' }
  if (cat.includes('inventory') || cat.includes('stock') || cat.includes('product')) return { tab: 'Product Management', label: 'Open Product Management' }
  if (cat.includes('payment') || cat.includes('payout')) return { tab: 'Payment Monitoring', label: 'Open Payment Monitoring' }
  return null
}

const buildApiNotificationDetails = (n = {}) => {
  const details = []
  const seen = new Set()
  const addDetail = (label, value) => {
    if (value === undefined || value === null) return
    const text = String(value).trim()
    if (!text || seen.has(label)) return
    seen.add(label)
    details.push({ label, value: text })
  }

  addDetail('Notification ID', n._id || n.id)
  if (n.type && n.category && String(n.type).toLowerCase() !== String(n.category).toLowerCase()) {
    addDetail('Type', n.type)
  }
  if (n.priority || n.severity) addDetail('Priority', n.priority || n.severity)
  if (n.entityType) addDetail('Entity Type', n.entityType)
  addDetail('Reference ID', n.entityId || n.referenceId || n.orderId || n.vendorId || n.productId || n.customerId || n.userId)
  if (n.senderName || n.actorName) addDetail('Triggered By', n.senderName || n.actorName)
  if (n.status) addDetail('Status', n.status)

  const extraObj =
    (n.metadata && typeof n.metadata === 'object' && !Array.isArray(n.metadata) && n.metadata) ||
    (n.meta && typeof n.meta === 'object' && !Array.isArray(n.meta) && n.meta) ||
    (n.details && typeof n.details === 'object' && !Array.isArray(n.details) && n.details) ||
    null

  if (extraObj) {
    Object.entries(extraObj).forEach(([k, v]) => {
      if (v === undefined || v === null || typeof v === 'object') return
      addDetail(formatDetailLabel(k), v)
    })
  }
  return details
}

function Notifications({ onBack, onNavigate }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all') // 'all' | 'unread'
  const [selectedNotification, setSelectedNotification] = useState(null)
  const fetchSeqRef = useRef(0)

  const readIdsKey = 'zyvora_read_notification_ids'
  const getReadIds = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(readIdsKey) || '[]')
      return new Set(Array.isArray(raw) ? raw.map(String) : [])
    } catch {
      return new Set()
    }
  }
  const saveReadIds = (idSet) => {
    try {
      localStorage.setItem(readIdsKey, JSON.stringify(Array.from(idSet)))
    } catch {}
  }

  const fetchNotifications = useCallback(async () => {
    const seq = ++fetchSeqRef.current
    setLoading(true)
    setError(null)
    const readIds = getReadIds()

    try {
      const res = await getNotifications()
      if (seq !== fetchSeqRef.current) return
      const items = extractList(res, ['notifications', 'items', 'alerts'])
      const mapped = items.map((n, idx) => {
        const id = String(n._id || n.id || `notif-${idx}`)
        const category = n.category || n.type || 'System'
        const isUnread = n.isRead !== undefined ? !n.isRead : (n.read !== undefined ? !n.read : !readIds.has(id))
        const message = n.description || n.message || n.body || ''
        return {
          id,
          title: n.title || n.subject || 'Notification',
          description: message,
          fullMessage: n.fullMessage || message,
          timestamp: n.createdAt || n.timestamp || n.time || '',
          category,
          icon: getCategoryIcon(category),
          unread: isUnread && !readIds.has(id),
          details: buildApiNotificationDetails(n),
          target: resolveNavigationTarget(category),
          raw: n
        }
      })
      setNotifications(mapped)
      return
    } catch (err) {
      if (seq !== fetchSeqRef.current) return
      const status = err?.response?.status
      if (status !== 404 && status !== 405) {
        setError(err?.response?.data?.message || err?.message || 'Failed to load notifications')
        setLoading(false)
        return
      }
    }

    // Fallback when dedicated /notifications endpoint is not mounted: derive live feed from core entities
    try {
      const [ordersRes, vendorsRes, customersRes, productsRes] = await Promise.allSettled([
        getAllOrders({ page: 1, limit: 10 }),
        getAllVendors({ page: 1, limit: 10 }),
        getAllCustomers({ page: 1, limit: 10 }),
        getAllProducts({ page: 1, limit: 20 })
      ])
      if (seq !== fetchSeqRef.current) return

      const liveItems = []

      if (vendorsRes.status === 'fulfilled') {
        const vendors = extractList(vendorsRes.value, ['vendors'])
        vendors.slice(0, 5).forEach((v) => {
          const rawVendorId = v._id || v.id || v.vendorId || ''
          const id = `vendor-${rawVendorId}`
          const approval = String(v.approvalStatus || v.status || '').toUpperCase()
          const accountStatus = String(v.accountStatus || (v.isActive === false ? 'INACTIVE' : (v.isActive === true ? 'ACTIVE' : '')) || '').toUpperCase()
          const store = v.storeName || v.businessName || v.name || v.fullName || 'Vendor'
          const vendorName = v.fullName || v.name || ''
          const phone = v.mobile || v.phone || ''
          const details = [
            { label: 'Store Name', value: store },
            vendorName ? { label: 'Vendor Name', value: vendorName } : null,
            v.email ? { label: 'Email', value: v.email } : null,
            phone ? { label: 'Mobile', value: phone } : null,
            { label: 'Approval Status', value: approval || 'ACTIVE' },
            accountStatus ? { label: 'Account Status', value: accountStatus } : null,
            v.businessType ? { label: 'Business Type', value: v.businessType } : null,
            rawVendorId ? { label: 'Vendor ID', value: String(rawVendorId) } : null,
          ].filter(Boolean)

          liveItems.push({
            id,
            title: approval === 'PENDING' ? 'New Vendor Verification Pending' : 'Vendor Account Update',
            description: `Vendor "${store}"${v.email ? ` (${v.email})` : ''} — approval status: ${approval || 'ACTIVE'}.`,
            fullMessage: `Vendor "${store}"${vendorName && vendorName !== store ? ` operated by ${vendorName}` : ''}${v.email ? ` (${v.email})` : ''} currently has approval status ${approval || 'ACTIVE'}${accountStatus ? ` and account status ${accountStatus}` : ''}.`,
            timestamp: v.updatedAt || v.createdAt || v.joinedOn,
            category: 'Vendor',
            icon: Store,
            unread: !readIds.has(id),
            details,
            target: resolveNavigationTarget('Vendor'),
            raw: v
          })
        })
      }

      if (ordersRes.status === 'fulfilled') {
        const orders = extractList(ordersRes.value, ['orders'])
        orders.slice(0, 5).forEach((o) => {
          const rawOrderId = o._id || o.id || ''
          const id = `order-${rawOrderId}`
          const orderNum = o.orderNumber || o.orderId || `#${String(rawOrderId).slice(-6).toUpperCase()}`
          const statusLabel = o.orderStatus || o.status || 'Pending'
          const customerObj = o.customerId || o.customer || o.userId || o.user
          const customerName =
            o.customerName ||
            (typeof customerObj === 'object' && customerObj !== null ? (customerObj.fullName || customerObj.name || customerObj.email) : '') ||
            ''
          const amountVal = o.totalAmount ?? o.amount ?? o.total
          const amountFormatted = amountVal !== undefined && amountVal !== null && amountVal !== '' ? formatCurrencyValue(amountVal) : ''
          const itemsCount = Array.isArray(o.items) ? o.items.length : (Array.isArray(o.products) ? o.products.length : o.itemsCount)
          const details = [
            { label: 'Order Number', value: String(orderNum) },
            { label: 'Order Status', value: String(statusLabel) },
            amountFormatted ? { label: 'Total Amount', value: amountFormatted } : null,
            o.paymentStatus ? { label: 'Payment Status', value: String(o.paymentStatus) } : null,
            o.paymentMethod ? { label: 'Payment Method', value: String(o.paymentMethod) } : null,
            customerName ? { label: 'Customer', value: String(customerName) } : null,
            itemsCount ? { label: 'Items Count', value: `${itemsCount} item(s)` } : null,
            rawOrderId ? { label: 'Order ID', value: String(rawOrderId) } : null,
          ].filter(Boolean)

          liveItems.push({
            id,
            title: `Order ${statusLabel}`,
            description: `Order ${orderNum} is currently marked as ${statusLabel}.`,
            fullMessage: `Order ${orderNum}${customerName ? ` placed by ${customerName}` : ''}${amountFormatted ? ` (${amountFormatted})` : ''} is currently marked as ${statusLabel}.`,
            timestamp: o.updatedAt || o.createdAt || o.orderDate,
            category: 'Orders',
            icon: RotateCcw,
            unread: !readIds.has(id),
            details,
            target: resolveNavigationTarget('Orders'),
            raw: o
          })
        })
      }

      if (customersRes.status === 'fulfilled') {
        const customers = extractList(customersRes.value, ['customers', 'users'])
        customers.slice(0, 3).forEach((c) => {
          const rawCustomerId = c._id || c.id || ''
          const id = `customer-${rawCustomerId}`
          const name = c.fullName || c.name || 'Customer'
          const phone = c.mobile || c.phone || ''
          const accountStatus = c.isBlocked ? 'Blocked' : (c.isActive === false ? 'Inactive' : (c.status || 'Active'))
          const details = [
            { label: 'Customer Name', value: name },
            c.email ? { label: 'Email', value: c.email } : null,
            phone ? { label: 'Mobile', value: phone } : null,
            { label: 'Account Status', value: String(accountStatus) },
            c.isVerified !== undefined ? { label: 'Verified', value: c.isVerified ? 'Yes' : 'No' } : null,
            rawCustomerId ? { label: 'Customer ID', value: String(rawCustomerId) } : null,
          ].filter(Boolean)

          liveItems.push({
            id,
            title: 'New Customer Registered',
            description: `Customer "${name}"${c.email ? ` (${c.email})` : ''} registered in the store.`,
            fullMessage: `Customer "${name}"${c.email ? ` (${c.email})` : ''}${phone ? `, mobile ${phone}` : ''} registered in the store with account status ${accountStatus}.`,
            timestamp: c.createdAt || c.updatedAt,
            category: 'Customer',
            icon: UserPlus,
            unread: !readIds.has(id),
            details,
            target: resolveNavigationTarget('Customer'),
            raw: c
          })
        })
      }

      if (productsRes.status === 'fulfilled') {
        const products = extractList(productsRes.value, ['products'])
        products
          .filter((p) => {
            const stock = Number(p.stockQuantity ?? p.stock ?? p.quantity ?? 999)
            return !Number.isNaN(stock) && stock <= 10
          })
          .slice(0, 3)
          .forEach((p) => {
            const rawProdId = p._id || p.id || ''
            const id = `stock-${rawProdId}`
            const stock = Number(p.stockQuantity ?? p.stock ?? p.quantity ?? 0)
            const prodTitle = p.productName || p.title || p.name || 'Product'
            const catName = typeof p.categoryId === 'object' && p.categoryId !== null
              ? (p.categoryId.name || p.categoryId.categoryName)
              : (typeof p.category === 'object' && p.category !== null ? p.category.name : (p.categoryName || p.category))
            const priceVal = p.discountPrice ?? p.basePrice ?? p.price
            const priceFormatted = priceVal !== undefined && priceVal !== null && priceVal !== '' ? formatCurrencyValue(priceVal) : ''
            const details = [
              { label: 'Product Name', value: prodTitle },
              { label: 'Stock Remaining', value: `${stock} unit(s)` },
              p.sku ? { label: 'SKU', value: String(p.sku) } : null,
              catName ? { label: 'Category', value: String(catName) } : null,
              p.brand || p.brandName ? { label: 'Brand', value: String(p.brandName || p.brand) } : null,
              priceFormatted ? { label: 'Price', value: priceFormatted } : null,
              rawProdId ? { label: 'Product ID', value: String(rawProdId) } : null,
            ].filter(Boolean)

            liveItems.push({
              id,
              title: stock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
              description: `Product "${prodTitle}" has ${stock} unit(s) remaining.`,
              fullMessage: `Inventory alert for "${prodTitle}"${p.sku ? ` (SKU: ${p.sku})` : ''}: ${stock} unit(s) currently remaining in stock.`,
              timestamp: p.updatedAt || p.createdAt,
              category: 'Inventory',
              icon: Package,
              unread: !readIds.has(id),
              details,
              target: resolveNavigationTarget('Inventory'),
              raw: p
            })
          })
      }

      liveItems.sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta)
      })

      setNotifications(liveItems)
    } catch (fallbackErr) {
      if (seq !== fetchSeqRef.current) return
      setError(fallbackErr?.message || 'Unable to load notifications')
      setNotifications([])
    } finally {
      if (seq === fetchSeqRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  useEffect(() => {
    if (!selectedNotification) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedNotification(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedNotification])

  const markAllAsRead = () => {
    const readIds = getReadIds()
    notifications.forEach((n) => readIds.add(String(n.id)))
    saveReadIds(readIds)
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
    setSelectedNotification((prev) => (prev ? { ...prev, unread: false } : null))
  }

  const toggleNotificationRead = (id, forcedUnread = null) => {
    const strId = String(id)
    const readIds = getReadIds()
    let updatedUnread = null
    setNotifications((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n
        const nextUnread = forcedUnread !== null ? Boolean(forcedUnread) : !n.unread
        updatedUnread = nextUnread
        if (nextUnread) readIds.delete(strId)
        else readIds.add(strId)
        saveReadIds(readIds)
        return { ...n, unread: nextUnread }
      })
    )
    setSelectedNotification((prev) => {
      if (!prev || prev.id !== id) return prev
      const nextUnread = updatedUnread !== null ? updatedUnread : (forcedUnread !== null ? Boolean(forcedUnread) : !prev.unread)
      return { ...prev, unread: nextUnread }
    })
  }

  const handleOpenNotification = (notification) => {
    if (!notification) return
    if (notification.unread) {
      toggleNotificationRead(notification.id, false)
    }
    setSelectedNotification({
      ...notification,
      unread: false
    })
  }

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return n.unread
    return true
  })

  const unreadCount = notifications.filter((n) => n.unread).length

  return (
    <div className="notifications-panel">
      {/* Header with Back Navigation and Actions */}
      <div className="notifications-header-wrapper">
        <div className="notifications-title-row">
          {onBack && (
            <button
              type="button"
              className="back-circle-btn"
              onClick={onBack}
              title="Back"
              aria-label="Back to previous page"
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
          )}
          <div className="notifications-title-text">
            <h1>Notifications</h1>
            <p>Stay updated with live system activities, alerts, and customer interactions</p>
          </div>
        </div>

        <div className="notifications-top-actions">
          <div className="notifications-filters">
            <button
              type="button"
              className={`filter-chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'unread' ? 'active' : ''}`}
              onClick={() => setFilter('unread')}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <button
            type="button"
            className="mark-read-btn"
            onClick={fetchNotifications}
            disabled={loading}
            title="Refresh notifications"
          >
            <RotateCw style={{ width: '15px', height: '15px' }} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              className="mark-read-btn"
              onClick={markAllAsRead}
              title="Mark all notifications as read"
            >
              <CheckCheck style={{ width: '16px', height: '16px' }} />
              Mark all as read
            </button>
          )}
        </div>
      </div>

      {error && (
        <div style={{ marginBottom: '14px', padding: '12px 16px', borderRadius: '8px', background: '#fef2f2', color: '#991b1b', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {/* Notifications List */}
      <div className="notifications-list">
        {loading && notifications.length === 0 ? (
          <div className="empty-notifications-state">
            <Bell style={{ width: '40px', height: '40px', color: '#9e9e9e', marginBottom: '12px' }} />
            <h3>Loading notifications...</h3>
            <p>Fetching latest platform activity.</p>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="empty-notifications-state">
            <Bell style={{ width: '40px', height: '40px', color: '#9e9e9e', marginBottom: '12px' }} />
            <h3>No notifications to display</h3>
            <p>You're all caught up! When new activities occur, they will appear here with full timestamps.</p>
          </div>
        ) : (
          filteredNotifications.map((notification) => {
            const Icon = notification.icon
            const timeInfo = formatTimestamp(notification.timestamp)

            return (
              <div
                key={notification.id}
                role="button"
                tabIndex={0}
                className={`notification-card ${notification.unread ? 'unread' : 'read'}`}
                onClick={() => handleOpenNotification(notification)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleOpenNotification(notification)
                  }
                }}
                title="Click to view notification details"
              >
                <div className="notification-left-content">
                  <div className="notification-icon-wrapper">
                    <Icon />
                  </div>
                  <div className="notification-message-block">
                    <div className="notification-msg-header">
                      <span className="notification-msg-title">
                        {notification.title}
                      </span>
                      {notification.category && (
                        <span className="notification-category-tag">
                          {notification.category}
                        </span>
                      )}
                      {notification.unread && (
                        <span className="unread-dot-badge" title="Unread" />
                      )}
                    </div>
                    <div className="notification-msg-desc">
                      {notification.description}
                    </div>
                    <span className="notification-view-hint">
                      View details <ChevronRight style={{ width: '13px', height: '13px' }} />
                    </span>
                  </div>
                </div>

                <div className="notification-right-content">
                  <div className="timestamp-badge-group">
                    <span className="notification-relative-badge" title={`Relative time: ${timeInfo.relative}`}>
                      <Clock style={{ width: '13px', height: '13px' }} />
                      {timeInfo.relative}
                    </span>
                    <span className="notification-exact-time" title={`Exact timestamp: ${timeInfo.fullFormatted}`}>
                      <Calendar style={{ width: '13px', height: '13px' }} />
                      {timeInfo.fullFormatted}
                    </span>
                    <button
                      type="button"
                      className="notification-read-toggle-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleNotificationRead(notification.id)
                      }}
                      title={notification.unread ? 'Mark as read' : 'Mark as unread'}
                    >
                      {notification.unread ? (
                        <>
                          <MailCheck style={{ width: '12px', height: '12px' }} />
                          Mark read
                        </>
                      ) : (
                        <>
                          <MailOpen style={{ width: '12px', height: '12px' }} />
                          Mark unread
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Detailed Notification Modal */}
      {selectedNotification && (() => {
        const DetailIcon = selectedNotification.icon || Bell
        const detailTime = formatTimestamp(selectedNotification.timestamp)
        const detailsList = Array.isArray(selectedNotification.details) ? selectedNotification.details : []
        const fullMessageText = selectedNotification.fullMessage || selectedNotification.description || 'No additional message provided.'

        return (
          <div
            className="notification-detail-overlay"
            onClick={() => setSelectedNotification(null)}
            role="presentation"
          >
            <div
              className="notification-detail-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="notification-detail-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="notification-detail-header">
                <div className="notification-detail-title-group">
                  <div className="notification-icon-wrapper notification-detail-icon">
                    <DetailIcon />
                  </div>
                  <div>
                    <div className="notification-msg-header">
                      <h2 id="notification-detail-title" className="notification-detail-heading">
                        {selectedNotification.title}
                      </h2>
                      {selectedNotification.category && (
                        <span className="notification-category-tag">
                          {selectedNotification.category}
                        </span>
                      )}
                      <span className={`notification-status-pill ${selectedNotification.unread ? 'unread' : 'read'}`}>
                        {selectedNotification.unread ? 'Unread' : 'Read'}
                      </span>
                    </div>
                    <div className="notification-detail-time-row">
                      <span>
                        <Clock style={{ width: '13px', height: '13px' }} />
                        {detailTime.relative}
                      </span>
                      <span>•</span>
                      <span>
                        <Calendar style={{ width: '13px', height: '13px' }} />
                        {detailTime.fullFormatted}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="notification-detail-close-btn"
                  onClick={() => setSelectedNotification(null)}
                  aria-label="Close notification details"
                >
                  <X style={{ width: '18px', height: '18px' }} />
                </button>
              </div>

              <div className="notification-detail-body">
                <div className="notification-detail-message-box">
                  <div className="notification-detail-section-label">
                    <Info style={{ width: '14px', height: '14px' }} />
                    Notification Message
                  </div>
                  <p className="notification-detail-message-text">
                    {fullMessageText}
                  </p>
                </div>

                {detailsList.length > 0 && (
                  <div className="notification-detail-meta-section">
                    <div className="notification-detail-section-label">
                      Related Details
                    </div>
                    <div className="notification-detail-grid">
                      {detailsList.map((item) => (
                        <div key={`${item.label}-${item.value}`} className="notification-detail-item">
                          <span className="notification-detail-item-label">{item.label}</span>
                          <span className="notification-detail-item-value">{item.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="notification-detail-footer">
                <button
                  type="button"
                  className="mark-read-btn"
                  onClick={() => toggleNotificationRead(selectedNotification.id)}
                >
                  {selectedNotification.unread ? (
                    <>
                      <MailCheck style={{ width: '15px', height: '15px' }} />
                      Mark as Read
                    </>
                  ) : (
                    <>
                      <MailOpen style={{ width: '15px', height: '15px' }} />
                      Mark as Unread
                    </>
                  )}
                </button>

                <div className="notification-detail-footer-right">
                  {onNavigate && selectedNotification.target?.tab && (
                    <button
                      type="button"
                      className="notification-primary-action-btn"
                      onClick={() => {
                        const tab = selectedNotification.target.tab
                        setSelectedNotification(null)
                        onNavigate(tab)
                      }}
                    >
                      <span>{selectedNotification.target.label}</span>
                      <ExternalLink style={{ width: '14px', height: '14px' }} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="notification-close-footer-btn"
                    onClick={() => setSelectedNotification(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}

export default Notifications
