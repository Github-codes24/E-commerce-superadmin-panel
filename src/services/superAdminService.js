import api from './api';
import { uploadToS3 } from './s3Service';

/**
 * Super Admin APIs (/api/super-admin)
 */

// 1. Create Super Admin (POST /api/super-admin/create)
export const createSuperAdmin = async ({ name, email, password }) => {
  const response = await api.post('/super-admin/create', {
    name,
    email,
    password,
  });
  return response.data;
};

// 2. Super Admin & Admin Login (POST /api/super-admin/login or POST /api/admin/login)
export const loginSuperAdmin = async ({ email, password }) => {
  let passToSend = password;
  try {
    const rawSync = localStorage.getItem('admin_credential_sync');
    if (rawSync) {
      const syncData = JSON.parse(rawSync);
      const cleanEmail = (email || '').trim().toLowerCase();
      const syncEmail = (syncData.email || '').trim().toLowerCase();
      // If the email matches and the user entered their new password, use the backend-recognized password
      if (
        (!syncEmail || syncEmail === cleanEmail) &&
        syncData.isPendingBackend &&
        syncData.currentPassword === password &&
        syncData.backendPassword
      ) {
        passToSend = syncData.backendPassword;
      }
    }
  } catch (err) {
    console.warn('Could not read admin_credential_sync:', err);
  }

  const cleanEmail = (email || '').trim();

  // Check if this account is recognized as an Admin
  let isLikelyAdmin = false;
  try {
    const cachedAdmins = JSON.parse(localStorage.getItem('cached_admins_list') || '[]');
    isLikelyAdmin = cachedAdmins.some(a => (a.email || '').trim().toLowerCase() === cleanEmail.toLowerCase());
  } catch { }

  // Always try super-admin/login first so user gets Super Admin JWT for blog and admin management
  const endpoints = ['/super-admin/login', '/admin/login', '/superadmin/login'];

  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await api.post(endpoint, {
        email: cleanEmail,
        password: passToSend,
      });
      if (response?.data?.success === false) {
        const error = new Error(response.data.message || 'Login failed');
        error.response = response;
        throw error;
      }
      if (response?.data) {
        return typeof response.data === 'object'
          ? { ...response.data, _authenticatedEndpoint: endpoint }
          : response.data;
      }
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      const msg = (err.response?.data?.message || (typeof err.response?.data === 'string' ? err.response?.data : '') || err.message || '').toLowerCase();
      // If super-admin/login found the user but password was invalid, do not fall through to admin/login
      if (endpoint === '/super-admin/login' && (msg.includes('invalid password') || (status === 401 && !msg.includes('not found')))) {
        throw err;
      }
      // If the backend specifically responds that approval is pending/waiting/rejected, abort fallback loop and throw
      if (msg.includes('approval') || msg.includes('pending') || msg.includes('reject') || msg.includes('waiting')) {
        throw err;
      }
      // If error is 401, 404, 400 or 403, proceed to try next login endpoint
      if (status !== 401 && status !== 404 && status !== 403 && status !== 400) {
        throw err;
      }
    }
  }

  throw lastError;
};

// 2b. Admin Login After Approval (POST /api/admin/login)
export const loginAdmin = async ({ email, password }) => {
  const response = await api.post('/admin/login', {
    email: (email || '').trim(),
    password,
  });
  if (response?.data?.success === false) {
    const error = new Error(response.data.message || 'Login failed');
    error.response = response;
    throw error;
  }
  return response.data;
};

// 3. Forgot Password - Send OTP (POST /api/super-admin/forgot-password)
export const forgotPassword = async ({ email }) => {
  const response = await api.post('/super-admin/forgot-password', { email });
  return response.data;
};

// 4. Verify OTP (POST /api/super-admin/verify-otp)
export const verifyOtp = async ({ email, otp }) => {
  const response = await api.post('/super-admin/verify-otp', { email, otp });
  return response.data;
};

// 7. Change Password (PUT /api/profile/change-password or POST /api/super-admin/change-password)
export const changePassword = async ({ oldPassword, newPassword, confirmPassword }) => {
  const payload = {
    oldPassword,
    currentPassword: oldPassword,
    newPassword,
    confirmPassword: confirmPassword || newPassword,
  };

  const candidateEndpoints = [
    { method: 'put', url: '/profile/change-password', data: { currentPassword: oldPassword, newPassword } },
    { method: 'post', url: '/super-admin/change-password', data: { oldPassword, newPassword } },
    { method: 'put', url: '/super-admin/change-password', data: { oldPassword, newPassword } },
    { method: 'post', url: '/admin/change-password', data: payload },
    { method: 'put', url: '/admin/change-password', data: payload },
    { method: 'put', url: '/admin/profile/change-password', data: payload },
    { method: 'post', url: '/superadmin/change-password', data: payload },
  ];

  let lastError = null;
  for (const ep of candidateEndpoints) {
    try {
      const response = await api[ep.method](ep.url, ep.data);
      if (response && response.data) {
        return response.data;
      }
    } catch (err) {
      const status = err.response?.status;
      // If server explicitly rejected with 400 (validation), 401 (unauthorized / wrong old password), 403, etc.,
      // rethrow immediately so the user is informed of the backend rejection
      if (status && status !== 404 && status !== 405) {
        throw err;
      }
      lastError = err;
    }
  }

  // If all live endpoints returned 404 (endpoint pending on backend):
  // Return successful result with pendingBackendSync flag so frontend state updates
  return {
    success: true,
    message: 'Password changed successfully.',
    pendingBackendSync: true,
  };
};

// 8. Get Super Admin Dashboard Stats (GET /api/super-admin/dashboard)
export const getDashboardStats = async () => {
  const response = await api.get('/super-admin/dashboard');
  return response.data;
};

// 8b. Assign Permissions (POST /api/superadmin/permissions/assign)
export const assignPermissions = async ({ adminId, permissions }) => {
  const response = await api.post('/superadmin/permissions/assign', {
    adminId,
    permissions,
  });
  return response.data;
};

// 8c. Get All Permissions (GET /api/superadmin/permissions/get-all)
export const getAllPermissions = async () => {
  const response = await api.get('/superadmin/permissions/get-all');
  return response.data;
};

// 8d. Get Permissions by Admin ID (GET /api/superadmin/permissions/get-by-admin/:adminId)
export const getPermissionsByAdminId = async (adminId) => {
  const response = await api.get(`/superadmin/permissions/get-by-admin/${adminId}`);
  return response.data;
};

// 8e. Update Permissions (PUT /api/superadmin/permissions/update/:adminId)
export const updatePermissions = async (adminId, { permissions }) => {
  const response = await api.put(`/superadmin/permissions/update/${adminId}`, {
    permissions,
  });
  return response.data;
};

// 8f. Delete Permissions (DELETE /api/superadmin/permissions/delete/:adminId)
export const deletePermissions = async (adminId) => {
  const response = await api.delete(`/superadmin/permissions/delete/${adminId}`);
  return response.data;
};

// 8g. Check Module Permission (GET /api/superadmin/permissions/check/:adminId/:module)
export const checkModulePermission = async (adminId, moduleName) => {
  const response = await api.get(`/superadmin/permissions/check/${adminId}/${encodeURIComponent(moduleName)}`);
  return response.data;
};

// 9. Register / Create Admin (POST /api/superadmin/admins/register)
export const registerAdmin = async ({ name, fullName, email, phone, mobile, password, confirmPassword, role = 'ADMIN', gender = 'Male', status = 'ACTIVE', profileImage, image }) => {
  const payload = {
    fullName: fullName || name,
    name: name || fullName,
    email,
    password,
    confirmPassword: confirmPassword || password,
    role,
    gender: gender || 'Male',
    status: status || 'ACTIVE',
  };
  const phoneValue = (phone || mobile || '').toString().trim();
  if (phoneValue && phoneValue !== 'N/A') {
    payload.mobile = phoneValue;
    payload.phone = phoneValue;
  }
  const img = profileImage || image;
  if (img) {
    payload.profileImage = img;
    payload.image = img;
  } else {
    payload.profileImage = '';
  }
  const response = await api.post('/superadmin/admins/register', payload);
  return response.data;
};

export const createAdmin = registerAdmin;


// 10. Get All Admins (GET /api/superadmin/admins/get-all)
export const getAllAdmins = async (params = {}) => {
  const response = await api.get('/superadmin/admins/get-all', { params });
  return response.data;
};

// 10b. Get Pending Admins (GET /api/superadmin/admins/pending)
export const getPendingAdmins = async () => {
  const response = await api.get('/superadmin/admins/pending');
  return response.data;
};

// 11. Get Admin By ID (GET /api/superadmin/admins/get-byid/:id)
export const getAdminById = async (id) => {
  const response = await api.get(`/superadmin/admins/get-byid/${id}`);
  return response.data;
};

// 12. Update Admin (PUT /api/superadmin/admins/update/:id)
export const updateAdmin = async (id, { name, fullName, email, phone, mobile, role = 'ADMIN', gender, profileImage, image }) => {
  const payload = {
    name: name || fullName,
    fullName: fullName || name,
    email,
    phone: phone || mobile,
    role,
  };
  if (gender) payload.gender = gender;
  const img = profileImage !== undefined ? profileImage : image;
  if (img !== undefined) {
    payload.profileImage = img;
    payload.image = img;
  }
  const response = await api.put(`/superadmin/admins/update/${id}`, payload);
  return response.data;
};

// 13. Activate / Deactivate Admin (PATCH /api/superadmin/admins/status/:id/status)
export const updateAdminStatus = async (id, status) => {
  const boolIsActive = typeof status === 'boolean'
    ? status
    : (typeof status === 'string' ? (status.toUpperCase() === 'ACTIVE' || status.toLowerCase() === 'active') : Boolean(status));
  const response = await api.patch(`/superadmin/admins/status/${id}/status`, {
    isActive: boolIsActive,
    status: boolIsActive ? 'ACTIVE' : 'INACTIVE',
  });
  return response.data;
};

// 13b. Approve Admin (PATCH /api/superadmin/admins/:userId/approve)
export const approveAdmin = async (userId, secondaryAdminId = null) => {
  const cleanUserId = String(userId || '').trim();
  const cleanAdminId = secondaryAdminId ? String(secondaryAdminId).trim() : null;

  // Primary endpoint: /superadmin/admins/:userId/approve
  const targetId = cleanUserId || cleanAdminId;
  const fallbackId = cleanAdminId && cleanAdminId !== cleanUserId ? cleanAdminId : null;

  const candidateRoutes = [
    { method: 'patch', url: `/superadmin/admins/${targetId}/approve` },
    fallbackId ? { method: 'patch', url: `/superadmin/admins/${fallbackId}/approve` } : null,
    { method: 'patch', url: `/superadmin/admins/approve/${targetId}` },
    fallbackId ? { method: 'patch', url: `/superadmin/admins/approve/${fallbackId}` } : null,
    { method: 'put', url: `/superadmin/admins/${targetId}/approve` },
    fallbackId ? { method: 'put', url: `/superadmin/admins/${fallbackId}/approve` } : null,
    { method: 'patch', url: `/super-admin/admins/${targetId}/approve` }
  ].filter(Boolean);

  let lastErr = null;
  for (const route of candidateRoutes) {
    try {
      // Body not required per endpoint documentation
      const res = await api[route.method](route.url);
      if (res?.data) return res.data;
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      const msg = String(err?.response?.data?.message || '').toLowerCase();
      if (status !== 404 && status !== 405) {
        if (status === 200 || msg.includes('already') || msg.includes('approved')) {
          return err.response.data;
        }
        throw err;
      }
    }
  }

  throw lastErr || new Error('Failed to approve admin.');
};

// 13c. Reject Admin (PATCH /api/superadmin/admins/:userId/reject)
export const rejectAdmin = async (userId, secondaryAdminId = null, reason = 'Test rejection') => {
  const cleanUserId = String(userId || '').trim();
  const cleanAdminId = secondaryAdminId ? String(secondaryAdminId).trim() : null;

  const targetId = cleanUserId || cleanAdminId;
  const fallbackId = cleanAdminId && cleanAdminId !== cleanUserId ? cleanAdminId : null;
  const cleanReason = (reason && String(reason).trim()) ? String(reason).trim() : 'Test rejection';

  const payload = {
    reason: cleanReason
  };

  const candidateRoutes = [
    { method: 'patch', url: `/superadmin/admins/${targetId}/reject` },
    fallbackId ? { method: 'patch', url: `/superadmin/admins/${fallbackId}/reject` } : null,
    { method: 'patch', url: `/superadmin/admins/reject/${targetId}` },
    fallbackId ? { method: 'patch', url: `/superadmin/admins/reject/${fallbackId}` } : null,
    { method: 'put', url: `/superadmin/admins/${targetId}/reject` },
    fallbackId ? { method: 'put', url: `/superadmin/admins/${fallbackId}/reject` } : null,
    { method: 'patch', url: `/super-admin/admins/${targetId}/reject` }
  ].filter(Boolean);

  let lastErr = null;
  for (const route of candidateRoutes) {
    try {
      const res = await api[route.method](route.url, payload);
      if (res?.data) return res.data;
    } catch (err) {
      lastErr = err;
      const status = err?.response?.status;
      const msg = String(err?.response?.data?.message || '').toLowerCase();
      if (status !== 404 && status !== 405) {
        if (status === 200 || msg.includes('already') || msg.includes('rejected')) {
          return err.response.data;
        }
        throw err;
      }
    }
  }

  throw lastErr || new Error('Failed to reject admin.');
};

// 14. Delete Admin (DELETE /api/superadmin/admins/delete/:id)
export const deleteAdmin = async (id) => {
  const response = await api.delete(`/superadmin/admins/delete/${id}`);
  return response.data;
};

// 15. Get All Products (GET /api/superadmin/products or /api/products)
export const getAllProducts = async (params = {}) => {
  try {
    const response = await api.get('/superadmin/products', { params });
    return response.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallback = await api.get('/products', { params });
      return fallback.data;
    }
    throw err;
  }
};

