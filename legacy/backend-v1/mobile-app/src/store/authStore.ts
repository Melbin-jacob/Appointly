// src/store/authStore.ts
import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { authAPI, businessAPI } from '../services/api';

interface Business {
  id: string;
  business_name: string;
  username: string;
  profile_slug: string;
  subscription_status: string;
  trial_ends_at: string;
  logo_url: string | null;
  avg_rating: number;
  total_reviews: number;
}

interface AuthState {
  user: any | null;
  business: Business | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login:    (email: string, password: string) => Promise<void>;
  logout:   () => Promise<void>;
  loadSession: () => Promise<void>;
  refreshBusiness: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user:            null,
  business:        null,
  isAuthenticated: false,
  isLoading:       true,

  login: async (email, password) => {
    const { data } = await authAPI.login({ email, password });
    await SecureStore.setItemAsync('access_token',  data.access_token);
    await SecureStore.setItemAsync('refresh_token', data.refresh_token);
    set({ user: data.user, business: data.business, isAuthenticated: true });
  },

  logout: async () => {
    try { await authAPI.logout(); } catch {}
    await SecureStore.deleteItemAsync('access_token');
    await SecureStore.deleteItemAsync('refresh_token');
    set({ user: null, business: null, isAuthenticated: false });
  },

  loadSession: async () => {
    try {
      const token = await SecureStore.getItemAsync('access_token');
      if (!token) { set({ isLoading: false }); return; }
      const { data } = await businessAPI.getMe();
      set({ business: data, isAuthenticated: true, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  refreshBusiness: async () => {
    const { data } = await businessAPI.getMe();
    set({ business: data });
  },
}));
