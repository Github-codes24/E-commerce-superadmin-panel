import React, { useState, useEffect, useRef } from 'react'
import { Routes, Route, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutGrid,
  BarChart3,
  UserCheck,
  Store,
  Users,
  Package,
  Layers,
  ClipboardList,
  Key,
  Percent,
  Image,
  Megaphone,
  Coins,
  CreditCard,
  Search,
  Bell,
  LogOut,
  Menu,
  UserRound,
  LockKeyhole,
  BookOpen,
  Briefcase,
  X
} from 'lucide-react'
import './admin.css'
import Dashboard from './Dashboard'
import Notifications from './Notifications'
import Profile from './Profile'
import ChangePassword from './ChangePassword'
import Reports from './Reports'
import AdminsManagement from './AdminsManagement'
import VendorsManagement from './VendorsManagement'
import BusinessPlansManagement from './BusinessPlansManagement'
import CustomersManagement from './CustomersManagement'
import ProductManagement from './ProductManagement'
import CategoryManagement from './CategoryManagement'
import BrandManagement from './BrandManagement'
import OrdersManagement from './OrdersManagement'
import PermissionsManagement from './PermissionsManagement'
import OffersCoupons from './OffersCoupons'
import HomepageOffersManagement from './HomepageOffersManagement'
import BannerManagement from './BannerManagement'
import CouponBannerManagement from './CouponBannerManagement'
import CommissionManagement from './CommissionManagement'
import PaymentMonitoring from './PaymentMonitoring'
import ShopnowShoppingGuide from './ShopnowShoppingGuide'
import logoImg from '../assets/Updated logo.png'
import logoIcon from '../assets/Updated logo icon.png'
import { ADMIN_ROUTES, UTILITY_ADMIN_PATHS, resolveAdminPath } from '../routes/routeConfig'
import { getSuperAdminProfile } from '../services/superAdminService'

const normalizeProfilePayload = (raw = {}, fallback = {}) => ({
  ...fallback,
  ...raw,
  name: raw.name || raw.fullName || fallback.name || 'Super Admin',
  role: raw.role || fallback.role || 'Super Admin',
  phone: raw.phone || raw.mobile || fallback.phone || '',
  email: raw.email || fallback.email || '',
  avatar: raw.avatar || raw.profileImage || fallback.avatar || ''
})

