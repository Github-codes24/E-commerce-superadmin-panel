export const AUTH_ROUTES = {
  login: '/login',
  forgot: '/forgot-password',
  otp: '/verify-otp',
  reset: '/reset-password',
  success: '/reset-success',
}

export const AUTH_PATH_TO_PAGE = {
  [AUTH_ROUTES.login]: 'login',
  [AUTH_ROUTES.forgot]: 'forgot',
  [AUTH_ROUTES.otp]: 'otp',
  [AUTH_ROUTES.reset]: 'reset',
  [AUTH_ROUTES.success]: 'success',
}

export const ADMIN_ROUTES = {
  dashboard: '/dashboard',
  reports: '/reports',
  admins: '/admins',
  vendors: '/vendors',
  businessPlans: '/business-plans',
  customers: '/customers',
  products: '/products',
  categories: '/categories',
  brands: '/brands',
  orders: '/orders',
  permissions: '/permissions',
  offersCoupons: '/offers-coupons',
  homepageOffers: '/homepage-offers',
  banners: '/banners',
  couponBanners: '/coupon-banners',
  commissions: '/commissions',
  payments: '/payments',
  shoppingGuide: '/shopping-guide',
  notifications: '/notifications',
  profile: '/profile',
  changePassword: '/change-password',
}

export const UTILITY_ADMIN_PATHS = new Set([
  ADMIN_ROUTES.notifications,
  ADMIN_ROUTES.profile,
  ADMIN_ROUTES.changePassword,
])

export const TAB_TO_ROUTE = {
  Dashboard: ADMIN_ROUTES.dashboard,
  Reports: ADMIN_ROUTES.reports,
  'Admin Management': ADMIN_ROUTES.admins,
  'Admins Management': ADMIN_ROUTES.admins,
  'Vendor Management': ADMIN_ROUTES.vendors,
  'Vendors Management': ADMIN_ROUTES.vendors,
  'Vendor Business Plans': ADMIN_ROUTES.businessPlans,
  'Business Plans': ADMIN_ROUTES.businessPlans,
  'Customer Management': ADMIN_ROUTES.customers,
  'Customers Management': ADMIN_ROUTES.customers,
  'Product Management': ADMIN_ROUTES.products,
  'Products Management': ADMIN_ROUTES.products,
  'Category Management': ADMIN_ROUTES.categories,
  'Categories Management': ADMIN_ROUTES.categories,
  'Brand Management': ADMIN_ROUTES.brands,
  'Brands Management': ADMIN_ROUTES.brands,
  'Order Management': ADMIN_ROUTES.orders,
  'Orders Management': ADMIN_ROUTES.orders,
  'Permission Management': ADMIN_ROUTES.permissions,
  'Permissions Management': ADMIN_ROUTES.permissions,
  'Offers & Coupons': ADMIN_ROUTES.offersCoupons,
  'Homepage Offers': ADMIN_ROUTES.homepageOffers,
  'Banner Management': ADMIN_ROUTES.banners,
  'Coupon Banner Management': ADMIN_ROUTES.couponBanners,
  'Commission Management': ADMIN_ROUTES.commissions,
  'Payment Monitoring': ADMIN_ROUTES.payments,
  'Shopnow4u Shopping Guide': ADMIN_ROUTES.shoppingGuide,
  Notifications: ADMIN_ROUTES.notifications,
  Profile: ADMIN_ROUTES.profile,
  'Change Password': ADMIN_ROUTES.changePassword,
}

export const resolveAdminPath = (target) => {
  if (!target) return ADMIN_ROUTES.dashboard
  if (typeof target === 'string' && target.startsWith('/')) return target
  return TAB_TO_ROUTE[target] || ADMIN_ROUTES.dashboard
}
