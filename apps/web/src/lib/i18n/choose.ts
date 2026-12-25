import { isLocale, type Locale, LOCALE_COOKIE } from '@appointly/shared';

import { supabaseBrowser } from '@/lib/supabase-browser';

/** One year; the choice is a preference, not a session. */
const MAX_AGE = 60 * 60 * 24 * 365;

/** Remember the language in this browser (read by the server on every request, D-19). */
export function setLocaleCookie(locale: Locale): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
}

/**
 * Switch language: cookie for this browser, plus the account (auth user metadata) when signed in, so other devices
 * and the emails we send this person follow it. Then reload so server and client render in the new language.
 */
export async function chooseLocale(locale: Locale): Promise<void> {
  setLocaleCookie(locale);
  try {
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.auth.updateUser({ data: { locale } });
  } catch {
    // Saving on the account is best effort; the cookie already applies here.
  }
  window.location.reload();
}

/**
 * At sign-in: an account's saved language wins (a new device picks it up); an account without one adopts the
 * language of this page, so the emails we send follow it.
 */
export async function syncAccountLocale(
  metadata: Record<string, unknown> | undefined,
  current: Locale,
): Promise<void> {
  const saved = metadata?.['locale'];
  if (isLocale(saved)) {
    setLocaleCookie(saved);
    return;
  }
  try {
    await supabaseBrowser().auth.updateUser({ data: { locale: current } });
  } catch {
    // Best effort.
  }
}