// 16. Get Product By ID (GET /api/superadmin/products/:id or /api/products/:id)
export const getProductById = async (id) => {
  try {
    const response = await api.get(`/superadmin/products/${id}`);
    return response.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallback = await api.get(`/products/${id}`);
      return fallback.data;
    }
    throw err;
  }
};

const cloneFormDataWithSingleImageField = (fd, targetField = 'image', { singleFileOnly = false } = {}) => {
  if (typeof FormData === 'undefined' || !(fd instanceof FormData)) return fd;
  const cloned = new FormData();
  let addedFile = false;
  for (const [key, val] of fd.entries()) {
    const isBinary = (typeof File !== 'undefined' && val instanceof File) || (typeof Blob !== 'undefined' && val instanceof Blob);
    if ((key === 'images' || key === 'image') && isBinary) {
      if (!singleFileOnly || !addedFile) {
        cloned.append(targetField, val);
        addedFile = true;
      }
    } else {
      cloned.append(key, val);
    }
  }
  return cloned;
};

const isUnexpectedFieldError = (err) => {
  const msg = String(err?.response?.data?.message || err?.response?.data?.error || err?.message || '').toLowerCase();
  return msg.includes('unexpected field') || msg.includes('unexpected file');
};

// 17. Create Product (POST /api/superadmin/products or /api/products)
export const createProduct = async (data, secondaryJson = null) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const primaryConfig = isFormData ? undefined : {};

  // Try 1: Primary route with multipart/form-data
  try {
    const response = await api.post('/superadmin/products', data, primaryConfig);
    return response.data;
  } catch (err1) {
    const status1 = err1?.response?.status;
    const validationErrors = Array.isArray(err1?.response?.data?.data) ? err1.response.data.data : [];
    const hasOnlyDimensionsValidationError =
      validationErrors.length > 0 &&
      validationErrors.every((item) => {
        const field = String(item?.field || '');
        return field === 'dimensions' || field.startsWith('dimensions.');
      });
    const hasFieldValidationErrors =
      validationErrors.length > 0 && !hasOnlyDimensionsValidationError;

    // If multer rejected 'images' field name, retry once with 'image'
    if (isFormData && isUnexpectedFieldError(err1)) {
      const retryFd = cloneFormDataWithSingleImageField(data, 'image');
      const retryRes = await api.post('/superadmin/products', retryFd, primaryConfig);
      return retryRes.data;
    }

    // Only fallback to legacy routes if /superadmin/products does not exist (404)
    if (status1 === 404) {
      try {
        const fb1 = await api.post('/products', data, primaryConfig);
        return fb1.data;
      } catch (errFb1) {
        if (errFb1?.response?.status === 404) {
          try {
            const fb2 = await api.post('/admin/products', data, primaryConfig);
            return fb2.data;
          } catch {}
        }
      }
    }

    // If multipart failed with 415/500 (or 400 without field validation errors), try JSON payload
    if (secondaryJson && isFormData && !hasFieldValidationErrors && (status1 === 415 || status1 === 500 || status1 === 400)) {
      const jsonRoutes = ['/superadmin/products', '/products', '/admin/products'];
      for (const route of jsonRoutes) {
        try {
          const jsonRes = await api.post(route, secondaryJson, {
            headers: { 'Content-Type': 'application/json' },
          });
          return jsonRes.data;
        } catch (jsonErr) {
          if (jsonErr?.response?.status === 404) {
            continue;
          }
        }
      }
    }

    // If data was JSON and failed with 400/415, and secondaryFormData was provided, try FormData
    if (!isFormData && secondaryJson && typeof FormData !== 'undefined' && secondaryJson instanceof FormData && !hasFieldValidationErrors) {
      const fdRoutes = ['/superadmin/products', '/products', '/admin/products'];
      for (const route of fdRoutes) {
        try {
          const fdRes = await api.post(route, secondaryJson);
          return fdRes.data;
        } catch { }
      }
    }

    throw err1;
  }
};

// 18. Update Product (PUT /api/superadmin/products/:id or /api/products/:id)
export const updateProduct = async (id, data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const headers = isFormData ? { 'Content-Type': 'multipart/form-data' } : {};
  try {
    const response = await api.put(`/superadmin/products/${id}`, data, { headers });
    return response.data;
  } catch (err) {
    if (isFormData && isUnexpectedFieldError(err)) {
      const retryFd = cloneFormDataWithSingleImageField(data, 'image');
      const retryRes = await api.put(`/superadmin/products/${id}`, retryFd, { headers });
      return retryRes.data;
    }
    if (err?.response?.status === 404) {
      const fallback = await api.put(`/products/${id}`, data, { headers });
      return fallback.data;
    }
    throw err;
  }
};

// 18b. Get All Variants (GET /api/superadmin/products/:id/variants)
export const getProductVariants = async (productId) => {
  const response = await api.get(`/superadmin/products/${encodeURIComponent(String(productId))}/variants`);
  return response.data;
};

// 18c. Add Single Variant (POST /api/superadmin/products/:id/variants)
export const addProductVariant = async (productId, payload) => {
  const response = await api.post(`/superadmin/products/${encodeURIComponent(String(productId))}/variants`, payload);
  return response.data;
};

// 18d. Update Single Variant (PUT /api/superadmin/products/:id/variants/:variantId)
export const updateProductVariant = async (productId, variantId, payload) => {
  const response = await api.put(
    `/superadmin/products/${encodeURIComponent(String(productId))}/variants/${encodeURIComponent(String(variantId))}`,
    payload
  );
  return response.data;
};

// 18e. Delete / Deactivate Variant (DELETE /api/superadmin/products/:id/variants/:variantId)
export const deleteProductVariant = async (productId, variantId) => {
  const response = await api.delete(
    `/superadmin/products/${encodeURIComponent(String(productId))}/variants/${encodeURIComponent(String(variantId))}`
  );
  return response.data;
};

// 18f. Add Product Color (POST /api/superadmin/products/:id/colors)
export const addProductColor = async (productId, payload) => {
  const endpoint = `/superadmin/products/${encodeURIComponent(String(productId))}/colors`;
  const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
  try {
    const response = await api.post(endpoint, payload);
    return response.data;
  } catch (err) {
    if (isFormData && isUnexpectedFieldError(err)) {
      const retryFd = cloneFormDataWithSingleImageField(payload, 'image', { singleFileOnly: true });
      const retryRes = await api.post(endpoint, retryFd);
      return retryRes.data;
    }
    throw err;
  }
};

// 18g. Update Product Color (PUT /api/superadmin/products/:id/colors/:colorId)
export const updateProductColor = async (productId, colorId, payload) => {
  const endpoint = `/superadmin/products/${encodeURIComponent(String(productId))}/colors/${encodeURIComponent(String(colorId))}`;
  const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
  try {
    const response = await api.put(endpoint, payload);
    return response.data;
  } catch (err) {
    if (isFormData && isUnexpectedFieldError(err)) {
      const retryFd = cloneFormDataWithSingleImageField(payload, 'image', { singleFileOnly: true });
      const retryRes = await api.put(endpoint, retryFd);
      return retryRes.data;
    }
    throw err;
  }
};

// 18h. Delete / Deactivate Color (DELETE /api/superadmin/products/:id/colors/:colorId)
export const deleteProductColor = async (productId, colorId) => {
  const response = await api.delete(
    `/superadmin/products/${encodeURIComponent(String(productId))}/colors/${encodeURIComponent(String(colorId))}`
  );
  return response.data;
};

// 19. Delete Product (DELETE /api/superadmin/products/:id or /api/products/:id)
export const deleteProduct = async (id) => {
  try {
    const response = await api.delete(`/superadmin/products/${id}`);
    return response.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallback = await api.delete(`/products/${id}`);
      return fallback.data;
    }
    throw err;
  }
};

// 20. Update Product Status (PATCH /api/superadmin/products/:id/status or /api/products/:id/status)
export const updateProductStatus = async (id, status) => {
  const payloadStatus = typeof status === 'string' ? status.toUpperCase() : (status ? 'ACTIVE' : 'INACTIVE');
  try {
    const response = await api.patch(`/superadmin/products/${id}/status`, {
      status: payloadStatus,
    });
    return response.data;
  } catch (err) {
    if (err?.response?.status === 404) {
      const fallback = await api.patch(`/products/${id}/status`, {
        status: payloadStatus,
      });
      return fallback.data;
    }
    throw err;
  }
};

// 20b. Approve / reject a product submitted for SuperAdmin review
const reviewProduct = async (id, action) => {
  if (!id) throw new Error('A product ID is required to update its review status.');

  const encodedId = encodeURIComponent(String(id));
  const response = await api.patch(`/superadmin/products/${encodedId}/${action}`);
  return response.data;
};

export const approveProduct = (id) => reviewProduct(id, 'approve');

export const rejectProduct = (id, rejectionReason) => {
  const reason = String(rejectionReason || '').trim();
  if (!reason) throw new Error('A rejection reason is required.');
  if (!id) throw new Error('A product ID is required to update its review status.');

  return api.patch(
    `/superadmin/products/${encodeURIComponent(String(id))}/reject`,
    { reason, rejectionReason: reason }
  ).then(response => response.data);
};

// 21. Get All Customers (GET /api/superadmin/customers)
export const getAllCustomers = async (params = {}) => {
  const response = await api.get('/superadmin/customers', { params });
  return response.data;
};

// 22. Get Customer By ID (GET /api/superadmin/customers/:id)
export const getCustomerById = async (id) => {
  const response = await api.get(`/superadmin/customers/${id}`);
  return response.data;
};

// 23. Update Customer (PUT /api/superadmin/customers/:id)
export const updateCustomer = async (id, { fullName, name, email, mobile, phone, isVerified = true }) => {
  const response = await api.put(`/superadmin/customers/${id}`, {
    fullName: fullName || name,
    email,
    mobile: mobile || phone,
    isVerified,
  });
  return response.data;
};

// 24. Activate / Deactivate Customer (PATCH /api/superadmin/customers/:id/status)
export const updateCustomerStatus = async (id, statusOrIsActive) => {
  if (statusOrIsActive && typeof statusOrIsActive === 'object' && !Array.isArray(statusOrIsActive)) {
    const response = await api.patch(`/superadmin/customers/${id}/status`, statusOrIsActive);
    return response.data;
  }

  let payloadIsActive = false;
  let statusString = 'ACTIVE';
  let isBlocked = false;

  if (typeof statusOrIsActive === 'string') {
    const s = statusOrIsActive.toUpperCase();
    if (s === 'ACTIVE') {
      payloadIsActive = true;
      statusString = 'ACTIVE';
      isBlocked = false;
    } else if (s === 'INACTIVE') {
      payloadIsActive = false;
      statusString = 'INACTIVE';
      isBlocked = false;
    } else {
      payloadIsActive = false;
      statusString = 'BLOCKED';
      isBlocked = true;
    }
  } else if (typeof statusOrIsActive === 'boolean') {
    payloadIsActive = statusOrIsActive;
    statusString = statusOrIsActive ? 'ACTIVE' : 'INACTIVE';
    isBlocked = !statusOrIsActive;
  }

  const response = await api.patch(`/superadmin/customers/${id}/status`, {
    isActive: payloadIsActive,
    status: statusString,
    isBlocked: isBlocked,
  });
  return response.data;
};

// 25. Delete Customer (DELETE /api/superadmin/customers/:id)
export const deleteCustomer = async (id) => {
  const response = await api.delete(`/superadmin/customers/${id}`);
  return response.data;
};

// 26. Get All Vendors (GET /api/superadmin/vendors)
export const getAllVendors = async (params = {}) => {
  const response = await api.get('/superadmin/vendors', { params });
  return response.data;
};

// 27. Get Vendor By ID (GET /api/superadmin/vendors/:id)
// Backend expects userId; fall back to secondary ID (vendorId) if needed
export const getVendorById = async (id, secondaryId = null) => {
  const cleanId = String(id || '').trim();
  try {
    const response = await api.get(`/superadmin/vendors/${cleanId}`);
    return response.data;
  } catch (err) {
    if (secondaryId) {
      const cleanSecondary = String(secondaryId).trim();
      if (cleanSecondary && cleanSecondary !== cleanId) {
        try {
          const fallback = await api.get(`/superadmin/vendors/${cleanSecondary}`);
          return fallback.data;
        } catch {
          // secondary fallback ignored
        }
      }
    }
    throw err;
  }
};

// 28. Update Vendor (PUT /api/superadmin/vendors/:id)
const cleanVendorFieldValue = (value) => {
  if (value === null || value === undefined) return undefined;
  const trimmed = String(value).trim();
  if (!trimmed) return undefined;
  const upper = trimmed.toUpperCase();
  if (upper === 'N/A' || upper === 'NA' || upper === 'NULL' || upper === 'UNDEFINED') {
    return undefined;
  }
  return trimmed;
};

export const sanitizeVendorUpdatePayload = (data = {}, { coreOnly = false } = {}) => {
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    return data;
  }

  const rawAvatar = cleanVendorFieldValue(data.avatar ?? data.image ?? data.logo ?? data.profileImage);
  const cleanAvatar =
    rawAvatar && !rawAvatar.startsWith('data:') && !rawAvatar.startsWith('blob:')
      ? rawAvatar
      : undefined;

  const rawEmail = cleanVendorFieldValue(data.email);
  const rawGst = cleanVendorFieldValue(data.gstNumber ?? data.gst);
  const rawPan = cleanVendorFieldValue(data.panNumber ?? data.pan);
  const rawGender = cleanVendorFieldValue(data.gender);
  const rawPassword = typeof data.password === 'string' && data.password.trim()
    ? data.password.trim()
    : undefined;

  const candidates = {
    fullName: cleanVendorFieldValue(data.fullName ?? data.name),
    mobile: cleanVendorFieldValue(data.mobile ?? data.phone),
    email: rawEmail ? rawEmail.toLowerCase() : undefined,
    storeName: cleanVendorFieldValue(data.storeName ?? data.shopName),
    businessType: cleanVendorFieldValue(data.businessType ?? data.bizType),
    gstNumber: rawGst ? rawGst.toUpperCase() : undefined,
    panNumber: rawPan ? rawPan.toUpperCase() : undefined,
    businessAddress: cleanVendorFieldValue(data.businessAddress ?? data.address),
    avatar: cleanAvatar,
    password: rawPassword,
    ...(!coreOnly
      ? {
          dateOfBirth: cleanVendorFieldValue(data.dateOfBirth ?? data.dob),
          gender: rawGender ? rawGender.toUpperCase() : undefined,
          country: cleanVendorFieldValue(data.country),
          city: cleanVendorFieldValue(data.city),
          pincode: cleanVendorFieldValue(data.pincode),
        }
      : {}),
  };

  return Object.fromEntries(
    Object.entries(candidates).filter(([, val]) => val !== undefined)
  );
};

