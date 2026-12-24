import React, { useState, useRef, useEffect, useCallback } from 'react'
import { Users, UserCheck, UserMinus, Search, MoreVertical, Plus, ArrowLeft, Upload, X, Edit, Trash2, RotateCw, Key, CheckCircle, CheckCircle2, XCircle, Clock, Shield, CheckSquare, Square } from 'lucide-react'
import { CheckboxColumnHeader, CheckboxColumnCell, RecordListControls } from '../components/RecordListControls'
import { registerAdmin, createSuperAdmin, getAllAdmins, getAdminById, updateAdmin, updateAdminStatus, approveAdmin, rejectAdmin, deleteAdmin, assignPermissions, getAllPermissions, getPermissionsByAdminId, updatePermissions, deletePermissions, checkModulePermission } from '../services/superAdminService'
import { uploadFileToS3 } from '../services/s3Service'
import './AdminsManagement.css'

const PERMISSION_MODULES = [
  { key: 'VENDOR_MANAGEMENT', label: 'Vendor Management', actions: ['VIEW', 'ADD', 'EDIT', 'DELETE'] },
  { key: 'PRODUCT_MANAGEMENT', label: 'Product Management', actions: ['VIEW', 'ADD', 'EDIT', 'DELETE'] },
  { key: 'CUSTOMER_MANAGEMENT', label: 'Customer Management', actions: ['VIEW', 'ADD', 'EDIT', 'DELETE'] },
  { key: 'ORDER_MANAGEMENT', label: 'Order Management', actions: ['VIEW', 'EDIT', 'CANCEL_ORDER', 'CHANGE_ORDER_STATUS'] }
]

export const STATUS_OVERRIDES_KEY = 'admin_status_overrides'
export const ADMIN_COUNTS_KEY = 'admin_counts_summary'
export const CACHED_ADMINS_KEY = 'cached_admins_list'
export const ADMIN_IMAGES_KEY = 'admin_profile_images'

export const getStoredImageOverrides = () => {
  try {
    const raw = localStorage.getItem(ADMIN_IMAGES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const extractIdKey = (val) => {
  if (!val) return ''
  if (typeof val === 'object') return String(val._id || val.id || '')
  return String(val)
}

export const saveImageOverride = (adminId, userId, image) => {
  if (image === undefined || image === null) return
  try {
    const images = getStoredImageOverrides()
    const cleanImg = typeof image === 'string' ? image.trim() : image
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) images[aKey] = cleanImg
    if (uKey) images[uKey] = cleanImg
    localStorage.setItem(ADMIN_IMAGES_KEY, JSON.stringify(images))
  } catch (e) {
    console.warn('Failed to save image override to localStorage', e)
  }
}

export const removeImageOverride = (adminId, userId) => {
  try {
    const images = getStoredImageOverrides()
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) images[aKey] = '__REMOVED__'
    if (uKey) images[uKey] = '__REMOVED__'
    localStorage.setItem(ADMIN_IMAGES_KEY, JSON.stringify(images))
  } catch (e) {
    console.warn('Failed to remove image override from localStorage', e)
  }
}

const AVATAR_PALETTES = [
  { bg: '#e0f2fe', color: '#0284c7', border: '#bae6fd' },
  { bg: '#f3e8ff', color: '#9333ea', border: '#e9d5ff' },
  { bg: '#dcfce7', color: '#16a34a', border: '#bbf7d0' },
  { bg: '#fef3c7', color: '#d97706', border: '#fde68a' },
  { bg: '#ffe4e6', color: '#e11d48', border: '#fecdd3' },
  { bg: '#e0e7ff', color: '#4f46e5', border: '#c7d2fe' },
  { bg: '#ccfbf1', color: '#0d9488', border: '#99f6e4' },
  { bg: '#ffedd5', color: '#ea580c', border: '#fed7aa' }
]

const getAdminAvatarPalette = (name = '') => {
  const str = String(name || '').trim()
  if (!str) return AVATAR_PALETTES[0]
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash)
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length]
}

const extractImageString = (val) => {
  if (!val) return ''
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'object') return String(val.url || val.secure_url || val.imageUrl || val.path || '').trim()
  return ''
}

export const normalizeAdminAvatarUrl = (rawUrl) => {
  const clean = extractImageString(rawUrl)
  if (!clean || clean === '__REMOVED__' || clean.toUpperCase() === 'N/A' || clean.toUpperCase() === 'NULL' || clean === 'undefined') {
    return ''
  }
  if (/^(https?:|data:|blob:)/i.test(clean)) {
    return clean
  }
  if (clean.startsWith('//')) {
    return `https:${clean}`
  }
  if (clean.startsWith('/uploads/') || clean.startsWith('uploads/')) {
    const apiBase = (import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api').replace(/\/api\/?$/, '')
    return `${apiBase}${clean.startsWith('/') ? clean : `/${clean}`}`
  }
  if (/^(admins|profiles|avatars|users|products|uploads)\//i.test(clean)) {
    return `https://s3-noi.aces3.ai/ecommerce/${clean}`
  }
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'https://e-commerce-backend-1-we80.onrender.com/api').replace(/\/api\/?$/, '')
  return `${apiBase}${clean.startsWith('/') ? clean : `/${clean}`}`
}

export const resolveAdminImage = (admin, imageOverrides = null) => {
  const overrides = imageOverrides || getStoredImageOverrides()
  const adminId = admin?.id || admin?._id || admin?.userId?._id || admin?.userId?.id
  const userId = admin?.userId?._id || admin?.userId?.id || (typeof admin?.userId === 'string' ? admin.userId : '')

  // 1. Explicitly removed by user in Super Admin panel
  if ((adminId && overrides[adminId] === '__REMOVED__') || (userId && overrides[userId] === '__REMOVED__')) {
    return ''
  }

  // 2. Live API image fields across top-level and nested user objects
  const candidates = [
    admin?.profileImage,
    admin?.image,
    admin?.avatar,
    admin?.profilePicture,
    admin?.photo,
    admin?.userId?.profileImage,
    admin?.userId?.image,
    admin?.userId?.avatar,
    admin?.user?.profileImage,
    admin?.user?.image,
    admin?.user?.avatar,
  ]
  for (const cand of candidates) {
    const normalized = normalizeAdminAvatarUrl(cand)
    if (normalized) return normalized
  }

  // 3. Persistent local image override fallback
  if (adminId && overrides[adminId] && overrides[adminId] !== '__REMOVED__') {
    return normalizeAdminAvatarUrl(overrides[adminId])
  }
  if (userId && overrides[userId] && overrides[userId] !== '__REMOVED__') {
    return normalizeAdminAvatarUrl(overrides[userId])
  }

  return ''
}

const AdminAvatar = ({ admin, size = 'table', className = '' }) => {
  const [imgError, setImgError] = useState(false)
  const displayName = admin?.fullName || admin?.name || admin?.email || 'Admin'
  const avatarSrc = resolveAdminImage(admin)

  useEffect(() => {
    setImgError(false)
  }, [avatarSrc])

  const sizePx = size === 'profile' ? 72 : 32
  const fontSize = size === 'profile' ? '26px' : '13px'
  const initial = String(displayName).trim().charAt(0).toUpperCase() || 'A'
  const palette = getAdminAvatarPalette(displayName)

  if (!avatarSrc || imgError) {
    return (
      <div
        className={`admin-avatar-placeholder ${size === 'profile' ? 'admin-profile-avatar' : 'table-admin-avatar'} ${className}`}
        style={{
          width: `${sizePx}px`,
          height: `${sizePx}px`,
          minWidth: `${sizePx}px`,
          minHeight: `${sizePx}px`,
          borderRadius: '50%',
          backgroundColor: palette.bg,
          color: palette.color,
          border: `1px solid ${palette.border}`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: '700',
          fontSize,
          flexShrink: 0,
          userSelect: 'none',
        }}
        title={displayName}
      >
        {initial}
      </div>
    )
  }

  return (
    <img
      src={avatarSrc}
      alt={displayName}
      className={`${size === 'profile' ? 'admin-profile-avatar' : 'table-admin-avatar'} ${className}`}
      style={{ flexShrink: 0 }}
      onError={() => setImgError(true)}
    />
  )
}

