// src/i18n/index.ts
// Appointly i18n Engine — zero external deps, instant switching, RTL support

import { I18nManager } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import en from './locales/en';
import es from './locales/es';
import fr from './locales/fr';
import ar from './locales/ar';
import pt from './locales/pt';
import hi from './locales/hi';
import zh from './locales/zh';
import ta from './locales/ta';
import pl from './locales/pl';

// ── Language registry ─────────────────────────────────────────
export interface Language {
  code:    string;
  name:    string;          // native name
  nameEn:  string;          // english name
  flag:    string;          // emoji flag
  rtl:     boolean;
  locale:  string;          // for date-fns
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English',    nameEn: 'English',    flag: '🇬🇧', rtl: false, locale: 'en-US' },
  { code: 'es', name: 'Español',    nameEn: 'Spanish',    flag: '🇪🇸', rtl: false, locale: 'es' },
  { code: 'fr', name: 'Français',   nameEn: 'French',     flag: '🇫🇷', rtl: false, locale: 'fr' },
  { code: 'ar', name: 'العربية',    nameEn: 'Arabic',     flag: '🇸🇦', rtl: true,  locale: 'ar' },
  { code: 'pt', name: 'Português',  nameEn: 'Portuguese', flag: '🇧🇷', rtl: false, locale: 'pt' },
  { code: 'hi', name: 'हिन्दी',    nameEn: 'Hindi',      flag: '🇮🇳', rtl: false, locale: 'hi' },
  { code: 'zh', name: '中文',       nameEn: 'Chinese',    flag: '🇨🇳', rtl: false, locale: 'zh-CN' },
  { code: 'ta', name: 'தமிழ்',     nameEn: 'Tamil',      flag: '🇮🇳', rtl: false, locale: 'ta' },
  { code: 'pl', name: 'Polski',     nameEn: 'Polish',     flag: '🇵🇱', rtl: false, locale: 'pl' },
];

const TRANSLATIONS: Record<string, any> = { en, es, fr, ar, pt, hi, zh, ta, pl };

const STORAGE_KEY = 'appointly_language';

// ── Deep get helper ───────────────────────────────────────────
function deepGet(obj: any, path: string): string | undefined {
  return path.split('.').reduce((acc, key) => acc?.[key], obj);
}

// ── Interpolate {{variable}} placeholders ─────────────────────
function interpolate(str: string, vars?: Record<string, string | number>): string {
  if (!vars) return str;
  return str.replace(/\{\{(\w+)\}\}/g, (_, key) => String(vars[key] ?? `{{${key}}}`));
}

// ── i18n Store ────────────────────────────────────────────────
interface I18nState {
  language:  Language;
  isRTL:     boolean;
  t:         (key: string, vars?: Record<string, string | number>) => string;
  setLanguage: (code: string) => Promise<void>;
  loadSavedLanguage: () => Promise<void>;
}

export const useI18n = create<I18nState>((set, get) => ({
  language: LANGUAGES[0], // default English
  isRTL:    false,

  t: (key: string, vars?: Record<string, string | number>) => {
    const { language } = get();
    const translations = TRANSLATIONS[language.code] || TRANSLATIONS['en'];
    const value = deepGet(translations, key);
    if (!value) {
      // Fallback to English
      const fallback = deepGet(TRANSLATIONS['en'], key);
      if (!fallback) {
        console.warn(`[i18n] Missing key: ${key}`);
        return key;
      }
      return interpolate(fallback, vars);
    }
    return interpolate(value, vars);
  },

  setLanguage: async (code: string) => {
    const lang = LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
    
    // Apply RTL
    if (lang.rtl !== I18nManager.isRTL) {
      I18nManager.allowRTL(lang.rtl);
      I18nManager.forceRTL(lang.rtl);
    }

    await SecureStore.setItemAsync(STORAGE_KEY, code);
    set({ language: lang, isRTL: lang.rtl });
  },

  loadSavedLanguage: async () => {
    try {
      const saved = await SecureStore.getItemAsync(STORAGE_KEY);
      if (saved) {
        const lang = LANGUAGES.find((l) => l.code === saved) || LANGUAGES[0];
        I18nManager.allowRTL(lang.rtl);
        set({ language: lang, isRTL: lang.rtl });
      }
    } catch {
      // Use default
    }
  },
}));

// ── Convenience hook (shorter API) ────────────────────────────
export function useTranslation() {
  const { t, language, isRTL, setLanguage } = useI18n();
  return { t, language, isRTL, setLanguage };
}

export default useTranslation;