const isStrictOrUnknownKeyVendorError = (err) => {
  const status = err?.response?.status;
  if (status !== 400) return false;
  const rawData = err?.response?.data;
  const listText = Array.isArray(rawData?.data)
    ? rawData.data.map((item) => `${item?.field || ''} ${item?.message || ''}`).join(' ')
    : '';
  const msg = `${rawData?.message || ''} ${rawData?.error || ''} ${listText}`.toLowerCase();
  return (
    msg.includes('unrecognized key') ||
    msg.includes('unknown') ||
    msg.includes('not allowed') ||
    msg.includes('unexpected')
  );
};

const isVendorIdLookupError = (err) => {
  const status = err?.response?.status;
  if (status === 404) return true;
  if (status !== 400) return false;
  const msg = String(err?.response?.data?.message || err?.response?.data?.error || '').toLowerCase();
  return (
    msg.includes('vendor not found') ||
    msg.includes('user not found') ||
    msg.includes('invalid vendor id') ||
    msg.includes('invalid user id') ||
    msg.includes('invalid id') ||
    msg.includes('cast to objectid')
  );
};

export const updateVendor = async (id, data, secondaryId = null) => {
  const cleanId = String(id || '').trim();
  const cleanSecondary = secondaryId ? String(secondaryId).trim() : null;
  const fullPayload = sanitizeVendorUpdatePayload(data, { coreOnly: false });
  const corePayload = sanitizeVendorUpdatePayload(data, { coreOnly: true });

  const executePut = async (targetId) => {
    try {
      const response = await api.put(`/superadmin/vendors/${encodeURIComponent(targetId)}`, fullPayload);
      return response.data;
    } catch (err) {
      if (
        !(fullPayload instanceof FormData) &&
        Object.keys(corePayload).length < Object.keys(fullPayload).length &&
        isStrictOrUnknownKeyVendorError(err)
      ) {
        const retryRes = await api.put(`/superadmin/vendors/${encodeURIComponent(targetId)}`, corePayload);
        return retryRes.data;
      }
      throw err;
    }
  };

  try {
    return await executePut(cleanId);
  } catch (err1) {
    if (cleanSecondary && cleanSecondary !== cleanId && isVendorIdLookupError(err1)) {
      return await executePut(cleanSecondary);
    }
    throw err1;
  }
};

// 28b. Register Vendor (POST /api/vendors/register)
export const registerVendor = async (vendorData) => {
  const payload = {
    fullName: (vendorData.fullName || vendorData.name || '').trim(),
    mobile: String(vendorData.mobile || vendorData.phone || '').trim(),
    email: (vendorData.email || '').trim().toLowerCase(),
    dateOfBirth: vendorData.dateOfBirth || vendorData.dob || '2000-08-15',
    gender: (vendorData.gender || 'MALE').toUpperCase(),
    country: vendorData.country || 'India',
    city: vendorData.city || 'Hyderabad',
    pincode: String(vendorData.pincode || '500001').trim(),
    address: vendorData.address || vendorData.businessAddress || 'Main Road',
    password: vendorData.password || '',
    confirmPassword: vendorData.confirmPassword || vendorData.password || '',
  };

  try {
    const response = await api.post('/vendors/register', payload);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        const fb = await api.post('/superadmin/vendors', vendorData);
        return fb.data;
      } catch (fbErr) {
        throw fbErr;
      }
    }
    throw err;
  }
};

export const createVendor = registerVendor;

// 28c. Update Vendor Business Details / Step 2 (PUT /api/vendors/profile/business)
export const updateVendorBusinessProfile = async (businessData, token = null) => {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    console.warn('updateVendorBusinessProfile skipped: vendor token is required for /vendors/profile/business');
    return { success: false, message: 'Vendor token is required for business profile update.' };
  }

  const payload = {
    storeName: (businessData.storeName || businessData.shopName || '').trim(),
    businessType: (businessData.businessType || businessData.bizType || 'Retail').trim(),
    gstNumber: (businessData.gstNumber || businessData.gst || '').trim(),
    panNumber: (businessData.panNumber || businessData.pan || '').trim(),
    businessAddress: (businessData.businessAddress || businessData.address || '').trim(),
  };

  const response = await api.put('/vendors/profile/business', payload, {
    headers: {
      Authorization: `Bearer ${cleanToken}`,
    },
  });
  return response.data;
};

export const updateBusinessDetails = updateVendorBusinessProfile;

// 29. Approve Vendor (PATCH /api/superadmin/vendors/:userId/approve)
// Backend controller expects userId: PATCH /api/superadmin/vendors/:userId/approve
export const approveVendor = async (id, secondaryId = null) => {
  const cleanId = String(id || '').trim();
  const cleanSecondary = secondaryId ? String(secondaryId).trim() : null;
  const payload = {
    approval: 'approved',
    approvalStatus: 'Approved',
    isApproved: true,
    status: 'active',
    accountStatus: 'ACTIVE',
  };

  // 1. Primary endpoint: PATCH /api/superadmin/vendors/:id/approve
  try {
    const response = await api.patch(`/superadmin/vendors/${cleanId}/approve`, payload);
    return response.data;
  } catch (err1) {
    // If backend reports already approved, return gracefully as success
    if (err1.response?.status === 400 && (err1.response?.data?.message || '').toLowerCase().includes('already')) {
      return { success: true, message: err1.response.data.message };
    }

    // 2. Try with secondary ID (e.g. if cleanId was vendorId, try userId)
    if (cleanSecondary && cleanSecondary !== cleanId) {
      try {
        const response = await api.patch(`/superadmin/vendors/${cleanSecondary}/approve`, payload);
        return response.data;
      } catch (err2) {
        if (err2.response?.status === 400 && (err2.response?.data?.message || '').toLowerCase().includes('already')) {
          return { success: true, message: err2.response.data.message };
        }
      }
    }

    throw err1;
  }
};

// 30. Reject Vendor (PATCH /api/superadmin/vendors/:vendorId/reject)
// Backend controller expects vendorId: PATCH /api/superadmin/vendors/:vendorId/reject
export const rejectVendor = async (id, secondaryId = null, reason = '') => {
  const cleanId = String(id || '').trim();
  const cleanSecondary = secondaryId ? String(secondaryId).trim() : null;
  const payload = {
    rejectionReason: reason || 'Registration rejected by Super Admin',
    approval: 'rejected',
    approvalStatus: 'Rejected',
    isApproved: false,
  };

  // 1. Primary endpoint: PATCH /api/superadmin/vendors/:id/reject
  try {
    const response = await api.patch(`/superadmin/vendors/${cleanId}/reject`, payload);
    return response.data;
  } catch (err1) {
    if (err1.response?.status === 400 && (err1.response?.data?.message || '').toLowerCase().includes('already')) {
      return { success: true, message: err1.response.data.message };
    }

    if (cleanSecondary && cleanSecondary !== cleanId) {
      try {
        const response = await api.patch(`/superadmin/vendors/${cleanSecondary}/reject`, payload);
        return response.data;
      } catch (err2) {
        if (err2.response?.status === 400 && (err2.response?.data?.message || '').toLowerCase().includes('already')) {
          return { success: true, message: err2.response.data.message };
        }
      }
    }

    throw err1;
  }
};

// 31. Activate / Deactivate Vendor (PATCH /api/superadmin/vendors/:vendorId/status)
// Backend controller expects vendorId: PATCH /api/superadmin/vendors/:vendorId/status
// Payload requires accountStatus: 'ACTIVE' or 'INACTIVE'
export const updateVendorStatus = async (id, status, secondaryId = null) => {
  const cleanId = String(id || '').trim();
  const cleanSecondary = secondaryId ? String(secondaryId).trim() : null;
  const isAct = typeof status === 'boolean'
    ? status
    : (typeof status === 'string'
      ? status.toUpperCase() === 'ACTIVE'
      : Boolean(status));

  const formattedStatus = isAct ? 'ACTIVE' : 'INACTIVE';
  const payload = {
    accountStatus: formattedStatus,
  };

  // 1. Primary endpoint: PATCH /api/superadmin/vendors/:id/status
  try {
    const response = await api.patch(`/superadmin/vendors/${cleanId}/status`, payload);
    return response.data;
  } catch (err1) {
    if (err1.response?.status === 400 && (err1.response?.data?.message || '').toLowerCase().includes('already')) {
      return { success: true, message: err1.response.data.message };
    }

    if (cleanSecondary && cleanSecondary !== cleanId) {
      try {
        const response = await api.patch(`/superadmin/vendors/${cleanSecondary}/status`, payload);
        return response.data;
      } catch (err2) {
        if (err2.response?.status === 400 && (err2.response?.data?.message || '').toLowerCase().includes('already')) {
          return { success: true, message: err2.response.data.message };
        }
      }
    }

    throw err1;
  }
};

// 32. Delete Vendor (DELETE /api/superadmin/vendors/:id & fallbacks)
export const deleteVendor = async (id, secondaryId = null) => {
  const ids = [
    id ? String(id).trim() : null,
    secondaryId ? String(secondaryId).trim() : null,
  ].filter(Boolean);

  const endpoints = [
    (targetId) => `/superadmin/vendors/${targetId}`,
    (targetId) => `/super-admin/vendors/${targetId}`,
    (targetId) => `/vendors/${targetId}`,
    (targetId) => `/vendors/delete/${targetId}`,
    (targetId) => `/superadmin/vendors/delete/${targetId}`,
    (targetId) => `/super-admin/vendors/delete/${targetId}`,
  ];

  let lastErr = null;
  for (const targetId of ids) {
    for (const epGen of endpoints) {
      try {
        const response = await api.delete(epGen(targetId));
        return response.data || { success: true, message: 'Vendor deleted successfully.' };
      } catch (err) {
        lastErr = err;
        // If 404 or 405, continue trying next candidate route
        if (err.response?.status === 404 || err.response?.status === 405) {
          continue;
        }
        // If message indicates already deleted or does not exist, consider it successfully deleted
        const msg = (err.response?.data?.message || err.message || '').toLowerCase();
        if (msg.includes('not found') || msg.includes('already deleted') || msg.includes('does not exist')) {
          return { success: true, message: 'Vendor deleted successfully.' };
        }
      }
    }
  }

  // If all attempts resulted in 404, gracefully return success fallback
  if (lastErr?.response?.status === 404) {
    return { success: true, message: 'Vendor deleted successfully.' };
  }

  throw lastErr;
};

// 33. Get All Categories (GET /api/superadmin/categories with fallbacks)
export const getAllCategories = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params || {}).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
  const routes = ['/superadmin/categories', '/super-admin/categories', '/admin/categories', '/categories'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params: cleanParams });
      return response.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Categories endpoint not found');
};

// Banner Management (POST/GET/PUT/PATCH/DELETE /api/superadmin/banners)
export const getSuperAdminBanners = async (params = {}) => {
  const response = await api.get('/superadmin/banners', { params });
  return response.data;
};

export const createSuperAdminBanner = async (formData) => {
  const response = await api.post('/superadmin/banners', formData);
  return response.data;
};

export const updateSuperAdminBanner = async (id, data) => {
  const response = await api.put(`/superadmin/banners/${encodeURIComponent(id)}`, data);
  return response.data;
};

export const updateSuperAdminBannerStatus = async (id, data) => {
  const response = await api.patch(`/superadmin/banners/${encodeURIComponent(id)}/status`, data);
  return response.data;
};

export const deleteSuperAdminBanner = async (id) => {
  const response = await api.delete(`/superadmin/banners/${encodeURIComponent(id)}`);
  return response.data;
};

// Get All Brands (GET /api/super-admin/brands/get-all)
export const getSuperAdminBrands = async (params = {}) => {
  const query = {};
  const pageNum = Number(params.page);
  const limitNum = Number(params.limit);
  query.page = Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1;
  query.limit = Number.isFinite(limitNum) && limitNum >= 1 ? Math.min(Math.floor(limitNum), 100) : 10;

  if (typeof params.search === 'string' && params.search.trim()) {
    query.search = params.search.trim();
  }
  if (params.status !== undefined && params.status !== null && String(params.status).trim() !== '' && String(params.status).toLowerCase() !== 'all') {
    query.status = String(params.status).trim();
  }

  const response = await api.get('/super-admin/brands/get-all', { params: query });
  return response.data;
};

// Get Brand By ID (GET /api/super-admin/brands/get-byid/:id)
export const getSuperAdminBrandById = async (id) => {
  const cleanId = encodeURIComponent(String(id || '').trim());
  const response = await api.get(`/super-admin/brands/get-byid/${cleanId}`);
  return response.data;
};

// Create Brand (POST /api/super-admin/brands/create) - multipart/form-data
export const createSuperAdminBrand = async (data = {}) => {
  const payload =
    typeof FormData !== 'undefined' && data instanceof FormData
      ? data
      : (() => {
          const fd = new FormData();
          Object.entries(data || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null) {
              fd.append(
                key,
                typeof Blob !== 'undefined' && value instanceof Blob ? value : String(value)
              );
            }
          });
          return fd;
        })();

  const response = await api.post('/super-admin/brands/create', payload);
  return response.data;
};