export const getStoredStatusOverrides = () => {
  try {
    const raw = localStorage.getItem(STATUS_OVERRIDES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export const saveStatusOverride = (adminId, userId, status) => {
  try {
    const overrides = getStoredStatusOverrides()
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) overrides[aKey] = status
    if (uKey) overrides[uKey] = status
    localStorage.setItem(STATUS_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch (e) {
    console.warn('Failed to save status override to localStorage', e)
  }
}

export const removeStatusOverride = (adminId, userId) => {
  try {
    const overrides = getStoredStatusOverrides()
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) delete overrides[aKey]
    if (uKey) delete overrides[uKey]
    localStorage.setItem(STATUS_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch (e) {
    console.warn('Failed to remove status override from localStorage', e)
  }
}

export const resolveAdminStatus = (admin, overrides = null) => {
  if (!admin) return 'active'

  // 1. Check userId.isActive (boolean) - live API field
  if (admin.userId?.isActive !== undefined && admin.userId?.isActive !== null) {
    return admin.userId.isActive ? 'active' : 'inactive'
  }

  // 2. Check admin.isActive (boolean)
  if (admin.isActive !== undefined && admin.isActive !== null) {
    return admin.isActive ? 'active' : 'inactive'
  }

  // 3. Check userStatus string
  const uStatus = admin.userId?.userStatus || admin.userStatus
  if (uStatus) {
    const s = uStatus.toString().toLowerCase()
    if (s === 'inactive' || s === 'deactivated' || s === 'disabled' || s === 'blocked') return 'inactive'
    if (s === 'active') return 'active'
  }

  // 4. Check status / apiStatus string
  const statusStr = admin.status || admin.apiStatus || admin.userId?.status
  if (statusStr) {
    const s = statusStr.toString().toLowerCase()
    if (s === 'inactive' || s === 'deactivated' || s === 'disabled' || s === 'blocked') return 'inactive'
    if (s === 'active') return 'active'
  }

  const activeOverrides = overrides || getStoredStatusOverrides()
  const adminId = admin.id || admin._id || admin.userId?._id || admin.userId?.id
  const userId = admin.userId?._id || admin.userId?.id
  if (adminId && activeOverrides[adminId]) return activeOverrides[adminId]
  if (userId && activeOverrides[userId]) return activeOverrides[userId]

  return 'active'
}

export const ADMIN_APPROVAL_OVERRIDES_KEY = 'admin_approval_overrides'

export const getStoredAdminApprovalOverrides = () => {
  try {
    const raw = localStorage.getItem(ADMIN_APPROVAL_OVERRIDES_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export const saveAdminApprovalOverride = (adminId, userId, approval) => {
  try {
    const overrides = getStoredAdminApprovalOverrides()
    const cleanApproval = String(approval || 'pending').toLowerCase()
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) overrides[aKey] = cleanApproval
    if (uKey) overrides[uKey] = cleanApproval
    localStorage.setItem(ADMIN_APPROVAL_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch (e) {
    console.warn('Failed to save approval override to localStorage', e)
  }
}

export const removeAdminApprovalOverride = (adminId, userId) => {
  try {
    const overrides = getStoredAdminApprovalOverrides()
    const aKey = extractIdKey(adminId)
    const uKey = extractIdKey(userId)
    if (aKey) delete overrides[aKey]
    if (uKey) delete overrides[uKey]
    localStorage.setItem(ADMIN_APPROVAL_OVERRIDES_KEY, JSON.stringify(overrides))
  } catch (e) {
    console.warn('Failed to remove approval override from localStorage', e)
  }
}

export const resolveAdminApproval = (admin, overrides = null) => {
  if (!admin) return 'pending'
  const activeOverrides = overrides || getStoredAdminApprovalOverrides()
  const adminId = admin.id || admin._id || admin.userId?._id || admin.userId?.id
  const userId = admin.userId?._id || admin.userId?.id

  // 1. Check local persistent overrides first
  if (adminId && activeOverrides[adminId]) return activeOverrides[adminId]
  if (userId && activeOverrides[userId]) return activeOverrides[userId]

  // 2. Super Admin is always approved
  const role = (admin.role || admin.userId?.role || '').toString().toUpperCase()
  if (role === 'SUPER_ADMIN' || role === 'SUPERADMIN' || role === 'SUPER ADMIN' || admin.isSuperAdmin) {
    return 'approved'
  }

  // 3. Check explicit rejection reason or status
  if (admin.adminRejectionReason || admin.userId?.adminRejectionReason || admin.rejectionReason) {
    return 'rejected'
  }

  // 4. Check explicit approval timestamp
  if (admin.adminApprovedAt || admin.userId?.adminApprovedAt || admin.approvedAt) {
    return 'approved'
  }

  // 5. Check adminApprovalStatus string (from /api/superadmin/admins/register response or schema)
  const approvalField = admin.adminApprovalStatus || admin.userId?.adminApprovalStatus || admin.approvalStatus || admin.userId?.approvalStatus || admin.approval
  if (approvalField) {
    const s = approvalField.toString().toLowerCase().trim()
    if (s === 'pending') return 'pending'
    if (s === 'rejected' || s === 'reject') return 'rejected'
    if (s === 'approved' || s === 'approve') return 'approved'
  }

  // 6. Check isApproved boolean
  if (admin.isApproved !== undefined && admin.isApproved !== null) {
    return admin.isApproved ? 'approved' : 'pending'
  }
  if (admin.userId?.isApproved !== undefined && admin.userId?.isApproved !== null) {
    return admin.userId.isApproved ? 'approved' : 'pending'
  }

  // 7. By default, newly registered admins or any admin without explicit approved status must be PENDING
  return 'pending'
}

function AdminsManagement() {
  const [adminsList, setAdminsList] = useState([])
  const [summary, setSummary] = useState({
    totalAdmins: 0,
    activeAdmins: 0,
    inactiveAdmins: 0,
    pendingApproval: 0
  })
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState(null)
  const [editLoading, setEditLoading] = useState(false)
  const [editError, setEditError] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false)
  const [bulkDeleteError, setBulkDeleteError] = useState('')

  // Approval filter and action loading states
  const [approvalFilter, setApprovalFilter] = useState('all')
  const [approvingAdminId, setApprovingAdminId] = useState(null)
  const [rejectingAdminId, setRejectingAdminId] = useState(null)
  const requestIdRef = useRef(0)
  const viewRequestIdRef = useRef(0)

  // Status Change Confirmation Modal state
  const [statusConfirmAdmin, setStatusConfirmAdmin] = useState(null)
  const [statusToggleLoading, setStatusToggleLoading] = useState(false)
  const [statusToggleError, setStatusToggleError] = useState('')

  // Assign Permissions Modal state
  const [permissionAdmin, setPermissionAdmin] = useState(null)
  const [adminPermissions, setAdminPermissions] = useState({})
  const [permissionLoading, setPermissionLoading] = useState(false)
  const [permissionError, setPermissionError] = useState('')
  const [permissionSuccessMsg, setPermissionSuccessMsg] = useState('')
  const [activities, setActivities] = useState([])
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [selectedIds, setSelectedIds] = useState(new Set())

  // Fetch the current page and filters from the Admin Management API.
  const fetchAdmins = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      setLoading(true)
      setFetchError(null)

      const response = await getAllAdmins({
        page: currentPage,
        limit: itemsPerPage,
        search: searchQuery,
        approvalStatus: approvalFilter === 'all' ? '' : approvalFilter.toUpperCase(),
        status: statusFilter === 'all' ? '' : statusFilter.toUpperCase()
      })

      if (
        !Array.isArray(response?.data) ||
        !response.summary ||
        !Array.isArray(response.recentActivities) ||
        !response.pagination
      ) {
        throw new Error('The Admin Management API returned an unexpected response.')
      }

      if (requestId !== requestIdRef.current) return

        setAdminsList(response.data.map(admin => {
          const resolvedImg = resolveAdminImage(admin)
          return {
            ...admin,
            id: admin.id || admin._id,
            name: admin.fullName || admin.name || 'Admin',
            fullName: admin.fullName || admin.name || 'Admin',
            phone: admin.mobile || admin.phone,
            joinedDate: admin.joinedOn,
            image: resolvedImg,
            profileImage: resolvedImg,
            apiStatus: admin.status,
            status: String(admin.status || '').toLowerCase(),
            approval: String(admin.approvalStatus || '').toLowerCase()
          }
        }))
      setSummary(response.summary)
      setActivities(response.recentActivities)
      setPagination(response.pagination)
    } catch (err) {
      if (requestId !== requestIdRef.current) return
      console.error('Failed to fetch admins:', err)
      setFetchError(err?.response?.data?.message || err?.message || 'Failed to fetch admins')
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [approvalFilter, currentPage, itemsPerPage, searchQuery, statusFilter])

  // Fetch Single Admin By ID
  const handleViewAdmin = async (admin) => {
    const viewReqId = ++viewRequestIdRef.current
    setViewedAdmin(admin)
    setProfileLoading(true)
    setProfileError(null)

    const adminId = admin.id || admin._id
    if (!adminId) {
      setProfileLoading(false)
      return
    }

    try {
      const res = await getAdminById(adminId)
      if (viewReqId !== viewRequestIdRef.current) return
      const data = res?.data?.admin || res?.data || res?.admin || res

      if (data) {
        const rawId = data.id || data._id || data.userId?._id || data.userId?.id || admin.id
        const userId = data.userId?._id || data.userId?.id || (typeof data.userId === 'string' ? data.userId : null) || admin.userId || null
        const rawName = data.name || data.fullName || data.userId?.fullName || data.userId?.name || admin.name
        const rawEmail = data.email || data.userId?.email || admin.email
        const rawPhone = data.phone || data.mobile || data.userId?.phone || data.userId?.mobile || admin.phone || 'N/A'
        const rawGender = data.gender || data.userId?.gender || admin.gender || 'Male'
        const rawRole = data.role || data.userId?.role || admin.role || 'ADMIN'

        const resolvedStatus = resolveAdminStatus(data, {}) || admin.status || 'active'
        const approvalRaw = (
          data.approvalStatus ||
          data.adminApprovalStatus ||
          data.userId?.approvalStatus ||
          data.userId?.adminApprovalStatus ||
          admin.approvalStatus ||
          admin.approval ||
          'PENDING'
        ).toString().toUpperCase()
        const resolvedApproval = approvalRaw.includes('APPROV')
          ? 'approved'
          : (approvalRaw.includes('REJECT') ? 'rejected' : 'pending')
        const isActive = resolvedStatus === 'active'

        const rawJoined = data.joinedOn || data.createdAt || data.joinedDate
        const parsedJoined = rawJoined ? new Date(rawJoined) : null
        const joinedDateFormatted = rawJoined
          ? (parsedJoined && !Number.isNaN(parsedJoined.getTime())
              ? parsedJoined.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
              : String(rawJoined))
          : admin.joinedDate || 'N/A'

        const viewImage = resolveAdminImage({
          ...admin,
          ...data,
          userId: data.userId || admin.userId,
        })

        setViewedAdmin({
          ...admin,
          id: rawId,
          userId: userId,
          name: rawName,
          fullName: rawName,
          email: rawEmail,
          phone: rawPhone,
          gender: rawGender,
          role: rawRole,
          status: isActive ? 'active' : 'inactive',
          apiStatus: isActive ? 'ACTIVE' : 'INACTIVE',
          approval: resolvedApproval,
          approvalStatus: resolvedApproval === 'approved' ? 'APPROVED' : (resolvedApproval === 'rejected' ? 'REJECTED' : 'PENDING'),
          adminApprovalStatus: resolvedApproval === 'approved' ? 'APPROVED' : (resolvedApproval === 'rejected' ? 'REJECTED' : 'PENDING'),
          joinedDate: joinedDateFormatted,
          lastLogin: data.lastLogin || admin.lastLogin || 'N/A',
          image: viewImage,
          profileImage: viewImage,
          activities: data.activities || admin.activities,
          loginHistory: data.loginHistory || admin.loginHistory
        })
      }
    } catch (err) {
      if (viewReqId !== viewRequestIdRef.current) return
      console.error('Failed to fetch admin by id:', err)
      setProfileError(err?.response?.data?.message || err?.message || 'Failed to fetch admin details')
    } finally {
      if (viewReqId === viewRequestIdRef.current) {
        setProfileLoading(false)
      }
    }
  }

  // Helper to dynamically calculate and format elapsed time
  const formatElapsedTime = (timestamp, fallbackTime) => {
    if (!timestamp && !fallbackTime) return 'Just now'

    const targetTime = typeof timestamp === 'number'
      ? timestamp
      : (timestamp ? new Date(timestamp).getTime() : null)

    if (!targetTime || isNaN(targetTime)) {
      return fallbackTime || 'Just now'
    }

    const diffMs = Date.now() - targetTime
    const diffSec = Math.max(0, Math.floor(diffMs / 1000))

    if (diffSec < 45) {
      return 'Just now'
    }

    const diffMin = Math.floor(diffSec / 60)
    if (diffMin === 1) {
      return '1 min ago'
    }
    if (diffMin < 60) {
      return `${diffMin} mins ago`
    }

    const diffHours = Math.floor(diffMin / 60)
    if (diffHours === 1) {
      return '1 hour ago'
    }
    if (diffHours < 24) {
      return `${diffHours} hours ago`
    }

    const diffDays = Math.floor(diffHours / 24)
    if (diffDays === 1) {
      return '1 day ago'
    }
    if (diffDays < 7) {
      return `${diffDays} days ago`
    }

    return new Date(targetTime).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  // Periodic timer to auto-refresh elapsed time displays every 30 seconds
  const [, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => {
      setTick(t => t + 1)
    }, 30000)
    return () => clearInterval(timer)
  }, [])

  // Navigation and overlay states
  const [isAdding, setIsAdding] = useState(false)
  const [viewedAdmin, setViewedAdmin] = useState(null) // currently viewed admin profile (object or null)
  const [editingAdmin, setEditingAdmin] = useState(null) // stores copy of admin currently being edited
  const [deletingAdminId, setDeletingAdminId] = useState(null) // ID of admin selected for deletion
  const [activeActionMenuId, setActiveActionMenuId] = useState(null) // ID of admin row with open action dropdown
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false) // Bulk delete modal state

  useEffect(() => {
    fetchAdmins()
  }, [fetchAdmins])

  // Add Form states
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    gender: 'Male',
    role: 'ADMIN',
    isActive: true,
    imageFile: null,
    imagePreview: ''
  })
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [nameError, setNameError] = useState('')
  const [phoneError, setPhoneError] = useState('')

  const fileInputRef = useRef(null)

  // Close row dropdown menus when clicking outside
  useEffect(() => {
    const handleOutsideClick = () => {
      setActiveActionMenuId(null)
    }
    window.addEventListener('click', handleOutsideClick)
    return () => {
      window.removeEventListener('click', handleOutsideClick)
    }
  }, [])

  // File selectors
  const handleImageClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click()
    }
  }

  const handleImageChange = (e) => {
    const file = e.target.files[0]
    if (file) {
      if (!file.type.startsWith('image/')) {
        setFormError('Please select a valid image file (PNG, JPG, JPEG, WEBP).')
        return
      }
      setFormError('')

      const reader = new FileReader()
      reader.onloadend = () => {
        const rawBase64 = reader.result
        // Resize and optimize to avatar dimensions (max 512x512) for guaranteed backend acceptance
        try {
          const img = new Image()
          img.onload = () => {
            const maxDim = 512
            let width = img.width
            let height = img.height

            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width)
                width = maxDim
              } else {
                width = Math.round((width * maxDim) / height)
                height = maxDim
              }
            }

            const canvas = document.createElement('canvas')
            canvas.width = width
            canvas.height = height
            const ctx = canvas.getContext('2d')
            ctx.drawImage(img, 0, 0, width, height)
            const optimizedBase64 = canvas.toDataURL('image/jpeg', 0.88)

            setFormData(prev => ({
              ...prev,
              imageFile: file,
              imagePreview: optimizedBase64
            }))
          }
          img.onerror = () => {
            setFormData(prev => ({
              ...prev,
              imageFile: file,
              imagePreview: rawBase64
            }))
          }
          img.src = rawBase64
        } catch (err) {
          setFormData(prev => ({
            ...prev,
            imageFile: file,
            imagePreview: rawBase64
          }))
        }
      }
      reader.readAsDataURL(file)
    }
  }

  // Handle Unified Form Submission (Add / Edit)
  const handleFormSubmit = async (e) => {
    e.preventDefault()
    setFormError('')
    setNameError('')
    setPhoneError('')

    const trimmedName = formData.name.trim()
    const nameRegex = /^[a-zA-Z]+([a-zA-Z\s]*[a-zA-Z]+)?$/

    if (!trimmedName) {
      const msg = 'Name is required.'
      setFormError(msg)
      setNameError(msg)
      return
    }

    if (!/^[a-zA-Z\s]+$/.test(trimmedName)) {
      const msg = 'Please enter a valid name. Only alphabets and spaces are allowed.'
      setFormError(msg)
      setNameError(msg)
      return
    }

    if (trimmedName.length < 2) {
      const msg = 'Name must be at least 2 characters long.'
      setFormError(msg)
      setNameError(msg)
      return
    }

    if (trimmedName.length > 50) {
      const msg = 'Name cannot exceed 50 characters.'
      setFormError(msg)
      setNameError(msg)
      return
    }

    if (!formData.email.trim()) {
      setFormError('Email address is required.')
      return
    }

    const trimmedPhone = formData.phone.trim()
    if (!trimmedPhone) {
      const msg = 'Phone number is required.'
      setFormError(msg)
      setPhoneError(msg)
      return
    }

    if (!/^\d{10}$/.test(trimmedPhone)) {
      const msg = 'Please enter a valid 10-digit phone number.'
      setFormError(msg)
      setPhoneError(msg)
      return
    }

    if (!editingAdmin && !formData.password.trim()) {
      setFormError('Password is required.')
      return
    }

    setFormLoading(true)

    if (editingAdmin) {
      const adminId = editingAdmin.id || editingAdmin._id
      const adminUserId = editingAdmin.userId?._id || editingAdmin.userId?.id || editingAdmin.userId
      try {
        let uploadedImg = (formData.imagePreview || '').trim()
        if (formData.imageFile || (uploadedImg && uploadedImg.startsWith('data:'))) {
          try {
            const s3Res = await uploadFileToS3(formData.imageFile || uploadedImg, 'admins')
            if (s3Res?.url) {
              uploadedImg = s3Res.url
            }
          } catch (s3Err) {
            console.warn('S3 admin avatar upload warning:', s3Err?.message)
          }
        }
        const updatePayload = {
          name: formData.name.trim(),
          fullName: formData.name.trim(),
          email: formData.email.trim(),
          role: formData.role || 'ADMIN',
          gender: formData.gender || 'Male',
          status: formData.isActive ? 'ACTIVE' : 'INACTIVE',
          isActive: formData.isActive,
          profileImage: uploadedImg,
          image: uploadedImg
        }
        const cleanPhone = (formData.phone || '').trim()
        if (cleanPhone && cleanPhone !== 'N/A') {
          updatePayload.phone = cleanPhone
          updatePayload.mobile = cleanPhone
        }
        if (formData.password && formData.password.trim()) {
          updatePayload.password = formData.password.trim()
        }

        const res = await updateAdmin(adminId, updatePayload)

        const updatedData = res?.data || res?.admin || {}
        const updatedName = updatedData.name || updatedData.fullName || formData.name.trim()
        const updatedEmail = updatedData.email || formData.email.trim()
        const updatedPhone = updatedData.phone || updatedData.mobile || formData.phone
        const updatedRole = updatedData.role || formData.role || 'ADMIN'

        const newStatusLocal = formData.isActive ? 'active' : 'inactive'
        saveStatusOverride(adminId, adminUserId, newStatusLocal)
        if (uploadedImg) {
          saveImageOverride(adminId, adminUserId, uploadedImg)
        } else {
          removeImageOverride(adminId, adminUserId)
        }
        try {
          await updateAdminStatus(adminId, formData.isActive ? 'ACTIVE' : 'INACTIVE')
        } catch (e) {
          console.warn('Could not sync status via updateAdminStatus:', e)
        }

        const editActivity = {
          id: Date.now(),
          title: 'Admin Details Updated',
          description: res?.message || 'Updated via API (/api/superadmin/admins/update/:id)',
          timestamp: Date.now()
        }

        setAdminsList(prevList => {
          const updatedList = prevList.map((a) => {
            if (a.id === adminId) {
              return {
                ...a,
                name: updatedName,
                email: updatedEmail,
                phone: updatedPhone,
                role: updatedRole,
                gender: formData.gender || a.gender,
                status: newStatusLocal,
                image: uploadedImg,
                profileImage: uploadedImg,
                userId: a.userId && typeof a.userId === 'object'
                  ? { ...a.userId, profileImage: uploadedImg, image: uploadedImg }
                  : a.userId,
                activities: [editActivity, ...(a.activities || [])]
              }
            }
            return a
          })

          try {
            const activeNum = updatedList.filter(a => a.status === 'active').length
            const inactiveNum = updatedList.filter(a => a.status === 'inactive').length
            localStorage.setItem(ADMIN_COUNTS_KEY, JSON.stringify({
              total: updatedList.length,
              active: activeNum,
              inactive: inactiveNum
            }))
            localStorage.setItem(CACHED_ADMINS_KEY, JSON.stringify(updatedList))
          } catch {}

          return updatedList
        })

        if (viewedAdmin && (viewedAdmin.id === adminId || viewedAdmin._id === adminId)) {
          setViewedAdmin(prev => prev ? ({
            ...prev,
            name: updatedName,
            email: updatedEmail,
            phone: updatedPhone,
            role: updatedRole,
            gender: formData.gender || prev.gender,
            status: newStatusLocal,
            image: uploadedImg,
            profileImage: uploadedImg
          }) : null)
        }

        window.dispatchEvent(
          new CustomEvent('app:toast', {
            detail: { text: 'Saved successfully.', type: 'success' }
          })
        )

        setEditingAdmin(null)
        setIsAdding(false)
        setFormData({
          name: '',
          email: '',
          password: '',
          phone: '',
          gender: 'Male',
          role: 'ADMIN',
          isActive: true,
          imageFile: null,
          imagePreview: ''
        })
        await fetchAdmins()
      } catch (error) {
        console.error('Update Admin Error:', error)
        const errData = error.response?.data
        let backendError = ''
        if (errData?.errors) {
          if (Array.isArray(errData.errors)) {
            backendError = errData.errors.map(err => {
              const field = err.field || (err.path ? (Array.isArray(err.path) ? err.path.join('.') : err.path) : '')
              const fieldPrefix = field ? `${field}: ` : ''
              return `${fieldPrefix}${err.msg || err.message || (typeof err === 'string' ? err : JSON.stringify(err))}`
            }).join(', ')
          } else if (typeof errData.errors === 'object') {
            backendError = Object.entries(errData.errors).map(([key, val]) => `${key}: ${typeof val === 'object' ? JSON.stringify(val) : val}`).join(', ')
          } else {
            backendError = String(errData.errors)
          }
        }
        if (!backendError) {
          const rawMsg = errData?.message || (typeof errData === 'string' ? errData : null) || error.message || 'Failed to update Admin.'
          if (rawMsg.toLowerCase().includes('already exists') || rawMsg.toLowerCase().includes('duplicate')) {
            backendError = (!formData.phone || !formData.phone.trim()) ? 'This email already exists.' : 'This email or mobile number already exists.'
          } else {
            backendError = rawMsg
          }
        }
        setFormError(backendError)
      } finally {
        setFormLoading(false)
      }
    } else {
      try {
        let uploadedImg = (formData.imagePreview || '').trim()
        if (formData.imageFile || (uploadedImg && uploadedImg.startsWith('data:'))) {
          try {
            const s3Res = await uploadFileToS3(formData.imageFile || uploadedImg, 'admins')
            if (s3Res?.url) {
              uploadedImg = s3Res.url
            }
          } catch (s3Err) {
            console.warn('S3 admin avatar upload warning:', s3Err?.message)
          }
        }

        const createPayload = {
          fullName: formData.name.trim(),
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password || 'Password@123',
          role: formData.role || 'ADMIN',
          gender: formData.gender || 'Male',
          status: formData.isActive ? 'ACTIVE' : 'INACTIVE',
          isActive: formData.isActive,
          profileImage: uploadedImg,
          image: uploadedImg
        }
        const cleanPhone = (formData.phone || '').trim()
        if (cleanPhone && cleanPhone !== 'N/A') {
          createPayload.mobile = cleanPhone
          createPayload.phone = cleanPhone
        }

        await registerAdmin(createPayload)

        setFormData({
          name: '',
          email: '',
          password: '',
          phone: '',
          gender: 'Male',
          role: 'ADMIN',
          isActive: true,
          imageFile: null,
          imagePreview: ''
        })
        window.dispatchEvent(
          new CustomEvent('app:toast', {
            detail: { text: 'Admin created successfully.', type: 'success' }
          })
        )
        setIsAdding(false)
        await fetchAdmins()
      } catch (error) {
        console.error('Create Admin Error:', error)
        const errData = error.response?.data
        let backendError = ''
        if (errData?.errors) {
          if (Array.isArray(errData.errors)) {
            backendError = errData.errors.map(e => {
              const field = e.field || (e.path ? (Array.isArray(e.path) ? e.path.join('.') : e.path) : '')
              const fieldPrefix = field ? `${field}: ` : ''
              return `${fieldPrefix}${e.msg || e.message || (typeof e === 'string' ? e : JSON.stringify(e))}`
            }).join(', ')
          } else if (typeof errData.errors === 'object') {
            backendError = Object.entries(errData.errors).map(([key, val]) => `${key}: ${typeof val === 'object' ? JSON.stringify(val) : val}`).join(', ')
          } else {
            backendError = String(errData.errors)
          }
        }
        if (!backendError) {
          const rawMsg = errData?.message || (typeof errData === 'string' ? errData : null) || error.message || 'Failed to create Admin. Please check server connection.'
          if (rawMsg.toLowerCase().includes('already exists') || rawMsg.toLowerCase().includes('duplicate')) {
            backendError = (!formData.phone || !formData.phone.trim()) ? 'This email already exists.' : 'This email or mobile number already exists.'
          } else {
            backendError = rawMsg
          }
        }
        setFormError(backendError)
      } finally {
        setFormLoading(false)
      }
    }
  }

  // Open Add Admin Mode
  const handleOpenAdd = () => {
    setFormError('')
    setNameError('')
    setPhoneError('')
    setEditError('')
    setEditingAdmin(null)
    setFormData({
      name: '',
      email: '',
      password: '',
      phone: '',
      gender: 'Male',
      role: 'ADMIN',
      isActive: true,
      imageFile: null,
      imagePreview: ''
    })
    if (viewedAdmin) {
      setViewedAdmin(null)
    }
    setIsAdding(true)
  }

  // Open Edit Mode (Full-Page View)
  const handleOpenEdit = (admin) => {
    setFormError('')
    setNameError('')
    setPhoneError('')
    setEditError('')
    setEditingAdmin(admin)

    const adminId = admin.id || admin._id
    const userId = admin.userId?._id || admin.userId?.id || admin.userId
    const overrides = getStoredImageOverrides()

    const isExplicitlyRemoved = (adminId && overrides[adminId] === '__REMOVED__') || (userId && overrides[userId] === '__REMOVED__')

    const isDefaultUnsplash = admin.image && (
      admin.image.includes('photo-1494790108377-be9c29b29330') ||
      admin.image.includes('photo-1507003211169-0a1dd7228f2d') ||
      admin.image.includes('photo-1535713875002-d1d0cf377fde')
    )

    let currentImg = ''
    if (!isExplicitlyRemoved) {
      if (adminId && overrides[adminId] && overrides[adminId] !== '__REMOVED__') {
        currentImg = overrides[adminId]
      } else if (userId && overrides[userId] && overrides[userId] !== '__REMOVED__') {
        currentImg = overrides[userId]
      } else if (admin.profileImage && typeof admin.profileImage === 'string' && admin.profileImage.trim() && !isDefaultUnsplash) {
        currentImg = admin.profileImage.trim()
      } else if (admin.image && typeof admin.image === 'string' && admin.image.trim() && !isDefaultUnsplash) {
        currentImg = admin.image.trim()
      } else if (admin.userId?.profileImage && typeof admin.userId.profileImage === 'string' && admin.userId.profileImage.trim() && !isDefaultUnsplash) {
        currentImg = admin.userId.profileImage.trim()
      }
    }

    setFormData({
      name: admin.name || admin.fullName || '',
      email: admin.email || '',
      password: '',
      phone: admin.phone && admin.phone !== 'N/A' ? admin.phone : '',
      role: admin.role || 'ADMIN',
      gender: admin.gender || 'Male',
      isActive: admin.status === 'active',
      imageFile: null,
      imagePreview: currentImg
    })
    if (viewedAdmin) {
      setViewedAdmin(null)
    }
    setIsAdding(true)
  }

  // Request status change (opens user-friendly confirmation modal)
  const handleRequestToggleStatus = (id) => {
    const targetAdmin = adminsList.find(a => a.id === id)
    if (!targetAdmin) return

    const isCurrentlyActive = targetAdmin.status?.toLowerCase() === 'active'
    const newStatusBackend = isCurrentlyActive ? 'INACTIVE' : 'ACTIVE'
    const newStatusLocal = isCurrentlyActive ? 'inactive' : 'active'
    const action = isCurrentlyActive ? 'deactivate' : 'activate'

    setStatusToggleError('')
    setStatusConfirmAdmin({
      id,
      name: targetAdmin.name,
      currentStatus: isCurrentlyActive ? 'active' : 'inactive',
      newStatusBackend,
      newStatusLocal,
      action
    })
  }

  // Confirm status change execution (PATCH /api/superadmin/admins/status/:id/status)
  const handleConfirmToggleStatus = async () => {
    if (!statusConfirmAdmin) return
    const { id, newStatusBackend, newStatusLocal, action } = statusConfirmAdmin
    const targetAdmin = adminsList.find(a => a.id === id)
    const userId = targetAdmin?.userId

    try {
      setStatusToggleLoading(true)
      setStatusToggleError('')

      // Immediately save override to localStorage so UI never flickers or reverts
      saveStatusOverride(id, userId, newStatusLocal)

      const res = await updateAdminStatus(id, newStatusBackend)
      
      let finalStatus = newStatusLocal
      if (res?.data?.isActive !== undefined && res?.data?.isActive !== null) {
        finalStatus = res.data.isActive ? 'active' : 'inactive'
      } else if (res?.data?.status && res.data.status.toString().toLowerCase() !== 'pending') {
        finalStatus = res.data.status.toString().toLowerCase() === 'active' ? 'active' : 'inactive'
      }

      saveStatusOverride(id, userId, finalStatus)

      const newAct = {
        id: Date.now(),
        title: 'Status Toggled',
        description: res?.message || `Status changed to ${finalStatus}`,
        timestamp: Date.now()
      }

      setAdminsList(prevList => {
        const updatedList = prevList.map(admin => {
          if (admin.id === id) {
            const updatedAdmin = {
              ...admin,
              status: finalStatus,
              apiStatus: finalStatus === 'active' ? 'ACTIVE' : 'INACTIVE',
              activities: [newAct, ...(admin.activities || [])]
            }
            if (viewedAdmin && viewedAdmin.id === id) {
              setViewedAdmin(updatedAdmin)
            }
            return updatedAdmin
          }
          return admin
        })

        return updatedList
      })

      if (viewedAdmin && viewedAdmin.id === id) {
        setViewedAdmin(prev => ({
          ...prev,
          status: finalStatus,
          apiStatus: finalStatus === 'active' ? 'ACTIVE' : 'INACTIVE',
          activities: [newAct, ...(prev?.activities || [])]
        }))
      }

      setStatusConfirmAdmin(null)
      await fetchAdmins()
    } catch (err) {
      console.error('Failed to toggle admin status:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to update admin status'
      setStatusToggleError(errMsg)
    } finally {
      setStatusToggleLoading(false)
    }
  }

  // Handle Approve Admin (Super Admin Approval)
  const handleApproveAdmin = async (admin) => {
    const adminId = admin.id || admin._id
    const userId = admin.userId?._id || admin.userId?.id || (typeof admin.userId === 'string' ? admin.userId : null) || adminId
    setApprovingAdminId(adminId)
    try {
      const res = await approveAdmin(userId, adminId)
      saveAdminApprovalOverride(adminId, userId, 'approved')
      
      const approvedAt = res?.data?.adminApprovedAt || new Date().toISOString()
      const successMsg = res?.message || 'Admin registration approved successfully'

      setAdminsList(prev => prev.map(a => {
        if (a.id === adminId || (userId && (a.userId === userId || a.id === userId))) {
          return {
            ...a,
            approval: 'approved',
            approvalStatus: 'APPROVED',
            adminApprovalStatus: 'APPROVED',
            adminApprovedAt: approvedAt
          }
        }
        return a
      }))

      if (viewedAdmin && (viewedAdmin.id === adminId || viewedAdmin.userId === userId || viewedAdmin.id === userId)) {
        setViewedAdmin(prev => ({
          ...prev,
          approval: 'approved',
          approvalStatus: 'APPROVED',
          adminApprovalStatus: 'APPROVED',
          adminApprovedAt: approvedAt
        }))
      }

      window.dispatchEvent(
        new CustomEvent('app:toast', {
          detail: { text: successMsg, type: 'success' }
        })
      )
      await fetchAdmins()
    } catch (err) {
      console.error('Failed to approve admin:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to approve admin registration.'
      window.dispatchEvent(
        new CustomEvent('app:toast', {
          detail: { text: errMsg, type: 'error' }
        })
      )
      await fetchAdmins()
    } finally {
      setApprovingAdminId(null)
    }
  }

  // Handle Reject Admin (Super Admin Rejection)
  const handleRejectAdmin = async (admin) => {
    const adminId = admin.id || admin._id
    const userId = admin.userId?._id || admin.userId?.id || (typeof admin.userId === 'string' ? admin.userId : null) || adminId

    const enteredReason = window.prompt(`Please enter the rejection reason for ${admin.name || 'this admin'}:`)
    if (enteredReason === null) {
      // User cancelled
      return
    }
    const cleanReason = enteredReason.trim()
    if (!cleanReason) {
      window.alert('A rejection reason is required.')
      return
    }

    setRejectingAdminId(adminId)
    try {
      const res = await rejectAdmin(userId, adminId, cleanReason)
      saveAdminApprovalOverride(adminId, userId, 'rejected')

      const successMsg = res?.message || 'Admin registration rejected successfully'
      const rejectionReason = res?.data?.adminRejectionReason || cleanReason

      setAdminsList(prev => prev.map(a => {
        if (a.id === adminId || (userId && (a.userId === userId || a.id === userId))) {
          return {
            ...a,
            approval: 'rejected',
            approvalStatus: 'REJECTED',
            adminApprovalStatus: 'REJECTED',
            adminRejectionReason: rejectionReason
          }
        }
        return a
      }))

      if (viewedAdmin && (viewedAdmin.id === adminId || viewedAdmin.userId === userId || viewedAdmin.id === userId)) {
        setViewedAdmin(prev => ({
          ...prev,
          approval: 'rejected',
          approvalStatus: 'REJECTED',
          adminApprovalStatus: 'REJECTED',
          adminRejectionReason: rejectionReason
        }))
      }

      window.dispatchEvent(
        new CustomEvent('app:toast', {
          detail: { text: successMsg, type: 'success' }
        })
      )
      await fetchAdmins()
    } catch (err) {
      console.error('Failed to reject admin:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to reject admin registration.'
      window.dispatchEvent(
        new CustomEvent('app:toast', {
          detail: { text: errMsg, type: 'error' }
        })
      )
      await fetchAdmins()
    } finally {
      setRejectingAdminId(null)
    }
  }

  // Bulk status update (PATCH /api/superadmin/admins/status/:id/status)
  const handleBulkStatusChange = async (newStatus) => {
    const selectedAdmins = adminsList.filter(a => selectedIds.has(String(a.id || a._id)))
    if (selectedAdmins.length === 0) return

    const newStatusBackend = newStatus.toUpperCase()
    const newStatusLocal = newStatus.toLowerCase()

    try {
      selectedAdmins.forEach(admin => {
        saveStatusOverride(admin.id, admin.userId, newStatusLocal)
      })

      await Promise.all(
        selectedAdmins.map(admin => updateAdminStatus(admin.id, newStatusBackend))
      )

      const selectedIdsSet = new Set(selectedAdmins.map(a => String(a.id || a._id)))
      const bulkAct = {
        id: Date.now(),
        title: `Bulk Status Update`,
        description: `Status updated to ${newStatusLocal} via API`,
        timestamp: Date.now()
      }

      setAdminsList(prevList =>
        prevList.map(admin => {
          if (selectedIdsSet.has(String(admin.id || admin._id))) {
            return {
              ...admin,
              status: newStatusLocal,
              apiStatus: newStatusBackend,
              activities: [bulkAct, ...(admin.activities || [])]
            }
          }
          return admin
        })
      )

      if (viewedAdmin && selectedIdsSet.has(String(viewedAdmin.id || viewedAdmin._id))) {
        setViewedAdmin(prev => ({
          ...prev,
          status: newStatusLocal,
          apiStatus: newStatusBackend,
          activities: [bulkAct, ...(prev?.activities || [])]
        }))
      }

      setSelectedIds(new Set())
      await fetchAdmins()

    } catch (err) {
      console.error('Failed to update bulk admin status:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to update status for selected admins'
      alert(errMsg)
      await fetchAdmins()
    }
  }

  // Handle Edit Admin Modal form submission
  const handleSaveEdit = async (e) => {
    e?.preventDefault?.()
    if (!editingAdmin) return
    setEditLoading(true)
    setEditError('')
    try {
      const adminId = editingAdmin.id || editingAdmin._id
      const updatePayload = {
        name: (editingAdmin.name || '').trim(),
        fullName: (editingAdmin.name || '').trim(),
        email: (editingAdmin.email || '').trim(),
        phone: (editingAdmin.phone || '').trim(),
        gender: editingAdmin.gender || 'Male',
        role: editingAdmin.role || 'ADMIN',
        isActive: Boolean(editingAdmin.isActive),
        status: editingAdmin.isActive ? 'ACTIVE' : 'INACTIVE',
        profileImage: (editingAdmin.image || '').trim(),
        image: (editingAdmin.image || '').trim()
      }
      await updateAdmin(adminId, updatePayload)
      try {
        await updateAdminStatus(adminId, editingAdmin.isActive ? 'ACTIVE' : 'INACTIVE')
      } catch {}

      const newStatus = editingAdmin.isActive ? 'active' : 'inactive'
      saveStatusOverride(adminId, editingAdmin.userId, newStatus)
      if (editingAdmin.image) {
        saveImageOverride(adminId, editingAdmin.userId, editingAdmin.image)
      } else {
        removeImageOverride(adminId, editingAdmin.userId)
      }

      setAdminsList(prev => {
        const updatedList = prev.map(a => {
          if (a.id === adminId) {
            return {
              ...a,
              name: updatePayload.name,
              email: updatePayload.email,
              phone: updatePayload.phone || a.phone,
              gender: updatePayload.gender,
              status: newStatus,
              image: editingAdmin.image || '',
              profileImage: editingAdmin.image || ''
            }
          }
          return a
        })

        try {
          const activeNum = updatedList.filter(a => a.status === 'active').length
          const inactiveNum = updatedList.filter(a => a.status === 'inactive').length
          localStorage.setItem(ADMIN_COUNTS_KEY, JSON.stringify({
            total: updatedList.length,
            active: activeNum,
            inactive: inactiveNum
          }))
          localStorage.setItem(CACHED_ADMINS_KEY, JSON.stringify(updatedList))
        } catch {}

        return updatedList
      })

      window.dispatchEvent(
        new CustomEvent('app:toast', {
          detail: { text: 'Saved successfully.', type: 'success' }
        })
      )

      setEditingAdmin(null)
      await fetchAdmins()
    } catch (err) {
      setEditError(err?.response?.data?.message || err?.message || 'Failed to update admin')
    } finally {
      setEditLoading(false)
    }
  }

  // Bulk delete execution (DELETE /api/superadmin/admins/delete/:id)
  const handleBulkDeleteConfirm = async () => {
    const selectedAdmins = adminsList.filter(a => selectedIds.has(String(a.id || a._id)))
    if (selectedAdmins.length === 0) return

    const selectedIdsList = selectedAdmins.map(a => a.id)
    setBulkDeleteLoading(true)
    setBulkDeleteError('')

    try {
      selectedAdmins.forEach(admin => {
        removeStatusOverride(admin.id, admin.userId)
        removeImageOverride(admin.id, admin.userId)
      })

      await Promise.all(
        selectedAdmins.map(admin => deleteAdmin(admin.id))
      )

      const selectedIdsSet = new Set(selectedIdsList.map(String))
      setAdminsList(prevList => {
        const updatedList = prevList.filter(admin => !selectedIdsSet.has(String(admin.id || admin._id)))
        try {
          const activeNum = updatedList.filter(a => a.status === 'active').length
          const inactiveNum = updatedList.filter(a => a.status === 'inactive').length
          localStorage.setItem(ADMIN_COUNTS_KEY, JSON.stringify({
            total: updatedList.length,
            active: activeNum,
            inactive: inactiveNum
          }))
          localStorage.setItem(CACHED_ADMINS_KEY, JSON.stringify(updatedList))
        } catch {}
        return updatedList
      })

      if (viewedAdmin && selectedIdsSet.has(String(viewedAdmin.id || viewedAdmin._id))) {
        setViewedAdmin(null)
      }

      setSelectedIds(new Set())
      setShowBulkDeleteConfirm(false)
    } catch (err) {
      console.error('Failed to bulk delete admins:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to delete selected admins'
      setBulkDeleteError(errMsg)
      await fetchAdmins()
    } finally {
      setBulkDeleteLoading(false)
    }
  }

  // Confirm and Execute Deletion (DELETE /api/superadmin/admins/delete/:id)
  const handleDeleteConfirm = async () => {
    if (!deletingAdminId) return
    const adminToDelete = adminsList.find((a) => a.id === deletingAdminId)
    setDeleteLoading(true)
    setDeleteError('')

    try {
      removeStatusOverride(deletingAdminId, adminToDelete?.userId)
      removeImageOverride(deletingAdminId, adminToDelete?.userId)
      await deleteAdmin(deletingAdminId)

      setAdminsList(prevList => {
        const updatedList = prevList.filter((a) => a.id !== deletingAdminId)
        try {
          const activeNum = updatedList.filter(a => a.status === 'active').length
          const inactiveNum = updatedList.filter(a => a.status === 'inactive').length
          localStorage.setItem(ADMIN_COUNTS_KEY, JSON.stringify({
            total: updatedList.length,
            active: activeNum,
            inactive: inactiveNum
          }))
          localStorage.setItem(CACHED_ADMINS_KEY, JSON.stringify(updatedList))
        } catch {}
        return updatedList
      })

      // If deleting the currently viewed profile admin, reset profile navigation state
      if (viewedAdmin && (viewedAdmin.id === deletingAdminId || viewedAdmin._id === deletingAdminId)) {
        setViewedAdmin(null)
      }

      setDeletingAdminId(null)
    } catch (err) {
      console.error('Failed to delete admin:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to delete admin'
      setDeleteError(errMsg)
    } finally {
      setDeleteLoading(false)
    }
  }

  // Open Assign Permissions Modal
  const handleOpenPermissions = async (admin) => {
    setPermissionAdmin(admin)
    setPermissionError('')
    setPermissionSuccessMsg('')

    // Initialize empty permission matrix until live data is loaded
    const emptyPerms = {}
    PERMISSION_MODULES.forEach(mod => {
      emptyPerms[mod.key] = {}
      mod.actions.forEach(act => {
        emptyPerms[mod.key][act] = false
      })
    })

    setAdminPermissions(emptyPerms)

    const adminId = admin?.id || admin?._id
    if (adminId) {
      try {
        setPermissionLoading(true)
        const res = await getPermissionsByAdminId(adminId)
        const rawData = res?.data?.permissions || res?.data || res?.permissions || res?.admin?.permissions || res

        const permList = Array.isArray(rawData)
          ? rawData
          : Array.isArray(rawData?.permissions)
          ? rawData.permissions
          : []

        const loadedPerms = {}
        PERMISSION_MODULES.forEach(mod => {
          loadedPerms[mod.key] = {}
          mod.actions.forEach(act => {
            loadedPerms[mod.key][act] = false
          })
        })

        permList.forEach(item => {
          const modKey = item.module || item.moduleName || item.name
          if (loadedPerms[modKey]) {
            const actions = Array.isArray(item.actions) ? item.actions : []
            actions.forEach(act => {
              const actUpper = String(act).toUpperCase()
              loadedPerms[modKey][actUpper] = true
            })
          }
        })
        setAdminPermissions(loadedPerms)
      } catch (err) {
        if (err?.response?.status !== 404) {
          console.warn('Failed to fetch admin permissions by ID:', err)
          setPermissionError(err?.response?.data?.message || err?.message || 'Failed to load assigned permissions')
        }
        setAdminPermissions(emptyPerms)
      } finally {
        setPermissionLoading(false)
      }
    }
  }

  // Toggle single action in Assign Permissions modal
  const handleTogglePermissionAction = (moduleKey, action) => {
    setAdminPermissions(prev => ({
      ...prev,
      [moduleKey]: {
        ...prev[moduleKey],
        [action]: !prev[moduleKey]?.[action]
      }
    }))
  }

  // Toggle all actions in Assign Permissions modal
  const handleToggleAllPermissions = (enable = true) => {
    const updated = {}
    PERMISSION_MODULES.forEach(mod => {
      updated[mod.key] = {}
      mod.actions.forEach(act => {
        updated[mod.key][act] = enable
      })
    })
    setAdminPermissions(updated)
  }

  // Save Permissions via POST /api/superadmin/permissions/assign
  const handleSavePermissions = async (e) => {
    if (e) e.preventDefault()
    if (!permissionAdmin) return

    const adminId = permissionAdmin.id || permissionAdmin._id
    if (!adminId) {
      setPermissionError('Admin ID is missing.')
      return
    }

    setPermissionLoading(true)
    setPermissionError('')
    setPermissionSuccessMsg('')

    try {
      const formattedPermissions = PERMISSION_MODULES.map(m => {
        const activeActions = m.actions.filter(a => adminPermissions[m.key]?.[a])
        return {
          module: m.key,
          actions: activeActions
        }
      }).filter(p => p.actions.length > 0)

      let res
      try {
        res = await assignPermissions({ adminId, permissions: formattedPermissions })
      } catch (postErr) {
        if (postErr.response?.status === 409 || (postErr.response?.status === 400 && (postErr.response?.data?.message?.toLowerCase().includes('exist') || postErr.response?.data?.message?.toLowerCase().includes('update')))) {
          res = await updatePermissions(adminId, { permissions: formattedPermissions })
        } else {
          throw postErr
        }
      }

      const successMsg = res?.message || 'Permissions assigned successfully.'
      setPermissionSuccessMsg(successMsg)

      const permAct = {
        id: Date.now(),
        title: 'Permissions Updated',
        description: `${permissionAdmin.name}: Updated ${formattedPermissions.length} module permissions`,
        time: 'Just now'
      }

      setAdminsList(prevList => prevList.map(a => {
        if (a.id === adminId) {
          return {
            ...a,
            activities: [permAct, ...(a.activities || [])]
          }
        }
        return a
      }))

      if (viewedAdmin && (viewedAdmin.id === adminId || viewedAdmin._id === adminId)) {
        setViewedAdmin(prev => ({
          ...prev,
          activities: [permAct, ...(prev?.activities || [])]
        }))
      }

      setTimeout(() => {
        setPermissionAdmin(null)
      }, 1500)
    } catch (err) {
      console.error('Failed to assign permissions:', err)
      const rawMsg = err?.response?.data?.message || err?.message || 'Failed to assign permissions.'
      const lower = rawMsg.toLowerCase()
      if (lower.includes('jwt expired') || lower.includes('token expired') || lower.includes('unauthorized') || err?.response?.status === 401) {
        setPermissionError('Your login session has expired. Please log in again to renew your access.')
      } else {
        setPermissionError(rawMsg)
      }
    } finally {
      setPermissionLoading(false)
    }
  }

  // Delete / Reset Permissions (DELETE /api/superadmin/permissions/delete/:adminId)
  const handleDeleteAdminPermissions = async () => {
    if (!permissionAdmin) return
    const adminId = permissionAdmin.id || permissionAdmin._id
    if (!adminId) return

    if (!window.confirm(`Are you sure you want to delete permissions for ${permissionAdmin.name}?`)) {
      return
    }

    setPermissionLoading(true)
    setPermissionError('')
    setPermissionSuccessMsg('')

    try {
      const res = await deletePermissions(adminId)
      const successMsg = res?.message || 'Permissions deleted successfully.'
      setPermissionSuccessMsg(successMsg)

      // Clear all modal checkboxes
      const cleared = {}
      PERMISSION_MODULES.forEach(mod => {
        cleared[mod.key] = {}
        mod.actions.forEach(act => {
          cleared[mod.key][act] = false
        })
      })
      setAdminPermissions(cleared)

      const delPermAct = {
        id: Date.now(),
        title: 'Permissions Deleted',
        description: `${permissionAdmin.name}: Permissions reset via API`,
        time: 'Just now'
      }
      setAdminsList(prevList => prevList.map(a => {
        if (a.id === adminId) {
          return {
            ...a,
            activities: [delPermAct, ...(a.activities || [])]
          }
        }
        return a
      }))

      if (viewedAdmin && (viewedAdmin.id === adminId || viewedAdmin._id === adminId)) {
        setViewedAdmin(prev => ({
          ...prev,
          activities: [delPermAct, ...(prev?.activities || [])]
        }))
      }

      setTimeout(() => {
        setPermissionAdmin(null)
      }, 1500)
    } catch (err) {
      console.error('Failed to delete permissions:', err)
      const errMsg = err?.response?.data?.message || err?.message || 'Failed to delete permissions.'
      setPermissionError(errMsg)
    } finally {
      setPermissionLoading(false)
    }
  }

  // Filter list
  // Render sub-views conditionally
  if (isAdding) {
    // Add / Edit Admin workspace form
    return (
      <div className="admin-form-panel">
        <div className="form-workspace-header">
          <button
            className="back-circle-btn"
            aria-label="Back to Admin list"
            onClick={() => {
              setIsAdding(false)
              setEditingAdmin(null)
              setFormError('')
            }}
          >
            <ArrowLeft style={{ width: '18px', height: '18px' }} />
          </button>
          <h2>{editingAdmin ? 'Edit Admin' : 'Add New Admin'}</h2>
        </div>

        <form onSubmit={handleFormSubmit} autoComplete="off">
          {/* Hidden dummy fields to prevent browser from autofilling stored credentials */}
          <input type="text" name="fake_username_prevent_autofill" style={{ display: 'none' }} tabIndex="-1" autoComplete="off" />
          <input type="password" name="fake_password_prevent_autofill" style={{ display: 'none' }} tabIndex="-1" autoComplete="new-password" />

          {formError && (
            <div style={{
              backgroundColor: '#FEF2F2',
              border: '1px solid #F87171',
              color: '#DC2626',
              padding: '12px 16px',
              borderRadius: '8px',
              marginBottom: '20px',
              fontSize: '14px',
              fontWeight: '500'
            }}>
              ⚠️ {formError}
            </div>
          )}

          <div className="form-fields-grid">
            {/* File Upload Box */}
            <div className="form-field-full">
              <span className="image-upload-label">Upload Images</span>
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                onChange={handleImageChange}
              />
              {formData.imagePreview ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <img
                    src={formData.imagePreview}
                    alt="Preview"
                    className="uploaded-preview-img"
                  />
                  <button
                    type="button"
                    className="btn-cancel-red"
                    onClick={() => {
                      if (fileInputRef.current) fileInputRef.current.value = ''
                      setFormData(prev => ({ ...prev, imageFile: null, imagePreview: '' }))
                    }}
                  >
                    Remove Image
                  </button>
                </div>
              ) : (
                <div className="image-upload-box" onClick={handleImageClick}>
                  <Upload className="upload-icon-cloud" />
                  <span className="upload-primary-text">Upload Image</span>
                  <span className="upload-secondary-text">PNG / JPG up to 10 MB</span>
                </div>
              )}
            </div>

            {/* Name Field */}
            <div className="form-field-item">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label htmlFor="admin-name" style={{ margin: 0 }}>Name <span style={{ color: '#ef4444' }}>*</span></label>
                <span style={{ fontSize: '12px', color: formData.name.length >= 50 ? '#DC2626' : '#90a4ae', fontWeight: formData.name.length >= 50 ? '600' : '400' }}>
                  {formData.name.length}/50
                </span>
              </div>
              <input
                id="admin-name"
                name="admin_name_field"
                type="text"
                placeholder="Enter Name (e.g. Super Admin)"
                value={formData.name}
                maxLength={50}
                onKeyDown={(e) => {
                  if (formData.name.length >= 50 && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                    setNameError('Name cannot exceed 50 characters.')
                  }
                }}
                onChange={(e) => {
                  const rawVal = e.target.value
                  let error = ''
                  if (rawVal.length > 50) {
                    error = 'Name cannot exceed 50 characters.'
                  }
                  const sanitized = rawVal.replace(/[^a-zA-Z\s]/g, '')
                  if (rawVal !== sanitized && !error) {
                    error = 'Only alphabets and spaces are allowed for Name.'
                  }
                  setNameError(error)
                  setFormData({ ...formData, name: sanitized.slice(0, 50) })
                  if (formError) setFormError('')
                }}
                autoComplete="off"
                required
              />
              {nameError && (
                <span style={{ color: '#DC2626', fontSize: '12px', marginTop: '4px', display: 'block', fontWeight: '500' }}>
                  ⚠️ {nameError}
                </span>
              )}
            </div>

            {/* Email Address Field */}
            <div className="form-field-item">
              <label htmlFor="admin-email">Email Address <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="admin-email"
                name="admin_email_field"
                type="email"
                placeholder="Enter Email (e.g. admin@example.com)"
                value={formData.email}
                onChange={(e) => {
                  setFormData({ ...formData, email: e.target.value })
                  if (formError) setFormError('')
                }}
                autoComplete="new-password"
                required
              />
            </div>

            {/* Password Field */}
            <div className="form-field-item">
              <label htmlFor="admin-password">
                {editingAdmin ? 'Password (Leave blank to keep unchanged)' : <>Password <span style={{ color: '#ef4444' }}>*</span></>}
              </label>
              <input
                id="admin-password"
                name="admin_password_field"
                type="password"
                placeholder={editingAdmin ? "Enter New Password (optional)" : "Enter Password (e.g. Admin@123)"}
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value })
                  if (formError) setFormError('')
                }}
                autoComplete="new-password"
                required={!editingAdmin}
              />
            </div>

            {/* Phone Field */}
            <div className="form-field-item">
              <label htmlFor="admin-phone">Phone Number <span style={{ color: '#ef4444' }}>*</span></label>
              <input
                id="admin-phone"
                name="admin_phone_field"
                type="tel"
                placeholder="Enter 10-digit Phone Number (e.g. 9876543210)"
                value={formData.phone}
                maxLength={10}
                onChange={(e) => {
                  const rawVal = e.target.value
                  const digitsOnly = rawVal.replace(/\D/g, '').slice(0, 10)
                  if (rawVal && rawVal !== digitsOnly) {
                    setPhoneError('Only digits (0-9) are allowed for Phone Number.')
                  } else {
                    setPhoneError('')
                  }
                  setFormData({ ...formData, phone: digitsOnly })
                  if (formError) setFormError('')
                }}
                autoComplete="off"
                required
              />
              {phoneError && (
                <span style={{ color: '#DC2626', fontSize: '12px', marginTop: '4px', display: 'block', fontWeight: '500' }}>
                  ⚠️ {phoneError}
                </span>
              )}
            </div>

            {/* Gender Field */}
            <div className="form-field-item">
              <label htmlFor="admin-gender">Gender <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="admin-gender"
                name="admin_gender_field"
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                required
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Role Field */}
            <div className="form-field-item">
              <label htmlFor="admin-role">Role <span style={{ color: '#ef4444' }}>*</span></label>
              <select
                id="admin-role"
                name="admin_role_field"
                value={formData.role || 'ADMIN'}
                onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                required
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                <option value="MANAGER">MANAGER</option>
                <option value="EDITOR">EDITOR</option>
              </select>
            </div>

            <div className="status-toggle-wrapper">
              <div
                className={`status-toggle-container ${formData.isActive ? 'active' : ''}`}
                onClick={() => setFormData(prev => ({ ...prev, isActive: !prev.isActive }))}
              >
                <div className="status-toggle-pill">
                  <span className="status-toggle-text">
                    {formData.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Buttons Row */}
          <div className="form-actions-row">
            <button
              type="button"
              className="btn-cancel-red"
              onClick={() => {
                setFormError('')
                setIsAdding(false)
                setEditingAdmin(null)
              }}
              disabled={formLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-add-green"
              disabled={formLoading}
            >
              {formLoading
                ? (editingAdmin ? 'Saving Changes...' : 'Creating Admin...')
                : (editingAdmin ? 'Save Changes' : 'Add Admin')}
            </button>
          </div>
        </form>
      </div>
    )
  }

  if (viewedAdmin) {
    // Admin profile details view
    return (
      <div className="admin-profile-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {/* Header section with back chevron button */}
        <div className="form-workspace-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button
              className="back-circle-btn"
              aria-label="Back to Admin list"
              onClick={() => {
                setProfileError(null)
                setViewedAdmin(null)
              }}
            >
              <ArrowLeft style={{ width: '18px', height: '18px' }} />
            </button>
            <h2>Admins Profile</h2>
          </div>
          {profileLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#64748b', fontSize: '13px' }}>
              <RotateCw style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
              <span>Fetching latest profile...</span>
            </div>
          )}
        </div>

        {profileError && (
          <div style={{
            backgroundColor: '#FEF2F2',
            border: '1px solid #F87171',
            color: '#DC2626',
            padding: '12px 16px',
            borderRadius: '8px',
            fontSize: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <span>⚠️ {profileError}</span>
            <button
              onClick={() => handleViewAdmin(viewedAdmin)}
              style={{
                backgroundColor: '#DC2626',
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
        )}

        {/* Profile Card details */}
        <div className="admin-profile-card">
          <div className="admin-profile-row">
            <div className="admin-profile-left">
              <AdminAvatar admin={viewedAdmin} size="profile" />
              <div className="admin-profile-info">
                <h3>{viewedAdmin.name}</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span className={`vendor-badge ${viewedAdmin.approval}`} style={{ textTransform: 'capitalize' }}>
                    {viewedAdmin.approval}
                  </span>
                  <span
                    className={`admin-status-badge clickable ${viewedAdmin.status}`}
                    style={{ width: 'fit-content', cursor: 'pointer' }}
                    onClick={() => handleRequestToggleStatus(viewedAdmin.id)}
                    title="Click to toggle status"
                  >
                    {viewedAdmin.status}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {viewedAdmin.approval !== 'approved' && (
                <button
                  className="btn-profile-edit"
                  style={{ backgroundColor: '#f0fdf4', color: '#16a34a', borderColor: '#bbf7d0', display: 'flex', alignItems: 'center', gap: '6px' }}
                  disabled={approvingAdminId === viewedAdmin.id}
                  onClick={() => handleApproveAdmin(viewedAdmin)}
                >
                  <CheckCircle2 style={{ width: '16px', height: '16px' }} />
                  {approvingAdminId === viewedAdmin.id ? 'Approving...' : 'Approve'}
                </button>
              )}
              {viewedAdmin.approval !== 'rejected' && (
                <button
                  className="btn-profile-edit"
                  style={{ backgroundColor: '#fef2f2', color: '#dc2626', borderColor: '#fecaca', display: 'flex', alignItems: 'center', gap: '6px' }}
                  disabled={rejectingAdminId === viewedAdmin.id}
                  onClick={() => handleRejectAdmin(viewedAdmin)}
                >
                  <XCircle style={{ width: '16px', height: '16px' }} />
                  {rejectingAdminId === viewedAdmin.id ? 'Rejecting...' : 'Reject'}
                </button>
              )}
              <button
                className="btn-profile-edit"
                style={{ backgroundColor: '#f0fdf4', color: '#166534', borderColor: '#bbf7d0', display: 'flex', alignItems: 'center', gap: '6px' }}
                onClick={() => handleOpenPermissions(viewedAdmin)}
              >
                <Key style={{ width: '16px', height: '16px' }} />
                Permissions
              </button>
              <button
                className="btn-profile-edit"
                onClick={() => handleOpenEdit(viewedAdmin)}
              >
                <Edit style={{ width: '16px', height: '16px' }} />
                Edit
              </button>
            </div>
          </div>

          <div className="admin-details-fields-grid">
            <div className="admin-detail-item">
              <span className="label">Name</span>
              <span className="value">{viewedAdmin.name}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Email Address</span>
              <span className="value">{viewedAdmin.email}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Phone</span>
              <span className="value">{viewedAdmin.phone || 'N/A'}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Gender</span>
              <span className="value">{viewedAdmin.gender || 'Select'}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Role</span>
              <span className="value">{viewedAdmin.role || 'ADMIN'}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Approval Status</span>
              <span className="value" style={{ textTransform: 'capitalize' }}>{viewedAdmin.approval}</span>
            </div>
            {viewedAdmin.adminRejectionReason && (
              <div className="admin-detail-item" style={{ gridColumn: 'span 2' }}>
                <span className="label">Rejection Reason</span>
                <span className="value" style={{ color: '#dc2626', fontWeight: '600' }}>{viewedAdmin.adminRejectionReason}</span>
              </div>
            )}
            <div className="admin-detail-item">
              <span className="label">Joined Date</span>
              <span className="value">{viewedAdmin.joinedDate || 'N/A'}</span>
            </div>
            <div className="admin-detail-item">
              <span className="label">Last Login</span>
              <span className="value">{viewedAdmin.lastLogin || 'N/A'}</span>
            </div>
          </div>
        </div>

        {/* Two-column lists bottom section */}
        <div className="dashboard-grid-columns">
          {/* Activity Log Card */}
          <div className="dashboard-card-panel">
            <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
              <h2 className="panel-title" style={{ fontSize: '16px' }}>Activity log</h2>
            </div>

            <div className="activities-list">
              {viewedAdmin.activities && viewedAdmin.activities.length > 0 ? (
                viewedAdmin.activities.map((act) => (
                  <div key={act.id} className="activity-item" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <div className="activity-title" style={{ fontSize: '14px', fontWeight: '600' }}>{act.title}</div>
                      <span className="activity-log-green-tag">{act.description}</span>
                    </div>
                    <div className="activity-timestamp" style={{ fontSize: '11px', color: '#90a4ae', flexShrink: 0 }}>
                      {formatElapsedTime(act.timestamp || act.createdAt, act.time)}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ textAlign: 'center', padding: '16px', color: '#90a4ae', fontSize: '13px' }}>
                  No recent activities logged.
                </div>
              )}
            </div>
          </div>

          {/* Login History Card */}
          <div className="history-logs-card">
            <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
              <h2 className="panel-title" style={{ fontSize: '16px' }}>Login History</h2>
            </div>

            <div className="activities-list">
              {viewedAdmin.loginHistory && viewedAdmin.loginHistory.length > 0 ? (
                viewedAdmin.loginHistory.map((hist) => (
                  <div key={hist.id} className="activity-item" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', fontWeight: '600', color: '#37474f' }}>{hist.event}</span>
                    <span style={{ fontSize: '12px', color: '#78909c' }}>{hist.timestamp}</span>
                  </div>
                ))
              ) : (
                <div style={{ textAlign: 'center', padding: '16px', color: '#90a4ae', fontSize: '13px' }}>
                  No login history found.
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    )
  }

  // Default List View
  const stats = [
    {
      id: 'total',
      filterType: 'status',
      filterVal: 'all',
      label: 'Total Admins',
      value: summary.totalAdmins,
      icon: Users,
      background: '#ffecb3',
      color: '#3b82f6',
    },
    {
      id: 'active',
      filterType: 'status',
      filterVal: 'active',
      label: 'Active Admins',
      value: summary.activeAdmins,
      icon: UserCheck,
      background: '#c8e6c9',
      color: '#2ecc71',
    },
    {
      id: 'inactive',
      filterType: 'status',
      filterVal: 'inactive',
      label: 'Inactive Admins',
      value: summary.inactiveAdmins,
      icon: UserMinus,
      background: '#ffcdd2',
      color: '#f43f5e',
    },
    {
      id: 'pending',
      filterType: 'approval',
      filterVal: 'pending',
      label: 'Pending Approval',
      value: summary.pendingApproval,
      icon: Clock,
      background: '#fff3e0',
      color: '#f59e0b',
    },
  ]

  return (
    <div className="admins-management-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Title Header with Add and Refresh buttons */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', marginBottom: '4px' }}>Admins</h1>
          <p style={{ color: '#607d8b', fontSize: '13px' }}>
            Manage and Monitor all administrator who have access to the system.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            className="edit-profile-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 16px',
              backgroundColor: '#f8fafc',
              color: '#334155',
              border: '1px solid #cbd5e1',
              cursor: loading ? 'not-allowed' : 'pointer'
            }}
            onClick={fetchAdmins}
            disabled={loading}
            title="Refresh list"
          >
            <RotateCw style={{ width: '16px', height: '16px', animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button
            className="edit-profile-btn"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}
            onClick={handleOpenAdd}
          >
            <Plus style={{ width: '16px', height: '16px' }} />
            Add New Admin
          </button>
        </div>
      </div>

      {fetchError && (
        <div style={{
          backgroundColor: '#FEF2F2',
          border: '1px solid #F87171',
          color: '#DC2626',
          padding: '12px 16px',
          borderRadius: '8px',
          fontSize: '14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <span>⚠️ {fetchError}</span>
          <button
            onClick={fetchAdmins}
            style={{
              backgroundColor: '#DC2626',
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
      )}

      {/* Stats Cards Row */}
      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {stats.map((stat) => {
          const Icon = stat.icon
          const isActive = stat.filterType === 'approval'
            ? approvalFilter === stat.filterVal
            : (statusFilter === stat.filterVal && approvalFilter === 'all')
          return (
            <div
              key={stat.id}
              className={`stat-card clickable ${isActive ? 'active-filter' : ''}`}
              onClick={() => {
                if (stat.filterType === 'approval') {
                  setApprovalFilter(approvalFilter === stat.filterVal ? 'all' : stat.filterVal)
                  setStatusFilter('all')
                } else {
                  setStatusFilter(statusFilter === stat.filterVal ? 'all' : stat.filterVal)
                  setApprovalFilter('all')
                }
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

      {/* Recent Admin Activity Panel */}
      <div className="dashboard-card-panel">
        <div className="panel-header-row" style={{ borderBottom: '1px solid #f1f3f4', paddingBottom: '12px', marginBottom: '16px' }}>
          <h2 className="panel-title" style={{ fontSize: '16px' }}>Recent Admin Activity</h2>
        </div>

        <div className="activities-list">
          {activities.length > 0 ? (
            activities.map((act, index) => (
              <div key={`${act.title}-${act.createdAt}-${index}`} className="activity-item" style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div className="activity-title" style={{ fontSize: '14px', fontWeight: '600' }}>{act.title}</div>
                  <div style={{ fontSize: '12px', color: '#78909c' }}>{act.description}</div>
                </div>
                <div className="activity-timestamp" style={{ fontSize: '12px', color: '#90a4ae', fontWeight: '500' }}>
                  {act.createdAt ? formatElapsedTime(act.createdAt, act.createdAt) : 'N/A'}
                </div>
              </div>
            ))
          ) : (
            <div style={{ textAlign: 'center', padding: '16px', color: '#90a4ae', fontSize: '13px' }}>
              No recent admin activity recorded yet.
            </div>
          )}
        </div>
      </div>

      {/* Admins Table Card */}
      <div className="dashboard-card-panel" style={{ paddingBottom: selectedIds.size > 0 ? '80px' : '24px' }}>
        {/* Table Filters */}
        <div className="table-filter-bar">
          <div className="table-search-wrapper">
            <Search />
            <input
              type="text"
              placeholder="Search Admin..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <select
              className="status-select"
              value={approvalFilter}
              onChange={(e) => {
                setApprovalFilter(e.target.value)
                setCurrentPage(1)
              }}
            >
              <option value="all">All Approval Status</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>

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
            </select>
          </div>
        </div>

        {/* Admins Table */}
        <div className="admins-table-wrapper">
          <table className="admins-table">
            <thead>
              <tr>
                <CheckboxColumnHeader
                  items={adminsList}
                  getId={(a) => a.id || a._id}
                  selectedIds={selectedIds}
                  onSelectAll={setSelectedIds}
                  selectAllLabel="Select All Admins"
                />
                <th style={{ width: '60px', textAlign: 'center' }}>Sr.No.</th>
                <th>Admins Name</th>
                <th>Email</th>
                <th>Mobile</th>
                <th>Joined On</th>
                <th>Last Login</th>
                <th>Approval</th>
                <th>Status</th>
                <th style={{ width: '80px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
                      <RotateCw style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} />
                      <span>Loading administrators...</span>
                    </div>
                  </td>
                </tr>
              ) : adminsList.length > 0 ? (
                adminsList.map((admin, idx) => (
                  <tr key={admin.serialNumber || admin.id || idx}>
                    <CheckboxColumnCell
                      item={admin}
                      getId={(a) => a.id || a._id}
                      selectedIds={selectedIds}
                      onRowChange={setSelectedIds}
                    />
                    <td style={{ textAlign: 'center', fontWeight: '500', color: '#64748b' }}>
                      {admin.serialNumber}
                    </td>
                    <td>
                      <div className="table-admin-name-cell">
                        <AdminAvatar admin={admin} size="table" />
                        <span
                          className="table-link-name"
                          onClick={() => handleViewAdmin(admin)}
                        >
                          {admin.fullName || admin.name}
                        </span>
                      </div>
                    </td>
                    <td>{admin.email}</td>
                    <td>{admin.mobile || 'N/A'}</td>
                    <td>{admin.joinedOn || 'N/A'}</td>
                    <td>{admin.lastLogin || 'N/A'}</td>
                    <td>
                      <span className={`vendor-badge ${admin.approval}`} style={{ textTransform: 'capitalize' }}>
                        {({ PENDING: 'Pending', APPROVED: 'Approved', REJECTED: 'Rejected' })[String(admin.approvalStatus).toUpperCase()] || admin.approvalStatus || 'N/A'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`admin-status-badge ${admin.id ? 'clickable' : ''} ${admin.status}`}
                        onClick={() => admin.id && handleRequestToggleStatus(admin.id)}
                        title={admin.id ? 'Click to toggle status' : 'Status change is unavailable without an API identifier'}
                      >
                        {({ ACTIVE: 'Active', INACTIVE: 'Inactive' })[String(admin.apiStatus).toUpperCase()] || admin.apiStatus || 'N/A'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', justifyContent: 'center' }}>
                        <div className="action-menu-wrapper">
                          <button
                            className="table-action-btn"
                            aria-label="Open Actions"
                            disabled={!admin.id}
                            title={!admin.id ? 'Admin actions are unavailable without an API identifier' : 'Open Actions'}
                            onClick={(e) => {
                              e.stopPropagation()
                              setActiveActionMenuId(activeActionMenuId === admin.id ? null : admin.id)
                            }}
                          >
                            <MoreVertical style={{ width: '16px', height: '16px' }} />
                          </button>

                          {/* Action Context Menu */}
                          {activeActionMenuId === admin.id && (
                            <div className="action-menu-dropdown" onClick={(e) => e.stopPropagation()}>
                              {admin.approval !== 'approved' && (
                                <button
                                  className="action-dropdown-item"
                                  style={{ color: '#16a34a' }}
                                  disabled={approvingAdminId === admin.id}
                                  onClick={() => {
                                    handleApproveAdmin(admin)
                                    setActiveActionMenuId(null)
                                  }}
                                >
                                  <CheckCircle2 style={{ width: '14px', height: '14px' }} />
                                  <span>{approvingAdminId === admin.id ? 'Approving...' : 'Approve'}</span>
                                </button>
                              )}
                              {admin.approval !== 'rejected' && (
                                <button
                                  className="action-dropdown-item"
                                  style={{ color: '#dc2626' }}
                                  disabled={rejectingAdminId === admin.id}
                                  onClick={() => {
                                    handleRejectAdmin(admin)
                                    setActiveActionMenuId(null)
                                  }}
                                >
                                  <XCircle style={{ width: '14px', height: '14px' }} />
                                  <span>{rejectingAdminId === admin.id ? 'Rejecting...' : 'Reject'}</span>
                                </button>
                              )}
                              <button
                                className="action-dropdown-item"
                                onClick={() => {
                                  handleRequestToggleStatus(admin.id)
                                  setActiveActionMenuId(null)
                                }}
                              >
                                {admin.status === 'active' ? (
                                  <>
                                    <UserMinus style={{ width: '14px', height: '14px', color: '#dc2626' }} />
                                    <span>Deactivate</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck style={{ width: '14px', height: '14px', color: '#16a34a' }} />
                                    <span>Activate</span>
                                  </>
                                )}
                              </button>
                              <button
                                className="action-dropdown-item"
                                onClick={() => {
                                  handleOpenPermissions(admin)
                                  setActiveActionMenuId(null)
                                }}
                              >
                                <Key style={{ width: '14px', height: '14px', color: '#166534' }} />
                                Permissions
                              </button>
                              <button
                                className="action-dropdown-item"
                                onClick={() => {
                                  handleOpenEdit(admin)
                                  setActiveActionMenuId(null)
                                }}
                              >
                                <Edit style={{ width: '14px', height: '14px' }} />
                                Edit
                              </button>
                              <button
                                className="action-dropdown-item delete"
                                onClick={() => {
                                  setDeletingAdminId(admin.id)
                                  setActiveActionMenuId(null)
                                }}
                              >
                                <Trash2 style={{ width: '14px', height: '14px' }} />
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '32px', color: '#90a4ae' }}>
                    {fetchError ? 'Unable to load administrators.' : 'No administrators found matching criteria.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer: records info, per-page dropdown, pagination, bulk actions */}
        <RecordListControls
          items={adminsList}
          getId={(a) => a.id || a._id}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          page={pagination.page}
          totalPages={pagination.totalPages}
          totalItems={pagination.total}
          limit={pagination.limit || itemsPerPage}
          onPageChange={setCurrentPage}
          onLimitChange={setItemsPerPage}
          onDeleteSelected={handleBulkDeleteConfirm}
          onActivate={(ids) => handleBulkStatusChange('active')}
          onDeactivate={(ids) => handleBulkStatusChange('inactive')}
          showActivate
          showDeactivate
          showDelete
          loading={loading}
          labelPlural="admins"
          deleteConfirmTitle="Delete Selected Admins"
          deleteConfirmSubtitle={(n) => `Are you sure you want to delete the ${n} selected admin accounts? This action cannot be undone.`}
        />
      </div>

      {/* Edit Modal Overlay */}
      {editingAdmin && !isAdding && (
        <div className="modal-overlay" onClick={() => !editLoading && setEditingAdmin(null)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #f1f3f4', paddingBottom: '12px' }}>
              <h2 className="modal-title" style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>Edit Admin Details</h2>
              <button
                style={{ background: 'none', border: 'none', cursor: editLoading ? 'not-allowed' : 'pointer', color: '#78909c', display: 'flex', padding: '4px' }}
                onClick={() => !editLoading && setEditingAdmin(null)}
                disabled={editLoading}
                aria-label="Close modal"
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {editError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '10px 14px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                ⚠️ {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="modal-form">
              <div className="modal-field">
                <label htmlFor="edit-name">Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  id="edit-name"
                  type="text"
                  value={editingAdmin.name}
                  onChange={(e) => setEditingAdmin({ ...editingAdmin, name: e.target.value })}
                  required
                  disabled={editLoading}
                />
              </div>

              <div className="modal-field">
                <label htmlFor="edit-email">Email Address <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  id="edit-email"
                  type="email"
                  value={editingAdmin.email}
                  onChange={(e) => setEditingAdmin({ ...editingAdmin, email: e.target.value })}
                  required
                  disabled={editLoading}
                />
              </div>

              <div className="modal-field">
                <label htmlFor="edit-phone">Phone</label>
                <input
                  id="edit-phone"
                  type="tel"
                  placeholder="e.g. 9876543211"
                  value={editingAdmin.phone}
                  onChange={(e) => setEditingAdmin({ ...editingAdmin, phone: e.target.value })}
                  disabled={editLoading}
                />
              </div>

              <div className="modal-field">
                <label htmlFor="edit-gender">Gender</label>
                <select
                  id="edit-gender"
                  value={editingAdmin.gender || 'Male'}
                  onChange={(e) => setEditingAdmin({ ...editingAdmin, gender: e.target.value })}
                  disabled={editLoading}
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="modal-field">
                <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-dark)', marginBottom: '4px', display: 'block' }}>Status</span>
                <div
                  className={`status-toggle-container ${editingAdmin.isActive ? 'active' : ''}`}
                  onClick={() => !editLoading && setEditingAdmin(prev => ({ ...prev, isActive: !prev.isActive }))}
                  style={{ opacity: editLoading ? 0.7 : 1, cursor: editLoading ? 'not-allowed' : 'pointer' }}
                >
                  <div className="status-toggle-pill">
                    <span className="status-toggle-text">
                      {editingAdmin.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="modal-buttons" style={{ marginTop: '20px', gap: '12px' }}>
                <button
                  type="button"
                  className="btn-cancel-red"
                  style={{ width: '50%', padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#64748b', cursor: editLoading ? 'not-allowed' : 'pointer' }}
                  onClick={() => setEditingAdmin(null)}
                  disabled={editLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="save-changes-btn"
                  disabled={editLoading}
                  style={{
                    width: '50%',
                    padding: '12px 24px',
                    backgroundColor: '#8b5cf6',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: editLoading ? 'not-allowed' : 'pointer',
                    fontFamily: 'var(--admin-font)',
                    opacity: editLoading ? 0.7 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  {editLoading && <RotateCw style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                  {editLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Permissions Modal Overlay */}
      {permissionAdmin && (
        <div className="modal-overlay" onClick={() => !permissionLoading && setPermissionAdmin(null)}>
          <div
            className="modal-box"
            style={{ maxWidth: '750px', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #f1f3f4', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#e8f5e9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2e7d32' }}>
                  <Key size={20} />
                </div>
                <div>
                  <h2 className="modal-title" style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>
                    Assign Permissions
                  </h2>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    Admin: <strong>{permissionAdmin.name}</strong> ({permissionAdmin.email})
                  </span>
                </div>
              </div>
              <button
                style={{ background: 'none', border: 'none', cursor: permissionLoading ? 'not-allowed' : 'pointer', color: '#78909c', display: 'flex', padding: '4px' }}
                onClick={() => !permissionLoading && setPermissionAdmin(null)}
                disabled={permissionLoading}
                aria-label="Close modal"
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {/* Quick Controls */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', cursor: 'pointer', fontWeight: '600' }}
                  onClick={() => handleToggleAllPermissions(true)}
                  disabled={permissionLoading}
                >
                  <CheckSquare size={14} />
                  Select All
                </button>
                <button
                  type="button"
                  style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '5px 10px', fontSize: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', cursor: 'pointer', fontWeight: '600' }}
                  onClick={() => handleToggleAllPermissions(false)}
                  disabled={permissionLoading}
                >
                  <Square size={14} />
                  Clear All
                </button>
              </div>
            </div>

            {/* Feedback Alerts */}
            {permissionSuccessMsg && (
              <div style={{
                backgroundColor: '#ECFDF5',
                border: '1px solid #6EE7B7',
                color: '#065F46',
                padding: '10px 14px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <CheckCircle size={16} />
                <span>{permissionSuccessMsg}</span>
              </div>
            )}

            {permissionError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '10px 14px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                ⚠️ {permissionError}
              </div>
            )}

            {/* Module Permissions Grid */}
            <form onSubmit={handleSavePermissions} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div style={{ flex: 1, overflowY: 'auto', paddingRight: '6px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {PERMISSION_MODULES.map((mod) => {
                  const currentModPerms = adminPermissions[mod.key] || {}
                  const activeCount = mod.actions.filter(a => currentModPerms[a]).length
                  const allActive = activeCount === mod.actions.length

                  return (
                    <div
                      key={mod.key}
                      style={{
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '12px',
                        backgroundColor: '#ffffff'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', paddingBottom: '6px', borderBottom: '1px solid #f1f5f9' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Shield size={16} color="#166534" />
                          <strong style={{ fontSize: '14px', color: '#1e293b' }}>{mod.label}</strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const newStatus = !allActive
                            setAdminPermissions(prev => ({
                              ...prev,
                              [mod.key]: mod.actions.reduce((acc, a) => ({ ...acc, [a]: newStatus }), {})
                            }))
                          }}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: allActive ? '#059669' : '#64748b',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                        >
                          {allActive ? 'Deselect Module' : 'Select All'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {mod.actions.map((act) => {
                          const isChecked = !!currentModPerms[act]
                          return (
                            <label
                              key={act}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                padding: '5px 10px',
                                borderRadius: '6px',
                                border: isChecked ? '1px solid #a3cc66' : '1px solid #e2e8f0',
                                backgroundColor: isChecked ? '#f7fee7' : '#f8fafc',
                                color: isChecked ? '#365314' : '#64748b',
                                fontSize: '12px',
                                fontWeight: isChecked ? '600' : '500',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleTogglePermissionAction(mod.key, act)}
                                disabled={permissionLoading}
                                style={{ cursor: 'pointer', accentColor: '#65a30d' }}
                              />
                              <span>{act}</span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Action Buttons */}
              <div className="modal-buttons" style={{ marginTop: '16px', gap: '10px', paddingTop: '12px', borderTop: '1px solid #f1f3f4', display: 'flex', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn-cancel-red"
                  style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#64748b', cursor: permissionLoading ? 'not-allowed' : 'pointer' }}
                  onClick={() => setPermissionAdmin(null)}
                  disabled={permissionLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="save-changes-btn"
                  disabled={permissionLoading}
                  style={{
                    flex: 1,
                    padding: '12px 20px',
                    backgroundColor: '#a3cc66',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: '600',
                    cursor: permissionLoading ? 'not-allowed' : 'pointer',
                    opacity: permissionLoading ? 0.7 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px'
                  }}
                >
                  {permissionLoading ? (
                    <>
                      <RotateCw style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Key style={{ width: '16px', height: '16px' }} />
                      <span>Save Permissions</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal Overlay */}
      {deletingAdminId && (
        <div className="modal-overlay" onClick={() => !deleteLoading && setDeletingAdminId(null)}>
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">Delete Admin</div>
            <div className="delete-modal-subtitle">Are you sure you want to delete this administrator? This action cannot be undone.</div>

            {deleteError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '8px 12px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                ⚠️ {deleteError}
              </div>
            )}

            <div className="delete-modal-buttons">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => {
                  setDeleteError('')
                  setDeletingAdminId(null)
                }}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleDeleteConfirm}
                disabled={deleteLoading}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  opacity: deleteLoading ? 0.7 : 1,
                  cursor: deleteLoading ? 'not-allowed' : 'pointer'
                }}
              >
                {deleteLoading && <RotateCw style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                {deleteLoading ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Status Toggle Confirmation Modal Overlay */}
      {statusConfirmAdmin && (
        <div className="modal-overlay" onClick={() => !statusToggleLoading && setStatusConfirmAdmin(null)}>
          <div className="delete-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-title">
              {statusConfirmAdmin.action === 'deactivate' ? 'Deactivate Admin' : 'Activate Admin'}
            </div>
            <div className="delete-modal-subtitle" style={{ fontSize: '14px', lineHeight: '1.5', color: '#4b5563', margin: '12px 0 20px 0' }}>
              Are you sure you want to {statusConfirmAdmin.action} this admin?
            </div>

            {statusToggleError && (
              <div style={{
                backgroundColor: '#FEF2F2',
                border: '1px solid #F87171',
                color: '#DC2626',
                padding: '8px 12px',
                borderRadius: '6px',
                marginBottom: '16px',
                fontSize: '13px',
                fontWeight: '500'
              }}>
                ⚠️ {statusToggleError}
              </div>
            )}

            <div className="delete-modal-buttons">
              <button
                type="button"
                className="btn-delete-cancel"
                onClick={() => {
                  setStatusToggleError('')
                  setStatusConfirmAdmin(null)
                }}
                disabled={statusToggleLoading}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-delete-confirm"
                onClick={handleConfirmToggleStatus}
                disabled={statusToggleLoading}
                style={{
                  backgroundColor: statusConfirmAdmin.action === 'deactivate' ? '#e11d48' : '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  opacity: statusToggleLoading ? 0.7 : 1,
                  cursor: statusToggleLoading ? 'not-allowed' : 'pointer'
                }}
              >
                {statusToggleLoading && <RotateCw style={{ width: '14px', height: '14px', animation: 'spin 1s linear infinite' }} />}
                {statusToggleLoading
                  ? (statusConfirmAdmin.action === 'deactivate' ? 'Deactivating...' : 'Activating...')
                  : (statusConfirmAdmin.action === 'deactivate' ? 'Yes, Deactivate' : 'Yes, Activate')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminsManagement

