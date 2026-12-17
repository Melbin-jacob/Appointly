// src/services/api.ts
import axios, { AxiosInstance, AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

// ── Axios instance ────────────────────────────────────────────
const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

// ── Request interceptor — attach JWT ─────────────────────────
api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response interceptor — handle 401 / token refresh ────────
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as any;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refreshToken = await SecureStore.getItemAsync('refresh_token');
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, { refresh_token: refreshToken });
        await SecureStore.setItemAsync('access_token', data.access_token);
        await SecureStore.setItemAsync('refresh_token', data.refresh_token);
        original.headers.Authorization = `Bearer ${data.access_token}`;
        return api(original);
      } catch {
        await SecureStore.deleteItemAsync('access_token');
        await SecureStore.deleteItemAsync('refresh_token');
        // Trigger logout in store
      }
    }
    return Promise.reject(error);
  }
);

// ── Auth ──────────────────────────────────────────────────────
export const authAPI = {
  register:       (data: any) => api.post('/auth/register', data),
  login:          (data: any) => api.post('/auth/login', data),
  logout:         ()          => api.post('/auth/logout'),
  forgotPassword: (email: string) => api.post('/auth/forgot-password', { email }),
  refreshToken:   (refresh_token: string) => api.post('/auth/refresh', { refresh_token }),
};

// ── Business ──────────────────────────────────────────────────
export const businessAPI = {
  getMe:    ()        => api.get('/businesses/me'),
  updateMe: (data: any) => api.put('/businesses/me', data),
  uploadLogo: (form: FormData) => api.post('/businesses/me/logo', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  getPublicProfile: (slug: string) => api.get(`/businesses/${slug}/public`),
};

// ── Slots ─────────────────────────────────────────────────────
export const slotsAPI = {
  getMySlots:      ()           => api.get('/slots'),
  createSlots:     (slots: any[]) => api.post('/slots', { slots }),
  deleteSlot:      (id: string) => api.delete(`/slots/${id}`),
  toggleBlock:     (id: string) => api.patch(`/slots/${id}/block`),
  getAvailable:    (businessId: string, date?: string) =>
    api.get(`/slots/${businessId}/available`, { params: { date } }),
};

// ── Appointments ──────────────────────────────────────────────
export const appointmentsAPI = {
  getMyAppointments: (params?: any) => api.get('/appointments', { params }),
  getAppointment:    (id: string)   => api.get(`/appointments/${id}`),
  accept:            (id: string, owner_note?: string) =>
    api.patch(`/appointments/${id}/accept`, { owner_note }),
  decline:           (id: string, owner_note?: string) =>
    api.patch(`/appointments/${id}/decline`, { owner_note }),
};

// ── Notifications ─────────────────────────────────────────────
export const notificationsAPI = {
  getAll:        ()          => api.get('/notifications'),
  markRead:      (id: string) => api.patch(`/notifications/${id}/read`),
  markAllRead:   ()          => api.patch('/notifications/read-all'),
  registerToken: (expo_token: string, device_type: string) =>
    api.post('/notifications/register-token', { expo_token, device_type }),
};

// ── Billing ───────────────────────────────────────────────────
export const billingAPI = {
  getStatus:      ()           => api.get('/billing/status'),
  createSetupIntent: ()        => api.post('/billing/setup-intent'),
  subscribe:      (payment_method_id: string) =>
    api.post('/billing/subscribe', { payment_method_id }),
  cancel:         ()           => api.delete('/billing/cancel'),
};

export default api;