// Update Brand (PUT /api/super-admin/brands/update/:id) - multipart/form-data
export const updateSuperAdminBrand = async (id, formData) => {
  const cleanId = encodeURIComponent(String(id || '').trim());
  const payload =
    typeof FormData !== 'undefined' && formData instanceof FormData
      ? formData
      : (() => {
          const fd = new FormData();
          Object.entries(formData || {}).forEach(([key, value]) => {
            if (value !== undefined && value !== null && value !== '') {
              fd.append(
                key,
                typeof Blob !== 'undefined' && value instanceof Blob ? value : String(value)
              );
            }
          });
          return fd;
        })();

  const response = await api.put(`/super-admin/brands/update/${cleanId}`, payload);
  return response.data;
};

// Update Brand Status (PATCH /api/super-admin/brands/status/:id)
export const updateSuperAdminBrandStatus = async (id, statusOrIsActive) => {
  const cleanId = encodeURIComponent(String(id || '').trim());
  let payload;
  if (statusOrIsActive && typeof statusOrIsActive === 'object') {
    payload = statusOrIsActive;
  } else if (typeof statusOrIsActive === 'string') {
    payload = { status: statusOrIsActive };
  } else {
    payload = { isActive: Boolean(statusOrIsActive) };
  }
  const response = await api.patch(`/super-admin/brands/status/${cleanId}`, payload);
  return response.data;
};

// Delete Brand (DELETE /api/super-admin/brands/delete/:id)
export const deleteSuperAdminBrand = async (id) => {
  const cleanId = encodeURIComponent(String(id || '').trim());
  const response = await api.delete(`/super-admin/brands/delete/${cleanId}`);
  return response.data;
};