function AdminLayout({ onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const lastNonUtilityPathRef = useRef(ADMIN_ROUTES.dashboard)
  const [showProfileDropdown, setShowProfileDropdown] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false)
  const [showLogoutConfirmModal, setShowLogoutConfirmModal] = useState(false)

  const [profileData, setProfileData] = useState(() => {
    try {
      const savedProfile = localStorage.getItem('profileData')
      const savedUser = localStorage.getItem('adminUser')
      const parsed = savedProfile ? JSON.parse(savedProfile) : (savedUser ? JSON.parse(savedUser) : {})
      return normalizeProfilePayload(parsed, {
        name: 'Super Admin',
        role: 'Super Admin',
        phone: '',
        email: '',
        avatar: ''
      })
    } catch {
      return {
        name: 'Super Admin',
        role: 'Super Admin',
        phone: '',
        email: '',
        avatar: ''
      }
    }
  })

  // Fetch live profile from API on mount and sync across storage events
  useEffect(() => {
    let mounted = true
    const loadServerProfile = async () => {
      try {
        const res = await getSuperAdminProfile()
        const raw = res?.data?.admin || res?.data?.profile || res?.data?.user || res?.data || res?.admin || res?.profile || res
        if (mounted && raw && typeof raw === 'object' && (raw.name || raw.fullName || raw.email)) {
          setProfileData(prev => normalizeProfilePayload(raw, prev))
        }
      } catch (err) {
        console.warn('Could not fetch live admin profile:', err?.message || err)
      }
    }
    loadServerProfile()

    const handleProfileSync = () => {
      try {
        const savedProfile = localStorage.getItem('profileData')
        const savedUser = localStorage.getItem('adminUser')
        const raw = savedProfile ? JSON.parse(savedProfile) : (savedUser ? JSON.parse(savedUser) : null)
        if (raw && typeof raw === 'object') {
          setProfileData(prev => normalizeProfilePayload(raw, prev))
        }
      } catch (err) {
        console.warn('Could not sync admin profile from storage:', err)
      }
    }
    window.addEventListener('profile:updated', handleProfileSync)
    window.addEventListener('storage', handleProfileSync)
    return () => {
      mounted = false
      window.removeEventListener('profile:updated', handleProfileSync)
      window.removeEventListener('storage', handleProfileSync)
    }
  }, [])

  React.useEffect(() => {
    localStorage.setItem('profileData', JSON.stringify(profileData))
  }, [profileData])

  React.useEffect(() => {
    document.body.removeAttribute('data-theme')
    localStorage.removeItem('theme')
  }, [])

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const pageContainerRef = useRef(null)

  const menuItems = [
    { name: 'Dashboard', path: ADMIN_ROUTES.dashboard, icon: LayoutGrid },
    { name: 'Reports', path: ADMIN_ROUTES.reports, icon: BarChart3 },
    { name: 'Admin Management', path: ADMIN_ROUTES.admins, icon: UserCheck },
    { name: 'Vendor Management', path: ADMIN_ROUTES.vendors, icon: Store },
    { name: 'Vendor Business Plans', path: ADMIN_ROUTES.businessPlans, icon: Briefcase },
    { name: 'Customer Management', path: ADMIN_ROUTES.customers, icon: Users },
    { name: 'Product Management', path: ADMIN_ROUTES.products, icon: Package },
    { name: 'Category Management', path: ADMIN_ROUTES.categories, icon: Layers },
    { name: 'Brand Management', path: ADMIN_ROUTES.brands, icon: Store },
    { name: 'Order Management', path: ADMIN_ROUTES.orders, icon: ClipboardList },
    { name: 'Permission Management', path: ADMIN_ROUTES.permissions, icon: Key },
    { name: 'Offers & Coupons', path: ADMIN_ROUTES.offersCoupons, icon: Percent },
    { name: 'Homepage Offers', path: ADMIN_ROUTES.homepageOffers, icon: Percent },
    { name: 'Banner Management', path: ADMIN_ROUTES.banners, icon: Image },
    { name: 'Coupon Banner Management', path: ADMIN_ROUTES.couponBanners, icon: Megaphone },
    { name: 'Commission Management', path: ADMIN_ROUTES.commissions, icon: Coins },
    { name: 'Payment Monitoring', path: ADMIN_ROUTES.payments, icon: CreditCard },
    { name: 'Shopnow4u Shopping Guide', path: ADMIN_ROUTES.shoppingGuide, icon: BookOpen }
  ]

  useEffect(() => {
    if (pageContainerRef.current) {
      pageContainerRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
  }, [location.pathname])

  useEffect(() => {
    const isKnownRoute = Object.values(ADMIN_ROUTES).includes(location.pathname)
    if (isKnownRoute && !UTILITY_ADMIN_PATHS.has(location.pathname)) {
      lastNonUtilityPathRef.current = location.pathname
    }
  }, [location.pathname])

  const handleTabClick = (target) => {
    const targetPath = resolveAdminPath(target)
    if (targetPath !== location.pathname) {
      navigate(targetPath)
    }
    setShowProfileDropdown(false)
  }

  const handleBackFromUtility = () => {
    const fallbackPath = lastNonUtilityPathRef.current
    navigate(
      fallbackPath && !UTILITY_ADMIN_PATHS.has(fallbackPath)
        ? fallbackPath
        : ADMIN_ROUTES.dashboard
    )
  }

  return (
    <div className="admin-container">
      {/* Left Sidebar */}
      <aside className={`sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-logo-container">
          <img src={isSidebarCollapsed ? logoIcon : logoImg} alt="Logo" className="sidebar-logo-image" />
        </div>
        <ul className="sidebar-menu">
          {menuItems.map((item) => {
            const IconComponent = item.icon
            return (
              <li key={item.name} style={{ listStyle: 'none' }}>
                <NavLink
                  to={item.path}
                  className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`}
                  style={{ textDecoration: 'none' }}
                  onClick={() => setShowProfileDropdown(false)}
                  title={isSidebarCollapsed ? item.name : undefined}
                >
                  <IconComponent className="sidebar-item-icon" />
                  {!isSidebarCollapsed && <span className="sidebar-item-text">{item.name}</span>}
                </NavLink>
              </li>
            )
          })}
        </ul>

        {/* Bottom Sidebar Logout Button */}
        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={() => setShowLogoutConfirmModal(true)}
            title={isSidebarCollapsed ? "Logout" : undefined}
          >
            <LogOut className="sidebar-item-icon" />
            {!isSidebarCollapsed && <span className="sidebar-item-text">Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Panel Viewport */}
      <div className="admin-workspace">
        {/* Header Row */}
        <header className="top-header">
          <div className="header-title-section" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              className="sidebar-toggle-btn"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              aria-label="Toggle Sidebar"
            >
              <Menu size={22} />
            </button>
            <h2>Welcome {profileData.name || profileData.role || 'Super Admin'}</h2>
          </div>

          <div className="header-search-section">
            <div className="search-input-wrapper">
              <Search
                className="search-icon-header"
                onClick={() => {
                  if (searchQuery.trim()) handleTabClick('Order Management')
                }}
                style={{ cursor: 'pointer' }}
              />
              <input
                type="text"
                placeholder="Search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    handleTabClick('Order Management')
                  }
                }}
              />
            </div>
          </div>

          <div className="header-actions">
            {/* Profile Avatar / Name */}
            <div style={{ position: 'relative' }}>
              <button
                className="profile-trigger"
                onClick={() => setShowProfileDropdown(!showProfileDropdown)}
              >
                <img
                  src={profileData.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=256&h=256'}
                  alt={profileData.name}
                  className="profile-avatar"
                  onError={(e) => {
                    e.target.src = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=256&h=256'
                  }}
                />
                <div className="profile-info">
                  <span className="profile-name">{profileData.name}</span>
                  <span className="profile-role">{profileData.role}</span>
                </div>
              </button>

              {showProfileDropdown && (
                <div className="logout-dropdown">
                  <button
                    className="dropdown-item profile-info-item"
                    onClick={() => {
                      handleTabClick('Profile');
                      setShowProfileDropdown(false);
                    }}
                  >
                    <UserRound style={{ width: '18px', height: '18px' }} />
                    Profile Information
                  </button>
                  <button
                    className="dropdown-item change-pass-item"
                    onClick={() => {
                      setShowChangePasswordModal(true);
                      setShowProfileDropdown(false);
                    }}
                  >
                    <LockKeyhole style={{ width: '18px', height: '18px' }} />
                    Change Password
                  </button>
                  <button
                    className="dropdown-item logout-item"
                    onClick={() => {
                      setShowLogoutConfirmModal(true);
                      setShowProfileDropdown(false);
                    }}
                  >
                    <LogOut style={{ width: '18px', height: '18px' }} />
                    Logout
                  </button>
                </div>
              )}
            </div>



            {/* Notification Bell */}
            <button
              className="notification-bell-btn"
              aria-label="View notifications"
              onClick={() => handleTabClick('Notifications')}
            >
              <Bell className="bell-icon" />
              <span className="bell-dot" />
            </button>
          </div>
        </header>

        {/* Page Content Rendering Area */}
        <main className="page-container" ref={pageContainerRef}>
          <Routes>
            <Route index element={<Navigate to={ADMIN_ROUTES.dashboard} replace />} />
            <Route
              path="dashboard"
              element={
                <Dashboard
                  onViewAllOrders={() => handleTabClick('Order Management')}
                  onNavigate={handleTabClick}
                />
              }
            />
            <Route path="reports" element={<Reports />} />
            <Route path="admins" element={<AdminsManagement />} />
            <Route path="admin-management" element={<Navigate to={ADMIN_ROUTES.admins} replace />} />
            <Route
              path="vendors"
              element={
                <VendorsManagement
                  onNavigateToPlans={() => handleTabClick('Vendor Business Plans')}
                />
              }
            />
            <Route path="vendor-management" element={<Navigate to={ADMIN_ROUTES.vendors} replace />} />
            <Route
              path="business-plans"
              element={<BusinessPlansManagement onNavigate={handleTabClick} />}
            />
            <Route path="vendor-business-plans" element={<Navigate to={ADMIN_ROUTES.businessPlans} replace />} />
            <Route path="customers" element={<CustomersManagement />} />
            <Route path="customer-management" element={<Navigate to={ADMIN_ROUTES.customers} replace />} />
            <Route path="products" element={<ProductManagement />} />
            <Route path="product-management" element={<Navigate to={ADMIN_ROUTES.products} replace />} />
            <Route path="categories" element={<CategoryManagement />} />
            <Route path="category-management" element={<Navigate to={ADMIN_ROUTES.categories} replace />} />
            <Route path="brands" element={<BrandManagement />} />
            <Route path="orders" element={<OrdersManagement initialSearchQuery={searchQuery} />} />
            <Route path="order-management" element={<Navigate to={ADMIN_ROUTES.orders} replace />} />
            <Route path="permissions" element={<PermissionsManagement />} />
            <Route path="permission-management" element={<Navigate to={ADMIN_ROUTES.permissions} replace />} />
            <Route path="offers-coupons" element={<OffersCoupons />} />
            <Route path="homepage-offers" element={<HomepageOffersManagement />} />
            <Route path="banners" element={<BannerManagement />} />
            <Route path="banner-management" element={<Navigate to={ADMIN_ROUTES.banners} replace />} />
            <Route path="coupon-banners" element={<CouponBannerManagement />} />
            <Route path="coupon-banner-management" element={<Navigate to={ADMIN_ROUTES.couponBanners} replace />} />
            <Route path="commissions" element={<CommissionManagement />} />
            <Route path="commission-management" element={<Navigate to={ADMIN_ROUTES.commissions} replace />} />
            <Route path="payments" element={<PaymentMonitoring />} />
            <Route path="payment-monitoring" element={<Navigate to={ADMIN_ROUTES.payments} replace />} />
            <Route path="shopping-guide" element={<ShopnowShoppingGuide />} />
            <Route path="notifications" element={<Notifications onBack={handleBackFromUtility} />} />
            <Route
              path="profile"
              element={
                <Profile
                  profileData={profileData}
                  setProfileData={setProfileData}
                  onChangePassword={() => setShowChangePasswordModal(true)}
                  onBack={handleBackFromUtility}
                />
              }
            />
            <Route
              path="change-password"
              element={
                <ChangePassword
                  isModal={false}
                  profileData={profileData}
                  setProfileData={setProfileData}
                  onLogout={onLogout}
                  onBack={handleBackFromUtility}
                />
              }
            />
            <Route
              path="*"
              element={
                <div className="empty-tab-view">
                  <div className="empty-tab-icon">
                    <LayoutGrid />
                  </div>
                  <h2>Page Not Found</h2>
                  <p>The requested route could not be found.</p>
                  <button
                    className="edit-profile-btn"
                    onClick={() => navigate(ADMIN_ROUTES.dashboard, { replace: true })}
                  >
                    Go to Dashboard
                  </button>
                </div>
              }
            />
          </Routes>
        </main>
      </div>

      {/* Change Password Overlay */}
      {showChangePasswordModal && (
        <ChangePassword
          isModal={true}
          onClose={() => setShowChangePasswordModal(false)}
          profileData={profileData}
          setProfileData={setProfileData}
          onLogout={onLogout}
        />
      )}

      {/* Logout Overlay */}
      {showLogoutConfirmModal && (
        <div className="modal-overlay" onClick={() => setShowLogoutConfirmModal(false)}>
          <div className="modal-card logout-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="logout-modal-close"
              onClick={() => setShowLogoutConfirmModal(false)}
              aria-label="Close"
            >
              <X size={18} />
            </button>

            <h3 className="modal-title">Logout</h3>

            <p className="modal-text">
              Are you sure you want to <span className="text-danger">Logout</span> ?
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="logout-btn-cancel"
                onClick={() => setShowLogoutConfirmModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="logout-btn-confirm"
                onClick={() => {
                  setShowLogoutConfirmModal(false);
                  onLogout();
                }}
              >
                Yes, Sure
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminLayout
