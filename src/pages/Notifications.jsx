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
  RotateCw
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

function Notifications({ onBack }) {
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filter, setFilter] = useState('all') // 'all' | 'unread'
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
        return {
          id,
          title: n.title || n.subject || 'Notification',
          description: n.description || n.message || n.body || '',
          timestamp: n.createdAt || n.timestamp || n.time || '',
          category,
          icon: getCategoryIcon(category),
          unread: isUnread && !readIds.has(id)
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
          const id = `vendor-${v._id || v.id}`
          const approval = String(v.approvalStatus || v.status || '').toUpperCase()
          const store = v.storeName || v.businessName || v.name || 'Vendor'
          liveItems.push({
            id,
            title: approval === 'PENDING' ? 'New Vendor Verification Pending' : 'Vendor Account Update',
            description: `Vendor "${store}"${v.email ? ` (${v.email})` : ''} — approval status: ${approval || 'ACTIVE'}.`,
            timestamp: v.updatedAt || v.createdAt || v.joinedOn,
            category: 'Vendor',
            icon: Store,
            unread: !readIds.has(id)
          })
        })
      }

      if (ordersRes.status === 'fulfilled') {
        const orders = extractList(ordersRes.value, ['orders'])
        orders.slice(0, 5).forEach((o) => {
          const id = `order-${o._id || o.id}`
          const orderNum = o.orderNumber || o.orderId || `#${String(o._id || o.id || '').slice(-6).toUpperCase()}`
          const statusLabel = o.orderStatus || o.status || 'Pending'
          liveItems.push({
            id,
            title: `Order ${statusLabel}`,
            description: `Order ${orderNum} is currently marked as ${statusLabel}.`,
            timestamp: o.updatedAt || o.createdAt || o.orderDate,
            category: 'Orders',
            icon: RotateCcw,
            unread: !readIds.has(id)
          })
        })
      }

      if (customersRes.status === 'fulfilled') {
        const customers = extractList(customersRes.value, ['customers', 'users'])
        customers.slice(0, 3).forEach((c) => {
          const id = `customer-${c._id || c.id}`
          const name = c.fullName || c.name || 'Customer'
          liveItems.push({
            id,
            title: 'New Customer Registered',
            description: `Customer "${name}"${c.email ? ` (${c.email})` : ''} registered in the store.`,
            timestamp: c.createdAt || c.updatedAt,
            category: 'Customer',
            icon: UserPlus,
            unread: !readIds.has(id)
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
            const id = `stock-${p._id || p.id}`
            const stock = Number(p.stockQuantity ?? p.stock ?? p.quantity ?? 0)
            liveItems.push({
              id,
              title: stock === 0 ? 'Out of Stock Alert' : 'Low Stock Alert',
              description: `Product "${p.title || p.name || 'Product'}" has ${stock} unit(s) remaining.`,
              timestamp: p.updatedAt || p.createdAt,
              category: 'Inventory',
              icon: Package,
              unread: !readIds.has(id)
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

  const markAllAsRead = () => {
    const readIds = getReadIds()
    notifications.forEach((n) => readIds.add(String(n.id)))
    saveReadIds(readIds)
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
  }

  const toggleNotificationRead = (id) => {
    const strId = String(id)
    const readIds = getReadIds()
    setNotifications((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n
        const nextUnread = !n.unread
        if (nextUnread) readIds.delete(strId)
        else readIds.add(strId)
        saveReadIds(readIds)
        return { ...n, unread: nextUnread }
      })
    )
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
                className={`notification-card ${notification.unread ? 'unread' : 'read'}`}
                onClick={() => toggleNotificationRead(notification.id)}
                title="Click to toggle read/unread"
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
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

export default Notifications