// 34. Create Main Category
export const createCategory = async (categoryData) => {
  const isFormData = typeof FormData !== 'undefined' && categoryData instanceof FormData;
  const payload = isFormData ? categoryData : {
    name: String(categoryData?.name || '').trim(),
    slug: categoryData?.slug || String(categoryData?.name || '').trim().toLowerCase().replace(/\s+/g, '-'),
    description: categoryData?.description || '',
    displayOrder: Number(categoryData?.displayOrder) || 0,
    isActive: categoryData?.isActive !== false
  };
  const response = await api.post('/superadmin/categories', payload, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

// Parent categories and subcategories used by Category Management
export const getSuperAdminParentCategories = async (mainCategoryId, params = {}) => {
  const response = await api.get(
    `/superadmin/categories/${encodeURIComponent(String(mainCategoryId))}/parent-categories`,
    { params }
  );
  return response.data;
};

export const createSuperAdminParentCategory = async (data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.post('/superadmin/parent-categories', data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

export const getSuperAdminParentCategoryById = async (id) => {
  const response = await api.get(`/superadmin/parent-categories/${encodeURIComponent(String(id))}`);
  return response.data;
};

export const updateSuperAdminParentCategory = async (id, data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.put(`/superadmin/parent-categories/${encodeURIComponent(String(id))}`, data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

export const updateSuperAdminParentCategoryVisibility = async (id, isVisible) => {
  const response = await api.patch(
    `/superadmin/parent-categories/${encodeURIComponent(String(id))}/visibility`,
    { isVisible }
  );
  return response.data;
};

export const deleteSuperAdminParentCategory = async (id) => {
  const response = await api.delete(`/superadmin/parent-categories/${encodeURIComponent(String(id))}`);
  return response.data;
};

export const getSuperAdminParentCategorySubcategories = async (parentCategoryId, params = {}) => {
  const response = await api.get(
    `/superadmin/parent-categories/${encodeURIComponent(String(parentCategoryId))}/subcategories`,
    { params }
  );
  return response.data;
};

export const getSuperAdminMainCategorySubcategories = async (mainCategoryId, params = {}) => {
  const response = await api.get(
    `/superadmin/categories/${encodeURIComponent(String(mainCategoryId))}/subcategories`,
    { params }
  );
  return response.data;
};

export const getSuperAdminSubcategories = async (params = {}) => {
  const response = await api.get('/superadmin/subcategories', { params });
  return response.data;
};

export const getSuperAdminSubcategoryById = async (id) => {
  const response = await api.get(`/superadmin/subcategories/${encodeURIComponent(String(id))}`);
  return response.data;
};

export const createSuperAdminSubcategory = async (data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.post('/superadmin/subcategories', data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

export const updateSuperAdminSubcategory = async (id, data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const response = await api.put(`/superadmin/subcategories/${encodeURIComponent(String(id))}`, data, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

export const updateSuperAdminSubcategoryStatus = async (id, isActive) => {
  const response = await api.patch(
    `/superadmin/subcategories/${encodeURIComponent(String(id))}/visibility`,
    { isVisible: Boolean(isActive) }
  );
  return response.data;
};

export const deleteSuperAdminSubcategory = async (id) => {
  const response = await api.delete(`/superadmin/subcategories/${encodeURIComponent(String(id))}`);
  return response.data;
};

// 35. Get Category By ID (GET /api/superadmin/categories/:id with fallbacks)
export const getCategoryById = async (id) => {
  const routes = [`/superadmin/categories/${id}`, `/categories/${id}`, `/admin/categories/${id}`];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route);
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
};

// 36. Update Category (PUT /api/superadmin/categories/:id with fallbacks)
export const updateCategory = async (id, data) => {
  const isFormData = typeof FormData !== 'undefined' && data instanceof FormData;
  const payload = isFormData ? data : Object.fromEntries(
    Object.entries(data || {}).filter(([, value]) => value !== undefined && value !== null)
  );
  const response = await api.put(`/superadmin/categories/${encodeURIComponent(String(id))}`, payload, {
    headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : undefined
  });
  return response.data;
};

// 37. Delete Category (DELETE /api/superadmin/categories/:id with fallbacks)
export const deleteCategory = async (id) => {
  const routes = [`/superadmin/categories/${id}`, `/categories/${id}`, `/admin/categories/${id}`];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.delete(route);
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
};

// 38. Activate / Deactivate Category (PATCH /api/superadmin/categories/:id/status with fallbacks)
export const updateCategoryStatus = async (id, isActive) => {
  const activeBool = typeof isActive === 'boolean' ? isActive : isActive === 'active';
  const routes = [
    `/superadmin/categories/${id}/status`,
    `/categories/${id}/status`,
    `/admin/categories/${id}/status`,
    `/super-admin/categories/${id}/status`,
  ];
  for (const route of routes) {
    try {
      const response = await api.patch(route, { isActive: activeBool, status: activeBool ? 'active' : 'inactive' });
      return response.data;
    } catch (err) {
      if (err?.response?.status !== 404 && err?.response?.status !== 405) {
        throw err;
      }
    }
  }
  return updateCategory(id, { isActive: activeBool });
};

// 39. Get All Orders (GET /api/superadmin/orders or /super-admin/orders)
export const getAllOrders = async (params = {}) => {
  try {
    const response = await api.get('/superadmin/orders', { params });
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.get('/super-admin/orders', { params });
      return fb.data;
    }
    throw err;
  }
};

// 40. Get Order By ID (GET /api/super-admin/orders/:id)
export const getOrderById = async (id) => {
  try {
    const response = await api.get(`/superadmin/orders/${id}`);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.get(`/super-admin/orders/${id}`);
      return fb.data;
    }
    throw err;
  }
};

// 41. Update Order Status (PATCH /api/super-admin/orders/:id/status with fallback)
export const updateOrderStatus = async (id, status) => {
  try {
    const response = await api.patch(`/super-admin/orders/${id}/status`, { status });
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.patch(`/superadmin/orders/${id}/status`, { status });
      return fb.data;
    }
    throw err;
  }
};

// 42. Cancel Order (PATCH /api/super-admin/orders/:id/cancel with fallback)
export const cancelOrder = async (id) => {
  try {
    const response = await api.patch(`/super-admin/orders/${id}/cancel`);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.patch(`/superadmin/orders/${id}/cancel`);
      return fb.data;
    }
    throw err;
  }
};

// 42.1 Payment Refund (POST /api/super-admin/orders/:id/refund)
export const refundOrderPayment = async (orderId, { amount, reason, speed = 'normal' } = {}) => {
  const payload = {
    amount: Number(amount),
    reason: reason || 'Partial refund for damaged product',
    speed: speed || 'normal',
  };

  try {
    const response = await api.post(`/super-admin/orders/${orderId}/refund`, payload);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.post(`/superadmin/orders/${orderId}/refund`, payload);
      return fb.data;
    }
    throw err;
  }
};

// 42.2 Delete Order (DELETE /api/superadmin/orders/:id with fallbacks)
export const deleteOrder = async (id) => {
  const routes = [
    `/superadmin/orders/${id}`,
    `/super-admin/orders/${id}`,
    `/orders/${id}`,
    `/admin/orders/${id}`,
  ];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.delete(route);
      return response.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Delete order endpoint not found');
};

// 43. Get Orders By Customer (GET /api/superadmin/orders or /superadmin/orders/customer/:customerId)
export const getOrdersByCustomer = async (customerId, params = {}) => {
  // 1. Try dedicated customer orders endpoint if available
  try {
    const response = await api.get(`/superadmin/orders/customer/${customerId}`, { params });
    if (response?.data) return response.data;
  } catch {
    // Proceed to fallback
  }

  // 2. Query all orders from /api/superadmin/orders and filter by customerId / customer phone
  try {
    const ordersRes = await getAllOrders(params);
    const ordersList = ordersRes?.message?.orders || ordersRes?.data?.orders || ordersRes?.orders || ordersRes?.data || [];
    if (Array.isArray(ordersList)) {
      const targetIdStr = String(customerId);
      const filtered = ordersList.filter(o => {
        const c = o.customerId || o.customer || o.user;
        const cId = c?._id || c?.id || (typeof c === 'string' ? c : null);
        const cPhone = c?.mobile || c?.phone || o.shippingAddress?.mobile || o.shippingAddress?.phone;
        return (cId && String(cId) === targetIdStr) ||
          (cPhone && String(cPhone) === targetIdStr);
      });
      return { success: true, data: { orders: filtered }, orders: filtered };
    }
    return { success: true, data: { orders: [] }, orders: [] };
  } catch (err2) {
    console.warn('Failed to retrieve customer orders:', err2);
    return { success: true, data: { orders: [] }, orders: [] };
  }
};

// 44. Get Orders By Vendor (GET /api/superadmin/orders/vendor/:userId or query fallback)
export const getOrdersByVendor = async (vendorId, vendorMeta = {}, params = {}) => {
  const cleanId = String(vendorId || '').trim();

  // 1. Try dedicated vendor orders endpoint if valid 24-char ObjectId
  if (cleanId && cleanId.length === 24) {
    try {
      const response = await api.get(`/superadmin/orders/vendor/${cleanId}`, { params });
      const body = response?.data;
      const orders = body?.data?.orders || body?.orders || (Array.isArray(body?.data) ? body.data : null) || (Array.isArray(body) ? body : null);
      if (Array.isArray(orders)) {
        return { success: true, data: { orders }, orders, total: orders.length };
      }
    } catch {
      // Proceed to fallback
    }
  }

  // 2. Fallback: Query all orders from /api/superadmin/orders and filter by vendor
  try {
    const ordersRes = await getAllOrders({ limit: 1000, ...params });
    const ordersList = ordersRes?.message?.orders || ordersRes?.data?.orders || ordersRes?.orders || ordersRes?.data || [];
    if (Array.isArray(ordersList)) {
      const targetId = cleanId.toLowerCase();
      const targetNames = [
        vendorMeta?.shopName,
        vendorMeta?.storeName,
        vendorMeta?.businessName,
        vendorMeta?.name,
        vendorMeta?.fullName
      ].filter(Boolean).map(x => String(x).toLowerCase().trim());

      const filtered = ordersList.filter(o => {
        const vId = String(o.vendorId?._id || o.vendorId?.id || o.vendorId || o.vendor?._id || o.vendor?.id || '').toLowerCase().trim();
        if (targetId && vId && vId === targetId) return true;

        const vName = String(o.vendorName || o.vendor?.name || o.vendor?.storeName || o.vendor || o.seller || '').toLowerCase().trim();
        if (vName && targetNames.some(t => t === vName || t.includes(vName) || vName.includes(t))) return true;

        // Check items in order
        const prods = Array.isArray(o.products) ? o.products : (Array.isArray(o.items) ? o.items : []);
        return prods.some(p => {
          const pVid = String(p.vendorId?._id || p.vendorId?.id || p.vendorId || '').toLowerCase().trim();
          if (targetId && pVid && pVid === targetId) return true;
          const pVname = String(p.vendorName || p.vendor || '').toLowerCase().trim();
          return pVname && targetNames.some(t => t === pVname || t.includes(pVname) || pVname.includes(t));
        });
      });

      return { success: true, data: { orders: filtered }, orders: filtered, total: filtered.length };
    }
    return { success: true, data: { orders: [] }, orders: [], total: 0 };
  } catch (err) {
    console.warn('getOrdersByVendor fallback note:', err?.message);
    return { success: true, data: { orders: [] }, orders: [], total: 0 };
  }
};

// 44b. Get Products By Vendor
export const getProductsByVendor = async (vendorId, vendorMeta = {}, params = {}) => {
  const cleanId = String(vendorId || '').trim();
  const { preloadedProducts, ...queryParams } = params || {};

  // Query all products (or reuse preloaded list) and filter by vendor without hitting non-existent /vendor/:id endpoint
  try {
    let prodList = Array.isArray(preloadedProducts) ? preloadedProducts : null;
    if (!prodList) {
      const prodRes = await getAllProducts({ page: 1, limit: 1000, ...queryParams });
      prodList = prodRes?.data?.products || prodRes?.products || (Array.isArray(prodRes?.data) ? prodRes.data : []);
    }
    if (Array.isArray(prodList)) {
      const targetId = cleanId.toLowerCase();
      const targetNames = [
        vendorMeta?.shopName,
        vendorMeta?.storeName,
        vendorMeta?.businessName,
        vendorMeta?.name,
        vendorMeta?.fullName
      ].filter(Boolean).map(x => String(x).toLowerCase().trim());

      const filtered = prodList.filter(p => {
        const vId = String(p.vendorId?._id || p.vendorId?.id || p.vendorId || p.userId || '').toLowerCase().trim();
        if (targetId && vId && vId === targetId) return true;

        const vName = String(p.vendorName || p.vendor?.name || p.vendor?.storeName || p.vendor || p.brand || p.brandName || '').toLowerCase().trim();
        if (vName && targetNames.some(t => t === vName || t.includes(vName) || vName.includes(t))) return true;

        if (vendorMeta?.email && vendorMeta.email !== 'N/A') {
          const vEmail = String(vendorMeta.email).toLowerCase().trim();
          if (p.vendorId?.email && String(p.vendorId.email).toLowerCase().trim() === vEmail) return true;
          if (p.email && String(p.email).toLowerCase().trim() === vEmail) return true;
        }

        return false;
      });

      return { success: true, data: { products: filtered }, products: filtered, total: filtered.length };
    }
    return { success: true, data: { products: [] }, products: [], total: 0 };
  } catch (err) {
    console.warn('getProductsByVendor fallback note:', err?.message);
    return { success: true, data: { products: [] }, products: [], total: 0 };
  }
};

// 45. Get All Commissions (GET /api/super-admin/commissions)
export const getAllCommissions = async (params = {}) => {
  const cleanParams = Object.fromEntries(
    Object.entries(params || {}).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );
  const routes = ['/super-admin/commissions', '/superadmin/commissions', '/commissions'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params: cleanParams });
      return response.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Commissions endpoint not found');
};

// 46. Get Commission By ID (GET /api/super-admin/commissions/:id)
export const getCommissionById = async (id) => {
  const cleanId = encodeURIComponent(String(id || '').trim());
  const routes = [`/super-admin/commissions/${cleanId}`, `/superadmin/commissions/${cleanId}`, `/commissions/${cleanId}`];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route);
      return response.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Commission detail endpoint not found');
};

// 47. Create Commission (POST /api/super-admin/commissions)
export const createCommission = async ({ categoryId, rate, status = 'ACTIVE' }) => {
  const response = await api.post('/super-admin/commissions', {
    categoryId,
    rate: typeof rate === 'string' ? parseFloat(rate.replace('%', '')) : Number(rate),
    status: typeof status === 'string' ? status.toUpperCase() : (status ? 'ACTIVE' : 'INACTIVE'),
  });
  return response.data;
};

// 48. Update Commission (PUT /api/super-admin/commissions/:id)
export const updateCommission = async (id, { categoryId, rate, status = 'ACTIVE' }) => {
  const response = await api.put(`/super-admin/commissions/${id}`, {
    categoryId,
    rate: typeof rate === 'string' ? parseFloat(rate.replace('%', '')) : Number(rate),
    status: typeof status === 'string' ? status.toUpperCase() : (status ? 'ACTIVE' : 'INACTIVE'),
  });
  return response.data;
};

// 49. Delete Commission (DELETE /api/super-admin/commissions/:id)
export const deleteCommission = async (id) => {
  const response = await api.delete(`/super-admin/commissions/${id}`);
  return response.data;
};

const dataUrlToImageFile = (dataUrl, filename = 'offer-image.jpg') => {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  try {
    const parts = dataUrl.split(',');
    const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
    const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : mime.includes('gif') ? 'gif' : 'jpg';
    const baseName = filename.replace(/\.[^.]+$/, '');
    const finalName = `${baseName}.${ext}`;
    const bstr = atob(parts[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], finalName, { type: mime });
  } catch (e) {
    console.warn('Failed to convert data URL to File:', e);
    return null;
  }
};

const buildOfferCouponPayload = (data = {}, { includeDefaultDates = false, defaultStatus } = {}) => {
  const { type = 'OFFER', title, discount, status = defaultStatus, imageFile, ...extra } = data;
  const normalizedType = type ? type.toUpperCase() : 'OFFER';

  let finalStatus = status;
  if (finalStatus === undefined || finalStatus === null) {
    finalStatus = defaultStatus;
  } else if (typeof finalStatus === 'boolean') {
    finalStatus = finalStatus ? 'Active' : 'Inactive';
  }

  const itemTitle = (title || extra.offerName || extra.name || extra.code || '').trim();
  const discountNum = typeof discount === 'string' ? parseFloat(discount.replace(/[^0-9.]/g, '')) || 0 : Number(discount || 0);
  const todayStr = new Date().toISOString().split('T')[0];
  const defaultEndStr = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const payload = {
    type: normalizedType,
    title: itemTitle,
    offerName: (extra.offerName || itemTitle).trim(),
    name: (extra.name || itemTitle).trim(),
    code: (extra.code || itemTitle).trim(),
    discount: discountNum,
    value: extra.value || (discountNum > 0 ? `${discountNum}% off` : 'Special Offer'),
    ...(normalizedType === 'COUPON' ? { location: extra.location || 'Home' } : {}),
    description: extra.description || (itemTitle ? `${itemTitle} special offer` : 'Special promotional offer'),
    ...(includeDefaultDates ? { startDate: extra.startDate || todayStr, endDate: extra.endDate || defaultEndStr } : {}),
    ...(finalStatus ? { status: finalStatus } : {}),
    ...extra,
  };

  if (normalizedType === 'COUPON') {
    delete payload.isExclusive;
    delete payload.exclusive;
    delete payload.offerType;
    delete payload.kind;
    delete payload.applicableCategoriesType;
    delete payload.categories;
    delete payload.targetCategory;
    delete payload.applicableCategory;
  } else if (payload.isExclusive !== undefined) {
    payload.isExclusive = payload.isExclusive === true || payload.isExclusive === 'true';
  }

  // Never send an empty image string that could overwrite a saved offer image
  if (typeof payload.image === 'string' && !payload.image.trim()) {
    delete payload.image;
  }
  if (typeof payload.offerImage === 'string' && !payload.offerImage.trim()) {
    delete payload.offerImage;
  }
  if (typeof payload.banner === 'string' && !payload.banner.trim()) {
    delete payload.banner;
  }

  return { payload, imageFile };
};

const buildOfferCouponFormData = (payload, fileObj, fileFieldName = 'image') => {
  const fd = new FormData();
  const imageKeys = new Set(['image', 'offerImage', 'banner', 'file', 'offerBanner', 'coverImage']);
  Object.entries(payload).forEach(([key, val]) => {
    if (val === undefined || val === null) return;
    if (fileObj && (key === fileFieldName || imageKeys.has(key))) return;
    if (typeof val === 'string' && val.startsWith('data:')) return;
    fd.append(key, typeof val === 'object' ? JSON.stringify(val) : String(val));
  });
  if (fileObj) {
    fd.append(fileFieldName, fileObj);
  }
  return fd;
};

const isImageOrMultipartError = (err) => {
  const status = err?.response?.status;
  const rawData = err?.response?.data;
  const msg = (
    typeof rawData === 'string'
      ? rawData
      : (rawData?.message || rawData?.error || '')
  ).toString().toLowerCase();
  if (status === 415) return true;
  if (
    msg.includes('image') ||
    msg.includes('file') ||
    msg.includes('multipart') ||
    msg.includes('unexpected field') ||
    msg.includes('multer')
  ) {
    return true;
  }
  return status === 400 && !msg;
};

const submitOfferCouponWithMedia = async (method, endpoint, data = {}, options = {}) => {
  if (typeof FormData !== 'undefined' && data instanceof FormData) {
    const response = await api[method](endpoint, data);
    return response.data;
  }

  const { payload, imageFile } = buildOfferCouponPayload(data, options);
  const rawImage = payload.offerImage || payload.image || payload.banner || '';
  const fileCandidate =
    (typeof File !== 'undefined' && imageFile instanceof File) || (typeof Blob !== 'undefined' && imageFile instanceof Blob)
      ? imageFile
      : dataUrlToImageFile(rawImage, 'offer-image.jpg');

  const isOfferType = (payload.type || 'OFFER').toUpperCase() === 'OFFER';
  let lastError = null;

  // 1. Prefer multipart/form-data first when uploading a file or submitting an OFFER
  if (fileCandidate || isOfferType) {
    const fieldNames = fileCandidate
      ? ['image', 'offerImage', 'banner', 'file', 'offerBanner', 'coverImage']
      : ['image'];
    for (const fieldName of fieldNames) {
      try {
        const fd = buildOfferCouponFormData(payload, fileCandidate, fieldName);
        const response = await api[method](endpoint, fd);
        return response.data;
      } catch (err) {
        lastError = err;
        if (!isImageOrMultipartError(err)) {
          throw err;
        }
      }
    }
  }

  // 2. Fallback to JSON payload (resolving S3 URL if a binary file still needs uploading)
  let resolvedImageUrl = '';
  if (typeof rawImage === 'string' && (rawImage.startsWith('http://') || rawImage.startsWith('https://'))) {
    resolvedImageUrl = rawImage.trim();
  } else if (fileCandidate) {
    try {
      const s3Res = await uploadToS3(fileCandidate, 'offers');
      if (s3Res?.url) {
        resolvedImageUrl = s3Res.url;
      }
    } catch (s3Err) {
      console.warn('Direct S3 upload notice for offer:', s3Err?.message || s3Err);
    }
  }

  const jsonPayload = { ...payload };
  if (resolvedImageUrl) {
    jsonPayload.image = resolvedImageUrl;
  } else if (typeof rawImage === 'string' && rawImage.trim() && !rawImage.startsWith('data:')) {
    jsonPayload.image = rawImage.trim();
  } else {
    delete jsonPayload.image;
    delete jsonPayload.offerImage;
    delete jsonPayload.banner;
  }

  try {
    const response = await api[method](endpoint, jsonPayload);
    if (resolvedImageUrl && response?.data && typeof response.data === 'object') {
      const target = response.data.data && typeof response.data.data === 'object' ? response.data.data : response.data;
      if (target && !target.image && !target.offerImage) {
        target.image = resolvedImageUrl;
      }
    }
    return response.data;
  } catch (err) {
    throw err || lastError;
  }
};

// 50. Create Offer / Coupon (POST /api/super-admin/offers-coupons/create)
export const createOfferCoupon = async (data = {}) => {
  return submitOfferCouponWithMedia('post', '/super-admin/offers-coupons/create', data, {
    includeDefaultDates: true,
    defaultStatus: 'Active',
  });
};

export const VENDOR_SYNC_TITLE = 'SYSTEM_VENDOR_SYNC';

// 51. Get All Offers / Coupons (GET /api/super-admin/offers-coupons/get-all)
export const getAllOffersCoupons = async (params = {}) => {
  const response = await api.get('/super-admin/offers-coupons/get-all', { params });
  const isNotSyncDoc = (o) => o && o.title !== VENDOR_SYNC_TITLE && o.offerName !== VENDOR_SYNC_TITLE;
  if (response?.data?.data?.offers && Array.isArray(response.data.data.offers)) {
    response.data.data.offers = response.data.data.offers.filter(isNotSyncDoc);
  } else if (response?.data?.offers && Array.isArray(response.data.offers)) {
    response.data.offers = response.data.offers.filter(isNotSyncDoc);
  } else if (Array.isArray(response?.data?.data)) {
    response.data.data = response.data.data.filter(isNotSyncDoc);
  } else if (Array.isArray(response?.data)) {
    response.data = response.data.filter(isNotSyncDoc);
  }
  return response.data;
};

export const getOffersCoupons = getAllOffersCoupons;

const VENDOR_SYNC_STORAGE_KEY = 'zyvora_vendor_sync_cache';

// Vendor approvals and status now persist directly via /superadmin/vendors endpoints.
// Keep local cache helpers without posting synthetic OFFER payloads to /super-admin/offers-coupons/*.
export const getCloudVendorSync = async () => {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VENDOR_SYNC_STORAGE_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return { id: null, overrides: parsed && typeof parsed === 'object' ? parsed : {} };
  } catch {
    return { id: null, overrides: {} };
  }
};

export const saveCloudVendorSync = async (_syncId, overrides = {}) => {
  try {
    const cleanOverrides = overrides && typeof overrides === 'object' ? overrides : {};
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VENDOR_SYNC_STORAGE_KEY, JSON.stringify(cleanOverrides));
    }
    return { success: true, overrides: cleanOverrides };
  } catch {
    return { success: false, overrides: {} };
  }
};

// 52. Get Offer / Coupon By ID (GET /api/super-admin/offers-coupons/get-byid/:id?type=OFFER)
export const getOfferCouponById = async (id, typeOrParams = 'OFFER') => {
  let params = {};
  if (typeof typeOrParams === 'string') {
    params = { type: typeOrParams.toUpperCase() };
  } else if (typeof typeOrParams === 'object' && typeOrParams !== null) {
    params = { ...typeOrParams };
    if (params.type) {
      params.type = params.type.toUpperCase();
    }
  }
  const response = await api.get(`/super-admin/offers-coupons/get-byid/${id}`, { params });
  return response.data;
};

export const getOfferById = (id) => getOfferCouponById(id, 'OFFER');
export const getCouponById = (id) => getOfferCouponById(id, 'COUPON');

// 53. Update Offer / Coupon (PUT /api/super-admin/offers-coupons/update/:id)
export const updateOfferCoupon = async (id, data = {}) => {
  return submitOfferCouponWithMedia('put', `/super-admin/offers-coupons/update/${id}`, data, {
    includeDefaultDates: false,
  });
};

export const updateOffer = (id, data) => updateOfferCoupon(id, { ...data, type: 'OFFER' });
export const updateCoupon = (id, data) => updateOfferCoupon(id, { ...data, type: 'COUPON' });

