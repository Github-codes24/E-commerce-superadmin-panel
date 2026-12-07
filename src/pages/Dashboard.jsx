import React, { useState, useEffect } from 'react'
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
import { getDashboardStats, getAllAdmins, getAllCustomers, getAllProducts, getAllVendors, getAllOrders } from '../services/superAdminService'
import { resolveCustomerStatus } from './CustomersManagement'
import './Dashboard.css'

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
  'total-customers': 'Customers Management',
  'active-customers': 'Customers Management',
  'blocked-customers': 'Customers Management',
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
  const [statsData, setStatsData] = useState(null)
  const [productCounts, setProductCounts] = useState(() => {
    try {
      const stored = localStorage.getItem('product_counts_summary')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })
  const [adminCounts, setAdminCounts] = useState(() => {
    try {
      const stored = localStorage.getItem('admin_counts_summary')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })
  const [customerCounts, setCustomerCounts] = useState(() => {
    try {
      const stored = localStorage.getItem('customer_counts_summary')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  })
  const [vendorCounts, setVendorCounts] = useState(null)
  const [orderCounts, setOrderCounts] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchStats = async () => {
    try {
      setLoading(true)
      setError(null)
      try {
        const res = await getDashboardStats()
        if (res && res.success && res.data) {
          setStatsData(res.data)
        } else if (res && res.data) {
          setStatsData(res.data)
        }
      } catch (statsErr) {
        // A dashboard summary outage should not prevent independent product counts from loading.
        console.warn('Failed to load summary stats; continuing with live counts:', statsErr)
      }

      // Use the same order summary as Order Management so both screens display matching counts.
      try {
        const ordersRes = await getAllOrders({ page: 1, limit: 10 })
        if (ordersRes?.summary && typeof ordersRes.summary === 'object') {
          setOrderCounts(ordersRes.summary)
        }
      } catch (ordersErr) {
        console.warn('Failed to load order stats for dashboard:', ordersErr)
      }

      // Use the same vendor summary as Vendor Management so both screens display matching counts.
      try {
        const vendorsRes = await getAllVendors({ page: 1, limit: 10, search: '', accountStatus: '' })
        const summary = vendorsRes?.data?.summary
        if (summary) {
          setVendorCounts({
            total: summary.totalVendors,
            active: summary.activeVendors,
            inactive: summary.inactiveVendors
          })
        }
      } catch (vendorErr) {
        console.warn('Failed to load vendor stats for dashboard:', vendorErr)
      }

      // Also fetch live admin counts and respect persistent overrides
      try {
        const adminsRes = await getAllAdmins()
        const admins = Array.isArray(adminsRes?.data) ? adminsRes.data : (Array.isArray(adminsRes) ? adminsRes : [])
        if (admins.length > 0) {
          let overrides = {}
          try {
            overrides = JSON.parse(localStorage.getItem('admin_status_overrides') || '{}')
          } catch {}

          const total = admins.length
          let active = 0
          let inactive = 0

          admins.forEach((admin, idx) => {
            const rawId = admin.id || admin._id || admin.userId?._id || admin.userId?.id || `admin-${idx}`
            const userId = admin.userId?._id || admin.userId?.id

            let status = 'active'
            if (rawId && overrides[rawId]) {
              status = overrides[rawId]
            } else if (userId && overrides[userId]) {
              status = overrides[userId]
            } else if (admin.userId?.isActive !== undefined && admin.userId?.isActive !== null) {
              status = admin.userId.isActive ? 'active' : 'inactive'
            } else if (admin.isActive !== undefined && admin.isActive !== null) {
              status = admin.isActive ? 'active' : 'inactive'
            } else if (admin.userId?.userStatus) {
              status = admin.userId.userStatus.toString().toLowerCase() === 'inactive' ? 'inactive' : 'active'
            } else if (admin.status && admin.status.toString().toLowerCase() !== 'pending') {
              status = admin.status.toString().toLowerCase() === 'inactive' ? 'inactive' : 'active'
            }

            if (status === 'active') active++
            else inactive++
          })

          const counts = { total, active, inactive }
          setAdminCounts(counts)
          localStorage.setItem('admin_counts_summary', JSON.stringify(counts))
        }
      } catch (adminErr) {
        console.warn('Failed to load admin stats for dashboard:', adminErr)
      }

      // Also fetch live customer counts and respect persistent overrides
      try {
        const custRes = await getAllCustomers({ page: 1, limit: 100 })
        const customers = Array.isArray(custRes?.data) ? custRes.data : (Array.isArray(custRes?.customers) ? custRes.customers : (Array.isArray(custRes) ? custRes : []))
        if (customers.length > 0) {
          let overrides = {}
          try {
            overrides = JSON.parse(localStorage.getItem('zyvora_customer_status_overrides') || '{}')
          } catch {}

          let active = 0
          let blocked = 0

          customers.forEach((c) => {
            const status = resolveCustomerStatus(c, overrides)
            if (status === 'active') active++
            else blocked++
          })

          const counts = { total: customers.length, active, blocked }
          setCustomerCounts(counts)
          localStorage.setItem('customer_counts_summary', JSON.stringify(counts))
        }
      } catch (custErr) {
        console.warn('Failed to load customer stats for dashboard:', custErr)
      }

      // Fetch every page so dashboard counts are not limited to the API's default page size.
      try {
        const pageSize = 1000
        const extractProductList = (response) => {
          const candidates = [response?.data?.products, response?.products, response?.data, response]
          return candidates.find(Array.isArray) || []
        }
        const firstResponse = await getAllProducts({ page: 1, limit: pageSize })
        const productsData = extractProductList(firstResponse)
        const totalPages = Number(firstResponse?.pagination?.totalPages || firstResponse?.data?.pagination?.totalPages || 1)

        for (let page = 2; page <= Math.min(totalPages, 100); page += 1) {
          const pageResponse = await getAllProducts({ page, limit: pageSize })
          productsData.push(...extractProductList(pageResponse))
        }

        let custom = []
        try {
          custom = JSON.parse(localStorage.getItem('zyvora_custom_products') || '[]')
        } catch {}

        const mergedMap = new Map()
        custom.forEach((product, index) => {
          const key = String(product._id || product.id || product.sku || product.SKU || product.name || `custom-${index}`)
          mergedMap.set(key, product)
        })
        productsData.forEach((product, index) => {
          const key = String(product._id || product.id || product.sku || product.SKU || product.name || `product-${index}`)
          if (!mergedMap.has(key)) mergedMap.set(key, product)
        })

        const list = Array.from(mergedMap.values())
        let active = 0
        let inactive = 0
        let outOfStock = 0

        list.forEach(product => {
          const status = String(product.status || '').toLowerCase()
          const stockValue = product.stockQuantity ?? product.stock ?? product.quantity ?? product.inventory?.quantity
          const stock = stockValue === undefined || stockValue === null ? Number.NaN : Number(stockValue)
          if (status === 'out-of-stock' || status === 'outofstock' || stock === 0) {
            outOfStock++
          } else if (status === 'inactive' || product.isActive === false) {
            inactive++
          } else {
            active++
          }
        })

        const counts = { total: list.length, active, inactive, outOfStock }
        setProductCounts(counts)
        localStorage.setItem('product_counts_summary', JSON.stringify(counts))
      } catch (prodErr) {
        console.warn('Failed to load product stats for dashboard:', prodErr)
      }
    } catch (err) {
      console.error('Failed to fetch dashboard stats:', err)
      setError(err?.response?.data?.message || 'Failed to fetch live stats')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStats()
  }, [])

  const statSections = [
    {
      title: "Orders",
      items: [
        { 
          id: 'total-orders', 
          label: 'Total Orders', 
          value: orderCounts?.totalOrders !== undefined ? Number(orderCounts.totalOrders).toLocaleString() : '—',
          icon: ShoppingBag, 
          colorClass: 'plum' 
        },
        { 
          id: 'pending-orders', 
          label: 'Pending Orders', 
          value: orderCounts?.pendingOrders !== undefined ? Number(orderCounts.pendingOrders).toLocaleString() : '—',
          icon: Clock, 
          colorClass: 'plum' 
        },
        { 
          id: 'processing-orders', 
          label: 'Processing Orders', 
          value: orderCounts?.processingOrders !== undefined ? Number(orderCounts.processingOrders).toLocaleString() : '—',
          icon: Package, 
          colorClass: 'plum' 
        },
        { 
          id: 'delivered-orders', 
          label: 'Delivered Orders', 
          value: orderCounts?.deliveredOrders !== undefined ? Number(orderCounts.deliveredOrders).toLocaleString() : '—',
          icon: CheckCircle2, 
          colorClass: 'plum' 
        },
        { 
          id: 'cancelled-orders', 
          label: 'Cancelled Orders', 
          value: orderCounts?.cancelledOrders !== undefined ? Number(orderCounts.cancelledOrders).toLocaleString() : '—',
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
          value: productCounts?.total !== undefined ? Number(productCounts.total).toLocaleString() : (statsData?.totalProducts !== undefined ? Number(statsData.totalProducts).toLocaleString() : '500'), 
          icon: Package, 
          colorClass: 'plum',
          filterVal: 'all',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'active-products', 
          label: 'Active Products', 
          value: productCounts?.active !== undefined ? Number(productCounts.active).toLocaleString() : (statsData?.activeProducts !== undefined ? Number(statsData.activeProducts).toLocaleString() : '448'), 
          icon: CheckCircle2, 
          colorClass: 'plum',
          filterVal: 'active',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'inactive-products', 
          label: 'Inactive Products', 
          value: productCounts?.inactive !== undefined ? Number(productCounts.inactive).toLocaleString() : (statsData?.inactiveProducts !== undefined ? Number(statsData.inactiveProducts).toLocaleString() : '3'), 
          icon: Clock, 
          colorClass: 'plum',
          filterVal: 'inactive',
          targetPage: 'Product Management',
          clickable: true
        },
        { 
          id: 'outofstock-products', 
          label: 'Out Of Stock', 
          value: productCounts?.outOfStock !== undefined ? Number(productCounts.outOfStock).toLocaleString() : (statsData?.outOfStockProducts !== undefined ? Number(statsData.outOfStockProducts).toLocaleString() : '49'), 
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
          value: productCounts?.total !== undefined ? Number(productCounts.total).toLocaleString() : (statsData?.totalProducts !== undefined ? Number(statsData.totalProducts).toLocaleString() : '500'), 
          icon: Package, 
          colorClass: 'plum' 
        },
        { 
          id: 'low-stock', 
          label: 'Low Stock', 
          value: '18', 
          icon: Clock, 
          colorClass: 'plum' 
        },
        { 
          id: 'out-of-stock-inv', 
          label: 'Out of Stock', 
          value: productCounts?.outOfStock !== undefined ? Number(productCounts.outOfStock).toLocaleString() : (statsData?.outOfStockProducts !== undefined ? Number(statsData.outOfStockProducts).toLocaleString() : '49'), 
          icon: XCircle, 
          colorClass: 'plum' 
        },
        { 
          id: 'total-categories', 
          label: 'Total Categories', 
          value: '19', 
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
          value: customerCounts?.total !== undefined ? Number(customerCounts.total).toLocaleString() : (statsData?.totalCustomers !== undefined ? Number(statsData.totalCustomers).toLocaleString() : '30'), 
          icon: Users, 
          colorClass: 'plum',
          filterVal: 'all',
          clickable: true
        },
        { 
          id: 'active-customers', 
          label: 'Active Customers', 
          value: customerCounts?.active !== undefined ? Number(customerCounts.active).toLocaleString() : '16', 
          icon: UserCheck, 
          colorClass: 'plum',
          filterVal: 'active',
          clickable: true
        },
        { 
          id: 'blocked-customers', 
          label: 'Blocked Customers', 
          value: customerCounts?.blocked !== undefined ? Number(customerCounts.blocked).toLocaleString() : '14', 
          icon: ShieldAlert, 
          colorClass: 'plum',
          filterVal: 'blocked',
          clickable: true
        },
        { 
          id: 'total-vendors', 
          label: 'Total Vendors', 
          value: vendorCounts?.total !== undefined ? Number(vendorCounts.total).toLocaleString() : '—',
          icon: Store, 
          colorClass: 'plum' 
        },
        { id: 'active-vendors', label: 'Active Vendors', value: vendorCounts?.active !== undefined ? Number(vendorCounts.active).toLocaleString() : '—', icon: UserCheck, colorClass: 'plum' },
        { id: 'inactive-vendors', label: 'Inactive Vendors', value: vendorCounts?.inactive !== undefined ? Number(vendorCounts.inactive).toLocaleString() : '—', icon: UserMinus, colorClass: 'plum' },
        { 
          id: 'total-admins', 
          label: 'Total Admins', 
          value: adminCounts?.total !== undefined ? Number(adminCounts.total).toLocaleString() : (statsData?.totalAdmins !== undefined ? Number(statsData.totalAdmins).toLocaleString() : '32'), 
          icon: Users, 
          colorClass: 'plum' 
        },
        { 
          id: 'active-admins', 
          label: 'Active Admins', 
          value: adminCounts?.active !== undefined ? Number(adminCounts.active).toLocaleString() : '25', 
          icon: UserCheck, 
          colorClass: 'plum' 
        }
      ]
    },
    {
      title: "Offers & Coupons",
      items: [
        { id: 'total-offers', label: 'Total Offers', value: '8', icon: Tag, colorClass: 'plum' },
        { id: 'active-offers', label: 'Active Offers', value: '3', icon: CheckCircle2, colorClass: 'plum' },
        { id: 'total-coupons', label: 'Total Coupons', value: '8', icon: Ticket, colorClass: 'plum' },
        { id: 'active-coupons', label: 'Active Coupons', value: '3', icon: Clock, colorClass: 'plum' }
      ]
    },
    {
      title: "Reports & Payments",
      items: [
        { id: 'total-revenue', label: 'Total Revenue', value: '₹ 5,56,879', icon: TrendingUp, colorClass: 'plum' },
        { id: 'total-sales', label: 'Total Sales', value: '₹ 1,88,879', icon: FileText, colorClass: 'plum' },
        { id: 'total-payments', label: 'Total Payments', value: '120', icon: DollarSign, colorClass: 'plum' },
        { id: 'success-payments', label: 'Success Payments', value: '110', icon: CheckCircle2, colorClass: 'plum' },
        { id: 'refunded-payments', label: 'Refunded Payments', value: '10', icon: AlertTriangle, colorClass: 'plum' }
      ]
    }
  ]

  const recentOrders = [
    {
      id: '#ORD_001',
      customer: 'John Doe',
      time: '2h ago',
      amount: '₹ 12,000',
      status: 'delivered',
      statusLabel: 'Delivered',
      items: 'Winter Wool Jacket x 1, Casual Jeans x 1',
      payment: 'UPI / NetBanking',
      address: '74, Park Street, Kolkata, WB'
    },
    {
      id: '#ORD_002',
      customer: 'Jane Smith',
      time: '4h ago',
      amount: '₹ 45,000',
      status: 'out-of-delivery',
      statusLabel: 'Out Of Delivery',
      items: 'Vellore Silk Saree x 2, Gold Plated Bangles x 1',
      payment: 'Credit Card',
      address: 'Flat 402, Lotus Residency, Pune, MH'
    },
    {
      id: '#ORD_003',
      customer: 'Sumeer Raj',
      time: '6h ago',
      amount: '₹ 8,000',
      status: 'pending',
      statusLabel: 'Pending',
      items: 'Leather Belt x 1, Sports Shoes x 1',
      payment: 'Cash on Delivery',
      address: 'H.No 12-B, Sector 15, Noida, UP'
    },
  ]

  const recentActivities = [
    {
      id: 1,
      title: 'New Vendor Verification Pending',
      timestamp: 'Jan 15, 2026 11:23 PM',
    },
    {
      id: 2,
      title: 'Admin Logged In',
      timestamp: 'Feb 15, 2026 12:40 AM',
    },
    {
      id: 3,
      title: 'Order Delivered',
      timestamp: 'Mar 26, 2026 03:15 PM',
    },
    {
      id: 4,
      title: 'New Customer Logged in',
      timestamp: 'Apr 02, 2026 09:12 AM',
    }
  ]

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
            {recentOrders.map((order) => (
              <div 
                key={order.id} 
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
            ))}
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
            {recentActivities.map((act) => (
              <div key={act.id} className="activity-item">
                <div className="activity-title">{act.title}</div>
                <div className="activity-timestamp">{act.timestamp}</div>
              </div>
            ))}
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
                onClick={() => {
                  alert(`Processing order ${selectedOrder.id}...`)
                  setSelectedOrder(null)
                }}
              >
                Accept Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard
