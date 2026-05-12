/**
 * API Service - Axios instance with JWT interceptor
 */
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = __DEV__
  ? 'http://10.0.2.2:8080/api/v1'  // Android emulator → localhost
  : 'https://api.virtualtryon.com/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor - attach JWT
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor - handle 401 + token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const refreshToken = await AsyncStorage.getItem('refreshToken');
        const response = await axios.post(`${API_BASE_URL}/auth/refresh`, null, {
          headers: { Authorization: `Bearer ${refreshToken}` },
        });

        const { accessToken, refreshToken: newRefresh } = response.data.data;
        await AsyncStorage.setItem('accessToken', accessToken);
        await AsyncStorage.setItem('refreshToken', newRefresh);

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

// ─── Auth API ───
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  verify: () => api.get('/auth/verify'),
};

// ─── User API ───
export const userAPI = {
  getProfile: () => api.get('/users/me'),
  updateProfile: (data) => api.put('/users/me', data),
  getSubscription: () => api.get('/users/me/subscription'),
  getUsage: () => api.get('/users/me/usage'),
};

// ─── Try-On API ───
export const tryOnAPI = {
  process: (formData) => api.post('/tryon/process', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }),
  getJobStatus: (jobId) => api.get(`/tryon/jobs/${jobId}`),
  getHistory: (offset = 0, limit = 20) => api.get(`/tryon/history?offset=${offset}&limit=${limit}`),
  deleteJob: (jobId) => api.delete(`/tryon/history/${jobId}`),
  bookmark: (jobId) => api.post(`/tryon/results/${jobId}/bookmark`),
  getCatalog: (category, page = 1) =>
    api.get(`/tryon/clothing/catalog?page=${page}${category ? `&category=${category}` : ''}`),
  uploadClothing: (formData) => api.post('/tryon/clothing/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

// ─── Payment API ───
export const paymentAPI = {
  createOrder: (planId, promoCode) => api.post('/payments/create-order', { planId, promoCode }),
  verifyPayment: (data) => api.post('/payments/verify', data),
  getInvoices: () => api.get('/payments/invoices'),
};

// ─── Recommendation API ───
export const recommendationAPI = {
  generate: (jobId, limit = 10) => api.post('/recommendations/generate', { jobId, limit }),
  getTrending: (period = 'week', limit = 20) =>
    api.get(`/recommendations/trending?period=${period}&limit=${limit}`),
  feedback: (productId, action, jobId) =>
    api.post(`/recommendations/${productId}/feedback`, { action, jobId }),
};

export default api;