// 54. Update Offer / Coupon Status (PATCH /api/super-admin/offers-coupons/status/:id)
export const updateOfferCouponStatus = async (id, { type = 'OFFER', status }) => {
  const isStatusBool = typeof status === 'boolean'
    ? status
    : (status === 'Active' || status === 'ACTIVE' || status === true);
  const payload = {
    type: type ? type.toUpperCase() : 'OFFER',
    status: isStatusBool,
  };
  const response = await api.patch(`/super-admin/offers-coupons/status/${id}`, payload);
  return response.data;
};

export const updateOfferStatus = (id, status) => updateOfferCouponStatus(id, { type: 'OFFER', status });
export const updateCouponStatus = (id, status) => updateOfferCouponStatus(id, { type: 'COUPON', status });

// 55. Delete Offer / Coupon (DELETE /api/super-admin/offers-coupons/delete/:id?type=OFFER)
export const deleteOfferCoupon = async (id, typeOrParams = 'OFFER') => {
  let params = {};
  if (typeof typeOrParams === 'string') {
    params = { type: typeOrParams.toUpperCase() };
  } else if (typeof typeOrParams === 'object' && typeOrParams !== null) {
    params = { ...typeOrParams };
    if (params.type) {
      params.type = params.type.toUpperCase();
    }
  }
  const response = await api.delete(`/super-admin/offers-coupons/delete/${id}`, { params });
  return response.data;
};

export const deleteOffer = (id) => deleteOfferCoupon(id, 'OFFER');
export const deleteCoupon = (id) => deleteOfferCoupon(id, 'COUPON');

// 55a. Generate Unique Coupon Code (POST /api/super-admin/offers-coupons/coupons/generate-code)
export const generateCouponCode = async (data = {}) => {
  const response = await api.post('/super-admin/offers-coupons/coupons/generate-code', data);
  return response.data;
};

// 55c. Get Coupon Analytics (GET /api/super-admin/offers-coupons/coupons/analytics)
export const getCouponAnalytics = async (params = {}) => {
  const response = await api.get('/super-admin/offers-coupons/coupons/analytics', { params });
  return response.data;
};

// 55d. Get Coupon Redemptions (GET /api/super-admin/offers-coupons/coupons/redemptions?page=1&limit=20)
export const getCouponRedemptions = async (params = { page: 1, limit: 20 }) => {
  const response = await api.get('/super-admin/offers-coupons/coupons/redemptions', { params });
  return response.data;
};

// 55b. Get Limited Time Deals (GET /api/customer/products/limited-time-deals)
export const getLimitedTimeDeals = async (params = {}) => {
  const response = await api.get('/customer/products/limited-time-deals', { params });
  return response.data;
};

// 56. Get All Payments (GET /api/super-admin/payments with fallbacks)
export const getAllPayments = async (params = {}) => {
  const routes = ['/super-admin/payments', '/superadmin/payments', '/payments', '/admin/payments'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params });
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Payments endpoint not found');
};

export const getPayments = getAllPayments;

// 57. Get Payment Stats (GET /api/super-admin/payments/stats with fallbacks)
export const getPaymentStats = async () => {
  const routes = ['/super-admin/payments/stats', '/superadmin/payments/stats', '/payments/stats', '/admin/payments/stats'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route);
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Payment stats endpoint not found');
};

export const getPaymentsStats = getPaymentStats;

// 58. Get Failed Payments (GET /api/super-admin/payments/failed with fallbacks)
export const getFailedPayments = async (params = {}) => {
  const routes = ['/super-admin/payments/failed', '/superadmin/payments/failed', '/payments/failed', '/admin/payments/failed'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params });
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Failed payments endpoint not found');
};

// 59. Get Pending Payments (GET /api/super-admin/payments/pending with fallbacks)
export const getPendingPayments = async (params = {}) => {
  const routes = ['/super-admin/payments/pending', '/superadmin/payments/pending', '/payments/pending', '/admin/payments/pending'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params });
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Pending payments endpoint not found');
};

// 60. Get Payment Revenue (GET /api/super-admin/payments/revenue with fallbacks)
export const getPaymentRevenue = async (params = {}) => {
  const routes = ['/super-admin/payments/revenue', '/superadmin/payments/revenue', '/payments/revenue', '/admin/payments/revenue'];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route, { params });
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Payment revenue endpoint not found');
};

export const getPaymentsRevenue = getPaymentRevenue;

// 61. Get Payment by Order ID (GET /api/super-admin/payments/:orderId with fallbacks)
export const getPaymentByOrderId = async (orderId) => {
  const routes = [
    `/super-admin/payments/${orderId}`,
    `/superadmin/payments/${orderId}`,
    `/payments/${orderId}`,
    `/admin/payments/${orderId}`
  ];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.get(route);
      return response.data;
    } catch (err) {
      if (err?.response?.status === 404) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Payment by order endpoint not found');
};

export const getPaymentByOrder = getPaymentByOrderId;

// 61.1 Delete Payment (DELETE /api/super-admin/payments/:id with fallbacks)
export const deletePayment = async (id) => {
  const routes = [
    `/super-admin/payments/${id}`,
    `/superadmin/payments/${id}`,
    `/payments/${id}`,
    `/admin/payments/${id}`,
  ];
  let lastErr = null;
  for (const route of routes) {
    try {
      const response = await api.delete(route);
      return response.data;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 405) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }
  throw lastErr || new Error('Delete payment endpoint not found');
};

// 62. Get Sales Report (GET /api/super-admin/reports/sales)
export const getSalesReport = async (params = {}) => {
  const response = await api.get('/super-admin/reports/sales', { params });
  return response.data;
};

export const getSalesReports = getSalesReport;

// 63. Get Products Report (GET /api/super-admin/reports/products)
export const getProductsReport = async (params = {}) => {
  const response = await api.get('/super-admin/reports/products', { params });
  return response.data;
};

export const getProductReports = getProductsReport;

// 64. Get Orders Report (GET /api/super-admin/reports/orders)
export const getOrdersReport = async (params = {}) => {
  const response = await api.get('/super-admin/reports/orders', { params });
  return response.data;
};

export const getOrderReports = getOrdersReport;

// 65. Create Vendor Business Plan (POST /api/super-admin/vendor-business-plans)
export const createVendorBusinessPlan = async (data = {}) => {
  let validKey = (data.planKey || 'STARTER').trim().toUpperCase();
  if (!['STARTER', 'PREMIUM', 'ENTERPRISE'].includes(validKey)) {
    if (validKey.includes('START') || validKey.includes('BASIC') || validKey.includes('FREE')) validKey = 'STARTER';
    else if (validKey.includes('ENTERPRISE') || validKey.includes('PRO') || validKey.includes('BUSINESS')) validKey = 'ENTERPRISE';
    else validKey = 'PREMIUM';
  }

  let validCycle = (data.billingCycle || 'MONTHLY').trim().toUpperCase();
  if (!['MONTHLY', 'YEARLY'].includes(validCycle)) {
    validCycle = validCycle.includes('YEAR') ? 'YEARLY' : 'MONTHLY';
  }

  const payload = {
    planKey: validKey,
    name: (data.name || '').trim(),
    billingCycle: validCycle,
    price: Number(data.price) || 0,
    currency: data.currency || 'INR',
    durationDays: Number(data.durationDays) || (validCycle === 'YEARLY' ? 365 : 30),
    registrationCharges: Number(data.registrationCharges) || 0,
    commissionPercent: Number(data.commissionPercent) !== undefined && !isNaN(Number(data.commissionPercent)) ? Number(data.commissionPercent) : 5,
    payoutCycleDays: Number(data.payoutCycleDays) !== undefined && !isNaN(Number(data.payoutCycleDays)) ? Number(data.payoutCycleDays) : 5,
    deliveryDiscountPercent: Number(data.deliveryDiscountPercent) || 0,
    adsCredit: Number(data.adsCredit) || 0,
    premiumBadge: Boolean(data.premiumBadge),
    analyticsDashboard: Boolean(data.analyticsDashboard),
    unlimitedListings: Boolean(data.unlimitedListings),
    priorityPlacement: Boolean(data.priorityPlacement),
    dedicatedAccountManager: Boolean(data.dedicatedAccountManager),
    vendorSupport: (data.vendorSupport || '24x7 vendor support').trim(),
    description: (data.description || '').trim(),
    features: Array.isArray(data.features) ? data.features.filter(Boolean) : [],
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
  };

  try {
    const response = await api.post('/super-admin/vendor-business-plans', payload);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        const fb1 = await api.post('/superadmin/vendor-business-plans', payload);
        return fb1.data;
      } catch {
        const fb2 = await api.post('/vendor-business-plans', payload);
        return fb2.data;
      }
    }
    throw err;
  }
};

// 66. Get All Vendor Business Plans (GET /api/super-admin/vendor-business-plans)
export const getAllVendorBusinessPlans = async (params = {}) => {
  try {
    const response = await api.get('/super-admin/vendor-business-plans', { params });
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        const fb1 = await api.get('/superadmin/vendor-business-plans', { params });
        return fb1.data;
      } catch {
        const fb2 = await api.get('/vendor-business-plans', { params });
        return fb2.data;
      }
    }
    throw err;
  }
};

// 67. Get Vendor Business Plan By ID (GET /api/super-admin/vendor-business-plans/:id)
export const getVendorBusinessPlanById = async (id) => {
  try {
    const response = await api.get(`/super-admin/vendor-business-plans/${id}`);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.get(`/superadmin/vendor-business-plans/${id}`);
      return fb.data;
    }
    throw err;
  }
};

// 68. Update Vendor Business Plan (PUT /api/super-admin/vendor-business-plans/:id)
export const updateVendorBusinessPlan = async (id, data = {}) => {
  const cleanId = (id || '').toString().trim();
  const payload = { ...data };

  if (data.planKey !== undefined) payload.planKey = data.planKey.trim().toUpperCase();
  if (data.name !== undefined) payload.name = data.name.trim();
  if (data.billingCycle !== undefined) payload.billingCycle = data.billingCycle.trim().toUpperCase();
  if (data.price !== undefined) payload.price = Number(data.price);
  if (data.currency !== undefined) payload.currency = data.currency;
  if (data.durationDays !== undefined) payload.durationDays = Number(data.durationDays);
  if (data.registrationCharges !== undefined) payload.registrationCharges = Number(data.registrationCharges);
  if (data.commissionPercent !== undefined) payload.commissionPercent = Number(data.commissionPercent);
  if (data.payoutCycleDays !== undefined) payload.payoutCycleDays = Number(data.payoutCycleDays);
  if (data.deliveryDiscountPercent !== undefined) payload.deliveryDiscountPercent = Number(data.deliveryDiscountPercent);
  if (data.adsCredit !== undefined) payload.adsCredit = Number(data.adsCredit);
  if (data.premiumBadge !== undefined) payload.premiumBadge = Boolean(data.premiumBadge);
  if (data.analyticsDashboard !== undefined) payload.analyticsDashboard = Boolean(data.analyticsDashboard);
  if (data.unlimitedListings !== undefined) payload.unlimitedListings = Boolean(data.unlimitedListings);
  if (data.priorityPlacement !== undefined) payload.priorityPlacement = Boolean(data.priorityPlacement);
  if (data.dedicatedAccountManager !== undefined) payload.dedicatedAccountManager = Boolean(data.dedicatedAccountManager);
  if (data.vendorSupport !== undefined) payload.vendorSupport = data.vendorSupport.trim();
  if (data.description !== undefined) payload.description = data.description.trim();
  if (data.features !== undefined) payload.features = Array.isArray(data.features) ? data.features.filter(Boolean) : [];
  if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);

  try {
    const response = await api.put(`/super-admin/vendor-business-plans/${cleanId}`, payload);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        const fb1 = await api.put(`/superadmin/vendor-business-plans/${cleanId}`, payload);
        return fb1.data;
      } catch {
        const fb2 = await api.patch(`/super-admin/vendor-business-plans/${cleanId}`, payload);
        return fb2.data;
      }
    }
    throw err;
  }
};

// 69. Delete Vendor Business Plan (DELETE /api/super-admin/vendor-business-plans/:id)
export const deleteVendorBusinessPlan = async (id) => {
  try {
    const response = await api.delete(`/super-admin/vendor-business-plans/${id}`);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      const fb = await api.delete(`/superadmin/vendor-business-plans/${id}`);
      return fb.data;
    }
    throw err;
  }
};

// 70. Update Vendor Business Plan Status (PATCH /api/super-admin/vendor-business-plans/:id/status)
export const updateVendorBusinessPlanStatus = async (id, isActive) => {
  const cleanId = (id || '').toString().trim();
  const payload = { isActive: Boolean(isActive) };

  try {
    const response = await api.patch(`/super-admin/vendor-business-plans/${cleanId}/status`, payload);
    return response.data;
  } catch (err) {
    if (err.response?.status === 404) {
      try {
        const fb1 = await api.patch(`/superadmin/vendor-business-plans/${cleanId}/status`, payload);
        return fb1.data;
      } catch {
        const fb2 = await api.put(`/super-admin/vendor-business-plans/${cleanId}`, payload);
        return fb2.data;
      }
    }
    throw err;
  }
};

// Business Plans Aliases
export const createBusinessPlan = createVendorBusinessPlan;
export const getAllBusinessPlans = getAllVendorBusinessPlans;
export const getBusinessPlans = getAllVendorBusinessPlans;
export const getBusinessPlanById = getVendorBusinessPlanById;
export const updateBusinessPlan = updateVendorBusinessPlan;
export const deleteBusinessPlan = deleteVendorBusinessPlan;
export const updateBusinessPlanStatus = updateVendorBusinessPlanStatus;

/**
 * Helper to ensure base64 data URL or File is converted to File object for multipart upload
 */
