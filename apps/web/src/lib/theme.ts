/**
 * Theme preference (UI-only, per device): `system` follows the OS via `prefers-color-scheme`; `light`/`dark`
 * set `data-theme` on <html>, which the token CSS honours (PRD §5.1). public/theme-init.js applies the saved
 * value before first paint.
 */
export const THEME_PREFS = ['system', 'light', 'dark'] as const;
export type ThemePref = (typeof THEME_PREFS)[number];
export const THEME_STORAGE_KEY = 'theme';

interface ThemeEnv {
  root: { setAttribute(name: string, value: string): void; removeAttribute(name: string): void };
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
}

function browserStorage(): ThemeEnv['storage'] {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function browserEnv(): ThemeEnv {
  return { root: document.documentElement, storage: browserStorage() };
}

export function readThemePref(env: ThemeEnv = browserEnv()): ThemePref {
  try {
    const v = env.storage?.getItem(THEME_STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export function applyThemePref(pref: ThemePref, env: ThemeEnv = browserEnv()): void {
  if (pref === 'system') env.root.removeAttribute('data-theme');
  else env.root.setAttribute('data-theme', pref);
  try {
    if (pref === 'system') env.storage?.removeItem(THEME_STORAGE_KEY);
    else env.storage?.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // Storage blocked (private mode): the choice still applies for this page.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(THEME_EVENT));
}

const THEME_EVENT = 'app:themechange';

/** For `useSyncExternalStore`: changes from this tab (both toggles) and from other tabs. */
export function subscribeThemePref(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
