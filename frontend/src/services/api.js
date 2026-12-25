import axios from 'axios';
import { isMobileDevice } from '../utils/device';

const API_BASE_URL = import.meta.env?.VITE_API_URL || '/api';

export const SOCKET_URL =
  import.meta.env?.VITE_SOCKET_URL ||
  (API_BASE_URL.startsWith('http') ? API_BASE_URL.replace(/\/api\/?$/, '') : undefined);

export const resolveAssetUrl = (url) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url) || url.startsWith('blob:') || url.startsWith('data:')) {
    return url;
  }
  if (url.startsWith('/api') && SOCKET_URL) {
    return `${SOCKET_URL}${url}`;
  }
  return url;
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('authToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (isMobileDevice()) {
      config.headers['X-Client-Platform'] = 'mobile';
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const reqUrl = error.config?.url || '';
    const isAuthRequest =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/forgot-password') ||
      reqUrl.includes('/auth/verify-reset-otp') ||
      reqUrl.includes('/auth/reset-password') ||
      reqUrl.includes('/auth/resend-admin-otp');
    if (error.response?.status === 401 && !isAuthRequest) {
      localStorage.removeItem('authToken');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// ========== AUTH API CALLS ==========
export const authAPI = {
  login: (credentials) => apiClient.post('/auth/login', credentials),
  forgotPasswordStatus: (employeeId) =>
    apiClient.post('/auth/forgot-password-status', { employeeId }),
  forgotPassword: (employeeId) => apiClient.post('/auth/forgot-password', { employeeId }),
  verifyResetOtp: (data) => apiClient.post('/auth/verify-reset-otp', data),
  resetPassword: (data) => apiClient.post('/auth/reset-password', data),
  resendAdminOtp: (challengeToken) =>
    apiClient.post('/auth/resend-admin-otp', { challengeToken }),
  getMe: () => apiClient.get('/auth/me'),
  updateProfilePicture: (file) => {
    const formData = new FormData();
    formData.append('avatar', file);
    return apiClient.put('/auth/profile-picture', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  removeProfilePicture: () => apiClient.delete('/auth/profile-picture'),
  changePassword: (data) => apiClient.put('/auth/change-password', data),
  getEmployeeAccessMap: () => apiClient.get('/auth/employee-access'),
  setEmployeeAccess: (data) => apiClient.post('/auth/employee-access', data),
};

// ========== EMPLOYEE API CALLS ==========
export const employeeAPI = {
  getAll: (params) => apiClient.get('/employees', { params }),
  getMe: () => apiClient.get('/employees/me'),
  updateMe: (data) => apiClient.put('/employees/me', data),
  getById: (id) => apiClient.get(`/employees/${id}`),
  create: (data) => apiClient.post('/employees', data),
  bulkCreate: (employees) => apiClient.post('/employees/bulk', { employees }),
  update: (id, data) => apiClient.put(`/employees/${id}`, data),
  delete: (id) => apiClient.delete(`/employees/${id}`),
  getByDepartment: () => apiClient.get('/employees/stats/department'),
};

// ========== ATTENDANCE API CALLS ==========
export const attendanceAPI = {
  getAll: (params) => apiClient.get('/attendance', { params }),
  getByDate: (date) => apiClient.get(`/attendance/date/${date}`),
  checkIn: (data) => apiClient.post('/attendance/check-in', data),
  checkOut: (data) => apiClient.post('/attendance/check-out', data),
  mark: (data) => apiClient.post('/attendance', data),
  update: (id, data) => apiClient.put(`/attendance/${id}`, data),
  delete: (id) => apiClient.delete(`/attendance/${id}`),
  getSummary: (date) => apiClient.get(`/attendance/summary/date/${date}`),
};

// ========== LEAVE API CALLS ==========
export const leaveAPI = {
  getAll: (params) => apiClient.get('/leaves', { params }),
  getById: (id) => apiClient.get(`/leaves/${id}`),
  create: (data) => apiClient.post('/leaves', data),
  update: (id, data) => apiClient.put(`/leaves/${id}`, data),
  delete: (id) => apiClient.delete(`/leaves/${id}`),
  getPending: () => apiClient.get('/leaves/status/pending'),
};

// ========== TASK API CALLS ==========
export const taskAPI = {
  getAll: (params) => apiClient.get('/tasks', { params }),
  getMeta: () => apiClient.get('/tasks/meta'),
  create: (data) => apiClient.post('/tasks', data),
  update: (id, data) => apiClient.put(`/tasks/${id}`, data),
  delete: (id) => apiClient.delete(`/tasks/${id}`),
};

// ========== PROJECT API CALLS ==========
export const projectAPI = {
  getAll: () => apiClient.get('/projects'),
  create: (data) => apiClient.post('/projects', data),
  update: (id, data) => apiClient.put(`/projects/${id}`, data),
  delete: (id) => apiClient.delete(`/projects/${id}`),
};

// ========== PAYMENT API CALLS ==========
export const paymentAPI = {
  getAll: (params) => apiClient.get('/payments', { params }),
  generate: (data) => apiClient.post('/payments/generate', data),
  create: (data) => apiClient.post('/payments', data),
  update: (id, data) => apiClient.put(`/payments/${id}`, data),
  delete: (id) => apiClient.delete(`/payments/${id}`),
};

// ========== EXPENSE API CALLS (ADMIN ONLY) ==========
export const expenseAPI = {
  getAll: (params) => apiClient.get('/expenses', { params }),
  create: (formData) =>
    apiClient.post('/expenses', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  update: (id, formData) =>
    apiClient.put(`/expenses/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  delete: (id) => apiClient.delete(`/expenses/${id}`),
  downloadReceipt: (id, inline = false) =>
    apiClient.get(`/expenses/${id}/receipt${inline ? '?inline=1' : ''}`, { responseType: 'blob' }),
};

// ========== PROJECT PAYMENTS API CALLS (ADMIN ONLY) ==========
export const projectPaymentAPI = {
  getAll: (params) => apiClient.get('/project-payments', { params }),
  getByProject: (projectId) => apiClient.get(`/project-payments/${projectId}`),
  saveSchedule: (projectId, data) =>
    apiClient.put(`/project-payments/${projectId}/schedule`, data),
  recordPayment: (projectId, data) =>
    apiClient.post(`/project-payments/${projectId}/payments`, data),
  updatePayment: (paymentId, data) =>
    apiClient.put(`/project-payments/payments/${paymentId}`, data),
  deletePayment: (paymentId) => apiClient.delete(`/project-payments/payments/${paymentId}`),
};

// ========== FINANCE SUMMARY API CALLS (ADMIN ONLY) ==========
export const financeAPI = {
  getSummary: (month) => apiClient.get('/finance/summary', { params: { month } }),
};

// ========== PRIVATE CHAT API CALLS ==========
export const chatAPI = {
  getUsers: () => apiClient.get('/chat/users'),
  getConversations: () => apiClient.get('/chat/conversations'),
  openDirect: (recipientUserId) =>
    apiClient.post('/chat/conversations/direct', { recipientUserId }),
  createGroup: (data) => apiClient.post('/chat/conversations/group', data),
  updateGroupMembers: (conversationId, data) =>
    apiClient.put(`/chat/conversations/${conversationId}/members`, data),
  addGroupMembers: (conversationId, memberUserIds) =>
    apiClient.post(`/chat/conversations/${conversationId}/members`, { memberUserIds }),
  removeGroupMember: (conversationId, userId) =>
    apiClient.delete(`/chat/conversations/${conversationId}/members/${userId}`),
  setGroupMemberAdmin: (conversationId, userId, isAdmin) =>
    apiClient.patch(`/chat/conversations/${conversationId}/members/${userId}/admin`, { isAdmin }),
  exitGroup: (conversationId) => apiClient.post(`/chat/conversations/${conversationId}/exit`),
  getConversationMedia: (conversationId) =>
    apiClient.get(`/chat/conversations/${conversationId}/media`),
  getMessages: (conversationId) => apiClient.get(`/chat/conversations/${conversationId}/messages`),
  sendMessage: (conversationId, body, file = null) => {
    if (file) {
      const formData = new FormData();
      formData.append('body', body || '');
      formData.append('file', file);
      return apiClient.post(`/chat/conversations/${conversationId}/messages`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return apiClient.post(`/chat/conversations/${conversationId}/messages`, { body });
  },
  downloadFile: (messageId) =>
    apiClient.get(`/chat/files/${messageId}/download`, { responseType: 'blob' }),
  fetchImagePreview: (messageId) =>
    apiClient.get(`/chat/files/${messageId}/download?inline=1`, { responseType: 'blob' }),
  getMessageInfo: (messageId) => apiClient.get(`/chat/messages/${messageId}/info`),
  editMessage: (messageId, body) => apiClient.patch(`/chat/messages/${messageId}`, { body }),
  deleteMessage: (messageId) => apiClient.delete(`/chat/messages/${messageId}`),
  markRead: (conversationId) => apiClient.patch(`/chat/conversations/${conversationId}/read`),
  getUnreadCount: () => apiClient.get('/chat/unread-count'),
};

// ========== AI API CALLS ==========
export const aiAPI = {
  getDashboardSummary: () => apiClient.get('/ai/dashboard-summary'),
  getMyDashboard: () => apiClient.get('/ai/my-dashboard'),
  getPromotionRecommendations: () => apiClient.get('/ai/promotion-recommendations'),
  getPerformanceOverview: () => apiClient.get('/ai/performance-overview'),
  getPerformanceByEmployee: (employeeId) => apiClient.get(`/ai/performance/${employeeId}`),
  updatePerformance: (employeeId, data) => apiClient.put(`/ai/performance/${employeeId}`, data),
  getWorkFromHome: () => apiClient.get('/ai/work-from-home'),
};

// ========== SETTINGS API CALLS ==========
export const settingsAPI = {
  get: () => apiClient.get('/settings'),
  update: (data) => apiClient.put('/settings', data),
  getStorageStats: () => apiClient.get('/settings/storage'),
  cleanupOrphanStorage: () => apiClient.post('/settings/storage/cleanup-orphans'),
};

// ========== NOTIFICATIONS API CALLS ==========
export const notificationAPI = {
  getAll: (params) => apiClient.get('/notifications', { params }),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`),
  markAllRead: () => apiClient.patch('/notifications/read-all'),
  delete: (id) => apiClient.delete(`/notifications/${id}`),
};

export default apiClient;