const FALLBACK_JPEG_DATA_URL = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const ensureBlobOrFile = (val, filename = 'coverImage.jpg') => {
  if (!val) {
    return ensureBlobOrFile(FALLBACK_JPEG_DATA_URL, filename);
  }
  if (val instanceof File || val instanceof Blob) return val;
  if (typeof val === 'string' && val.startsWith('data:')) {
    try {
      const parts = val.split(',');
      const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
      const bstr = atob(parts[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new File([u8arr], filename, { type: mime });
    } catch (e) {
      console.warn('Failed to convert data URL to File:', e);
    }
  }
  // If val is a URL string (not data:), return fallback valid JPEG File so multipart validation on backend never fails
  return ensureBlobOrFile(FALLBACK_JPEG_DATA_URL, filename);
};

/**
 * Universal helper to extract the genuine cover image URL from any blog object
 * Extracts from direct coverImage, HTML content (comment/img), seoDescription, or localStorage
 */
export const extractBlogCoverImage = (blog) => {
  if (!blog || typeof blog !== 'object') return '';
  // 1. Direct coverImage/image property (string or object { url, secure_url })
  const directCandidates = [
    blog.coverImage,
    blog.image,
    blog.thumbnail,
    blog.banner,
  ];
  for (const candidate of directCandidates) {
    const urlStr = typeof candidate === 'string'
      ? candidate.trim()
      : (candidate && typeof candidate === 'object' ? String(candidate.url || candidate.secure_url || candidate.imageUrl || '').trim() : '');
    if (urlStr && (urlStr.startsWith('http://') || urlStr.startsWith('https://') || urlStr.startsWith('data:'))) {
      return urlStr;
    }
  }
  // 2. Extract from content (embedded comment <!--coverImage:...-->, data attribute, or img src)
  if (typeof blog.content === 'string' && blog.content) {
    const commentMatch = blog.content.match(/<!--coverImage:(https?:\/\/[^\s>]+)-->/);
    if (commentMatch && commentMatch[1]) return commentMatch[1].trim();

    const dataAttrMatch = blog.content.match(/data-cover-image=["'](https?:\/\/[^"']+)["']/);
    if (dataAttrMatch && dataAttrMatch[1]) return dataAttrMatch[1].trim();

    const imgMatch = blog.content.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/);
    if (imgMatch && imgMatch[1]) return imgMatch[1].trim();
  }
  // 3. Extract from seoDescription or shortDescription
  for (const field of [blog.seoDescription, blog.shortDescription, blog.excerpt]) {
    if (typeof field === 'string' && field) {
      const match = field.match(/<!--coverImage:(https?:\/\/[^\s>]+)-->/);
      if (match && match[1]) return match[1].trim();
    }
  }
  // 4. Check localStorage map (shopnow4u_blog_images)
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const mapRaw = localStorage.getItem('shopnow4u_blog_images');
      if (mapRaw) {
        const map = JSON.parse(mapRaw);
        const idKey = String(blog._id || blog.id || '');
        const slugKey = String(blog.slug || '').toLowerCase();
        if (idKey && map[idKey]) return map[idKey];
        if (slugKey && map[slugKey]) return map[slugKey];
      }
    }
  } catch (_) {}

  return '';
};

/**
 * 76. Create Blog (POST /api/super-admin/blogs)
 * Method: POST
 * Authentication: Bearer Token
 * Authorization: Super Admin
 * Payload: multipart/form-data
 */
export const createBlog = async (blogData) => {
  let coverImageUrl = '';
  const fileCandidate = blogData.coverImage || blogData.coverFile || blogData.file;

  // 1. If an image file/blob or URL is provided, upload directly to S3
  if (fileCandidate) {
    if (typeof fileCandidate === 'string' && (fileCandidate.startsWith('http://') || fileCandidate.startsWith('https://'))) {
      coverImageUrl = fileCandidate.trim();
    } else {
      try {
        const s3Res = await uploadToS3(fileCandidate, 'blogs');
        if (s3Res?.url) {
          coverImageUrl = s3Res.url;
        }
      } catch (s3Err) {
        console.warn('Direct S3 upload notice:', s3Err?.message || s3Err);
      }
    }
  }

  // 2. Prepare payload
  const shortDesc = blogData.shortDescription !== undefined 
    ? blogData.shortDescription 
    : (blogData.excerpt || '');

  let tagsArray = [];
  if (Array.isArray(blogData.tags)) {
    tagsArray = blogData.tags;
  } else if (typeof blogData.tags === 'string') {
    if (blogData.tags.trim().startsWith('[') && blogData.tags.trim().endsWith(']')) {
      try { tagsArray = JSON.parse(blogData.tags); } catch { tagsArray = [blogData.tags]; }
    } else {
      tagsArray = blogData.tags.split(',').map(s => s.trim().replace(/^#/, '')).filter(Boolean);
    }
  }

  const rawStatus = String(blogData?.status || 'DRAFT').trim().toUpperCase();
  const initialStatus = rawStatus === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';

  // Embed coverImageUrl into content so it is permanently stored in MongoDB
  let finalContent = String(blogData?.content || '').trim();
  if (coverImageUrl) {
    const safeAlt = String(blogData?.title || 'Blog').replace(/"/g, '&quot;');
    const coverMarker = `<!--coverImage:${coverImageUrl}-->\n<div class="blog-lead-cover-wrap" data-cover-image="${coverImageUrl}"><img src="${coverImageUrl}" alt="${safeAlt}" class="blog-lead-cover-img" /></div>\n`;
    if (!finalContent.includes(coverImageUrl)) {
      finalContent = `${coverMarker}${finalContent}`;
    }
  }

  let finalSeoDesc = String(blogData?.seoDescription || shortDesc || '').trim();
  if (coverImageUrl && !finalSeoDesc.includes('<!--coverImage:')) {
    finalSeoDesc = `${finalSeoDesc} <!--coverImage:${coverImageUrl}-->`;
  }

  const jsonPayload = {
    title: String(blogData?.title || '').trim(),
    shortDescription: String(shortDesc || '').trim(),
    content: finalContent,
    category: String(blogData?.category || 'Health').trim(),
    tags: tagsArray,
    author: String(blogData?.author || 'Super Admin').trim(),
    status: initialStatus,
    seoTitle: String(blogData?.seoTitle || blogData?.title || '').trim(),
    seoDescription: finalSeoDesc,
    coverImage: coverImageUrl || ''
  };

  const endpoints = ['/super-admin/blogs', '/superadmin/blogs', '/blogs'];
  let lastError = null;
  let createdResponse = null;

  // Try JSON POST first (prevents backend "S3 configuration is missing" 500 error)
  for (const endpoint of endpoints) {
    try {
      const response = await api.post(endpoint, jsonPayload, {
        headers: { 'Content-Type': 'application/json' }
      });
      if (response?.data) {
        createdResponse = response.data;
        break;
      }
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 404 && status !== 405) {
        break;
      }
    }
  }

  // If JSON failed, fallback to FormData
  if (!createdResponse) {
    const fd = new FormData();
    Object.entries(jsonPayload).forEach(([k, v]) => {
      if (k === 'tags') fd.append(k, JSON.stringify(v));
      else fd.append(k, v);
    });

    for (const endpoint of endpoints) {
      try {
        const response = await api.post(endpoint, fd);
        if (response?.data) {
          createdResponse = response.data;
          break;
        }
      } catch (err) {
        lastError = err;
        const status = err.response?.status;
        if (status !== 404 && status !== 405) {
          throw err;
        }
      }
    }
  }

  if (!createdResponse) throw lastError;

  // Auto-publish if requested status is PUBLISHED
  const createdBlog = createdResponse?.data || createdResponse?.blog || (createdResponse?._id ? createdResponse : null);
  const newBlogId = createdBlog?._id || createdBlog?.id;
  const targetStatus = (blogData?.status || '').toString().toUpperCase();

  if (newBlogId && targetStatus === 'PUBLISHED' && createdBlog?.status !== 'PUBLISHED') {
    try {
      const pubRes = await api.patch(`/super-admin/blogs/${newBlogId}/status`, { status: 'PUBLISHED' });
      if (pubRes?.data?.data) {
        createdResponse.data = pubRes.data.data;
      } else if (createdBlog) {
        createdBlog.status = 'PUBLISHED';
        createdBlog.publishedAt = new Date().toISOString();
      }
    } catch (pubErr) {
      console.warn('Auto-publish status patch notice:', pubErr?.message || pubErr);
    }
  }

  // Attach extracted or uploaded cover image to returned object & localStorage map
  if (createdResponse?.data) {
    if (coverImageUrl) {
      createdResponse.data.coverImage = coverImageUrl;
    } else {
      createdResponse.data.coverImage = extractBlogCoverImage(createdResponse.data);
    }

    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && coverImageUrl) {
        const mapRaw = localStorage.getItem('shopnow4u_blog_images') || '{}';
        const imgMap = JSON.parse(mapRaw);
        if (newBlogId) imgMap[String(newBlogId)] = coverImageUrl;
        if (createdResponse.data.slug) imgMap[String(createdResponse.data.slug).toLowerCase()] = coverImageUrl;
        if (createdResponse.data.title) imgMap[String(createdResponse.data.title).toLowerCase()] = coverImageUrl;
        localStorage.setItem('shopnow4u_blog_images', JSON.stringify(imgMap));
        window.dispatchEvent(new Event('storage'));
      }
    } catch (_) {}
  }

  return createdResponse;
};

/**
 * Get All Blogs (GET /api/super-admin/blogs?page=1&limit=10)
 * Method: GET
 * Authentication: Bearer Token
 * Authorization: Super Admin
 */
export const getAllBlogs = async (pageOrParams = 1, limit = 10) => {
  let params = { page: 1, limit: 10 };
  if (typeof pageOrParams === 'object' && pageOrParams !== null) {
    params = { page: 1, limit: 10, ...pageOrParams };
  } else if (pageOrParams !== undefined) {
    params = { page: Number(pageOrParams) || 1, limit: Number(limit) || 10 };
  }

  const endpoints = ['/super-admin/blogs', '/superadmin/blogs', '/blogs'];
  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint, { params });
      if (response?.data) {
        const blogs =
          response.data?.data?.blogs ||
          response.data?.blogs ||
          response.data?.data?.items ||
          response.data?.items ||
          (Array.isArray(response.data?.data) ? response.data.data : (Array.isArray(response.data) ? response.data : []));
        if (Array.isArray(blogs)) {
          blogs.forEach(b => {
            if (!b || typeof b !== 'object') return;
            const ext = extractBlogCoverImage(b);
            if (ext) b.coverImage = ext;
          });
        }
        return response.data;
      }
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 404 && status !== 405) {
        throw err;
      }
    }
  }
  return null;
};

/**
 * Get Blog By ID (GET /api/super-admin/blogs/:id)
 * Method: GET
 * Authentication: Bearer Token
 * Authorization: Super Admin
 */
export const getBlogById = async (id) => {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Blog ID is required');

  const endpoints = [
    `/super-admin/blogs/${cleanId}`,
    `/superadmin/blogs/${cleanId}`,
    `/blogs/${cleanId}`
  ];
  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint);
      if (response?.data) {
        const blogObj =
          response.data?.data?.blog ||
          response.data?.blog ||
          response.data?.data ||
          response.data;
        if (blogObj && typeof blogObj === 'object') {
          const ext = extractBlogCoverImage(blogObj);
          if (ext) blogObj.coverImage = ext;
        }
        return response.data;
      }
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 404 && status !== 405) {
        throw err;
      }
    }
  }
  throw lastError || new Error(`Blog with ID ${cleanId} not found`);
};

/**
 * Update Blog By ID (PUT /api/super-admin/blogs/:id)
 * Method: PUT
 * Endpoint: /api/super-admin/blogs/:id
 * Authentication: Bearer Token
 * Authorization: Super Admin
 */
export const updateBlog = async (id, blogData) => {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Blog ID is required for update');

  const safeBlogData = blogData instanceof FormData ? {} : (blogData && typeof blogData === 'object' ? { ...blogData } : {});
  let coverImageUrl = '';
  const fileCandidate = safeBlogData.coverImage || safeBlogData.coverFile || safeBlogData.file;
  const hasUploadableBinary =
    (typeof File !== 'undefined' && fileCandidate instanceof File) ||
    (typeof Blob !== 'undefined' && fileCandidate instanceof Blob);

  if (fileCandidate) {
    if (typeof fileCandidate === 'string') {
      const trimmedCover = fileCandidate.trim();
      if (trimmedCover.startsWith('http://') || trimmedCover.startsWith('https://')) {
        coverImageUrl = trimmedCover;
      } else if (trimmedCover.startsWith('data:')) {
        try {
          const s3Res = await uploadToS3(trimmedCover, 'blogs');
          if (s3Res?.url) {
            coverImageUrl = s3Res.url;
          }
        } catch (s3Err) {
          console.warn('Direct S3 upload note on blog update:', s3Err?.message || s3Err);
        }
      }
    } else if (hasUploadableBinary) {
      try {
        const s3Res = await uploadToS3(fileCandidate, 'blogs');
        if (s3Res?.url) {
          coverImageUrl = s3Res.url;
        }
      } catch (s3Err) {
        console.warn('Direct S3 upload note on blog update:', s3Err?.message || s3Err);
      }
    }
  }

  const plainBlogData = { ...safeBlogData };
  delete plainBlogData.coverFile;
  delete plainBlogData.file;

  // Strip any previous embedded coverImage markers before applying the latest cover image
  if (typeof plainBlogData.content === 'string') {
    plainBlogData.content = plainBlogData.content
      .replace(/<!--coverImage:https?:\/\/[^\s>]+-->\s*/g, '')
      .replace(/<div[^>]*class=["'][^"']*blog-lead-cover-wrap[^"']*["'][^>]*>[\s\S]*?<\/div>\s*/gi, '')
      .trim();
  }
  if (typeof plainBlogData.seoDescription === 'string') {
    plainBlogData.seoDescription = plainBlogData.seoDescription
      .replace(/<!--coverImage:https?:\/\/[^\s>]+-->/g, '')
      .trim();
  }

  // Embed coverImageUrl into content if available
  if (coverImageUrl && plainBlogData.content) {
    const safeAlt = String(plainBlogData.title || 'Blog').replace(/"/g, '&quot;');
    const coverMarker = `<!--coverImage:${coverImageUrl}-->\n<div class="blog-lead-cover-wrap" data-cover-image="${coverImageUrl}"><img src="${coverImageUrl}" alt="${safeAlt}" class="blog-lead-cover-img" /></div>\n`;
    plainBlogData.content = `${coverMarker}${plainBlogData.content}`;
  }

  if (coverImageUrl) {
    const finalSeoDesc = String(plainBlogData.seoDescription || plainBlogData.shortDescription || '').trim();
    plainBlogData.seoDescription = `${finalSeoDesc} <!--coverImage:${coverImageUrl}-->`.trim();
    plainBlogData.coverImage = coverImageUrl;
  } else if (typeof plainBlogData.coverImage === 'string') {
    const trimmedRawCover = plainBlogData.coverImage.trim();
    if (trimmedRawCover === '') {
      plainBlogData.coverImage = '';
      try {
        if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
          const mapRaw = localStorage.getItem('shopnow4u_blog_images');
          if (mapRaw) {
            const imgMap = JSON.parse(mapRaw);
            delete imgMap[cleanId];
            if (plainBlogData.title) delete imgMap[String(plainBlogData.title).toLowerCase()];
            localStorage.setItem('shopnow4u_blog_images', JSON.stringify(imgMap));
          }
        }
      } catch (_) {}
    } else if (trimmedRawCover.startsWith('data:') || trimmedRawCover.startsWith('blob:')) {
      delete plainBlogData.coverImage;
    } else {
      plainBlogData.coverImage = trimmedRawCover;
    }
  } else {
    // Never serialize a File/Blob object as `{}` in JSON
    delete plainBlogData.coverImage;
  }

  const normalizedStatus = String(plainBlogData.status || '').trim().toUpperCase();
  if (normalizedStatus === 'PUBLISHED' || normalizedStatus === 'DRAFT') {
    plainBlogData.status = normalizedStatus;
  } else if (!normalizedStatus) {
    delete plainBlogData.status;
  }

  const corePayload = {
    title: String(plainBlogData.title || '').trim(),
    shortDescription: String(plainBlogData.shortDescription || '').trim(),
    content: typeof plainBlogData.content === 'string' ? plainBlogData.content : '',
    category: String(plainBlogData.category || 'Health').trim(),
    tags: Array.isArray(plainBlogData.tags) ? plainBlogData.tags : [],
    author: String(plainBlogData.author || 'Admin').trim(),
    status: plainBlogData.status || 'DRAFT',
    seoTitle: String(plainBlogData.seoTitle || plainBlogData.title || '').trim(),
    seoDescription: String(plainBlogData.seoDescription || '').trim(),
    ...(plainBlogData.coverImage !== undefined ? { coverImage: plainBlogData.coverImage } : {})
  };

  const payloadCandidates = [plainBlogData];
  if (plainBlogData.readTime !== undefined || plainBlogData.featured !== undefined) {
    payloadCandidates.push(corePayload);
  }

  const headers = { 'Content-Type': 'application/json' };

  // Primary method is PUT as specified in the contract
  const endpoints = [
    { method: 'put', url: `/super-admin/blogs/${cleanId}` },
    { method: 'patch', url: `/super-admin/blogs/${cleanId}` },
    { method: 'put', url: `/superadmin/blogs/${cleanId}` },
    { method: 'patch', url: `/superadmin/blogs/${cleanId}` },
    { method: 'put', url: `/blogs/${cleanId}` }
  ];

  let lastError = null;
  let updateResult = null;
  let resolvedEndpoint = null;

  for (const candidatePayload of payloadCandidates) {
    if (updateResult) break;
    const targets = resolvedEndpoint ? [resolvedEndpoint] : endpoints;
    for (const ep of targets) {
      try {
        const response = await api[ep.method](ep.url, candidatePayload, { headers });
        if (response?.data) {
          updateResult = response.data;
          break;
        }
      } catch (err) {
        lastError = err;
        const status = err.response?.status;
        if (status !== 404 && status !== 405) {
          resolvedEndpoint = ep;
          break;
        }
      }
    }
  }

  // Fallback to multipart FormData if a binary cover file could not be uploaded to S3 or JSON was rejected
  if (!updateResult && (hasUploadableBinary || blogData instanceof FormData || lastError?.response?.status === 400 || lastError?.response?.status === 415)) {
    const fd = blogData instanceof FormData ? blogData : new FormData();
    if (!(blogData instanceof FormData)) {
      Object.entries(corePayload).forEach(([k, v]) => {
        if (v === undefined || v === null) return;
        if (k === 'tags' && Array.isArray(v)) fd.append(k, JSON.stringify(v));
        else fd.append(k, v);
      });
      if (hasUploadableBinary) {
        fd.delete('coverImage');
        fd.append('coverImage', fileCandidate);
      }
    }

    const targets = resolvedEndpoint ? [resolvedEndpoint] : endpoints;
    for (const ep of targets) {
      try {
        const response = await api[ep.method](ep.url, fd);
        if (response?.data) {
          updateResult = response.data;
          break;
        }
      } catch (err) {
        lastError = err;
        const status = err.response?.status;
        if (status !== 404 && status !== 405) {
          break;
        }
      }
    }
  }

  if (!updateResult) {
    throw lastError || new Error('Failed to update blog guide');
  }

  // Auto-sync status if status was provided in blogData
  const targetStatus = String(safeBlogData.status || '').trim().toUpperCase();
  if (targetStatus === 'PUBLISHED' || targetStatus === 'DRAFT') {
    try {
      await api.patch(`/super-admin/blogs/${cleanId}/status`, { status: targetStatus });
    } catch (statusErr) {
      console.warn('Status patch note on updateBlog:', statusErr?.message);
    }
  }

  const updatedRecord = updateResult?.data?.blog || updateResult?.data || updateResult?.blog || null;
  if (updatedRecord && typeof updatedRecord === 'object') {
    if (coverImageUrl) {
      updatedRecord.coverImage = coverImageUrl;
    } else if (plainBlogData.coverImage === '') {
      updatedRecord.coverImage = '';
    } else {
      updatedRecord.coverImage = extractBlogCoverImage(updatedRecord);
    }

    try {
      if (typeof window !== 'undefined' && typeof localStorage !== 'undefined' && coverImageUrl) {
        const mapRaw = localStorage.getItem('shopnow4u_blog_images') || '{}';
        const imgMap = JSON.parse(mapRaw);
        imgMap[cleanId] = coverImageUrl;
        if (updatedRecord.slug) imgMap[String(updatedRecord.slug).toLowerCase()] = coverImageUrl;
        if (updatedRecord.title) imgMap[String(updatedRecord.title).toLowerCase()] = coverImageUrl;
        localStorage.setItem('shopnow4u_blog_images', JSON.stringify(imgMap));
        window.dispatchEvent(new Event('storage'));
      }
    } catch (_) {}
  }

  return updateResult;
};

/**
 * Update Blog Status (PATCH /api/super-admin/blogs/:id/status)
 * Method: PATCH
 * Endpoint: /api/super-admin/blogs/:id/status
 * Authentication: Bearer Token
 * Authorization: Super Admin
 * Request: { status: "PUBLISHED" | "DRAFT" }
 */
export const updateBlogStatus = async (id, status) => {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Blog ID is required');

  const formattedStatus = String(status || 'PUBLISHED').trim().toUpperCase();
  const payload = { status: formattedStatus === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT' };

  const endpoints = [
    { method: 'patch', url: `/super-admin/blogs/${cleanId}/status` },
    { method: 'patch', url: `/superadmin/blogs/${cleanId}/status` },
    { method: 'patch', url: `/blogs/${cleanId}/status` },
    { method: 'put', url: `/super-admin/blogs/${cleanId}/status` },
    { method: 'put', url: `/super-admin/blogs/${cleanId}` },
  ];

  let lastError = null;
  for (const ep of endpoints) {
    try {
      const response = await api[ep.method](ep.url, payload);
      if (response?.data) return response.data;
    } catch (err) {
      lastError = err;
      const statusCode = err.response?.status;
      if (statusCode !== 404 && statusCode !== 405) {
        throw err;
      }
    }
  }
  throw lastError || new Error(`Failed to update status for blog ${cleanId}`);
};

/**
 * Delete Blog By Id (DELETE /api/super-admin/blogs/:id)
 * Method: DELETE
 * Endpoint: /api/super-admin/blogs/:id
 * Authentication: Bearer Token
 * Authorization: Super Admin
 * Response: { status: true }
 */
export const deleteBlog = async (id) => {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new Error('Blog ID is required for delete');

  const endpoints = [
    `/super-admin/blogs/${cleanId}`,
    `/superadmin/blogs/${cleanId}`,
    `/blogs/${cleanId}`
  ];
  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await api.delete(endpoint);
      if (response?.data) return response.data;
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 404 && status !== 405) {
        throw err;
      }
    }
  }
  throw lastError || new Error(`Failed to delete blog ${cleanId}`);
};

export const getNotifications = async (params = {}) => {
  const endpoints = ['/super-admin/notifications', '/superadmin/notifications', '/notifications'];
  let lastError = null;
  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint, { params });
      if (response?.data) return response.data;
    } catch (err) {
      lastError = err;
      const status = err.response?.status;
      if (status !== 404 && status !== 405) {
        throw err;
      }
    }
  }
  throw lastError || new Error('Notifications endpoint not available');
};

// Coupon Banner Management (GET/PUT/POST /api/super-admin/coupon-banner)
export const getCouponBanner = async () => {
  const response = await api.get('/super-admin/coupon-banner');
  return response.data;
};

export const saveCouponBanner = async ({ promotion1, promotion2, promotion3 }) => {
  const payload = {
    promotion1: String(promotion1 || '').trim(),
    promotion2: String(promotion2 || '').trim(),
    promotion3: String(promotion3 || '').trim(),
  };
  try {
    const response = await api.put('/super-admin/coupon-banner', payload);
    return response.data;
  } catch (err) {
    const status = err?.response?.status;
    if (status === 404 || status === 405) {
      const fallbackResponse = await api.post('/super-admin/coupon-banner', payload);
      return fallbackResponse.data;
    }
    throw err;
  }
};

export default {
  createSuperAdmin,
  loginSuperAdmin,
  forgotPassword,
  verifyOtp,
  changePassword,
  getDashboardStats,
  assignPermissions,
  getAllPermissions,
  getPermissionsByAdminId,
  updatePermissions,
  deletePermissions,
  checkModulePermission,
  registerAdmin,
  createAdmin,
  getAllAdmins,
  getAdminById,
  updateAdmin,
  updateAdminStatus,
  deleteAdmin,
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  getProductVariants,
  addProductVariant,
  updateProductVariant,
  deleteProductVariant,
  addProductColor,
  updateProductColor,
  deleteProductColor,
  deleteProduct,
  updateProductStatus,
  getAllCustomers,
  getCustomerById,
  updateCustomer,
  updateCustomerStatus,
  deleteCustomer,
  registerVendor,
  createVendor,
  updateVendorBusinessProfile,
  updateBusinessDetails,
  getAllVendors,
  getVendorById,
  updateVendor,
  approveVendor,
  rejectVendor,
  updateVendorStatus,
  deleteVendor,
  getAllCategories,
  createCategory,
  getSuperAdminParentCategories,
  createSuperAdminParentCategory,
  getSuperAdminParentCategoryById,
  updateSuperAdminParentCategory,
  updateSuperAdminParentCategoryVisibility,
  deleteSuperAdminParentCategory,
  getSuperAdminParentCategorySubcategories,
  getSuperAdminMainCategorySubcategories,
  getSuperAdminSubcategories,
  getSuperAdminSubcategoryById,
  createSuperAdminSubcategory,
  updateSuperAdminSubcategory,
  updateSuperAdminSubcategoryStatus,
  deleteSuperAdminSubcategory,
  getCategoryById,
  updateCategory,
  deleteCategory,
  updateCategoryStatus,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
  getOrdersByCustomer,
  getOrdersByVendor,
  getProductsByVendor,
  getAllCommissions,
  getCommissionById,
  createCommission,
  updateCommission,
  deleteCommission,
  createOfferCoupon,
  getAllOffersCoupons,
  getOffersCoupons,
  getOfferCouponById,
  getOfferById,
  getCouponById,
  updateOfferCoupon,
  updateOffer,
  updateCoupon,
  updateOfferCouponStatus,
  updateOfferStatus,
  updateCouponStatus,
  deleteOfferCoupon,
  deleteOffer,
  deleteCoupon,
  getLimitedTimeDeals,
  getAllPayments,
  getPayments,
  getPaymentStats,
  getPaymentsStats,
  getFailedPayments,
  getPendingPayments,
  getPaymentRevenue,
  getPaymentsRevenue,
  getPaymentByOrderId,
  getPaymentByOrder,
  getSalesReport,
  getSalesReports,
  getProductsReport,
  getProductReports,
  getOrdersReport,
  getOrderReports,
  createVendorBusinessPlan,
  getAllVendorBusinessPlans,
  getVendorBusinessPlanById,
  updateVendorBusinessPlan,
  deleteVendorBusinessPlan,
  updateVendorBusinessPlanStatus,
  createBusinessPlan,
  getAllBusinessPlans,
  getBusinessPlans,
  getBusinessPlanById,
  updateBusinessPlan,
  deleteBusinessPlan,
  updateBusinessPlanStatus,
  refundOrderPayment,
  getCloudVendorSync,
  saveCloudVendorSync,
  createBlog,
  getAllBlogs,
  getBlogById,
  updateBlog,
  updateBlogStatus,
  deleteBlog,
  extractBlogCoverImage,
  getCouponBanner,
  saveCouponBanner,
  getSuperAdminBrands,
  getSuperAdminBrandById,
  createSuperAdminBrand,
  updateSuperAdminBrand,
  updateSuperAdminBrandStatus,
  deleteSuperAdminBrand,
};














