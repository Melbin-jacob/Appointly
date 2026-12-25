import { dirFor, isLocale, type Locale, resolveLocale } from '@appointly/shared';
import { type Messages, translateFormErrors } from '@appointly/shared/copy';
import type { FieldValues, Resolver } from 'react-hook-form';
import { I18nManager } from 'react-native';
import { z } from 'zod';

/** SecureStore key for the language chosen in the app (D-19). */
export const LOCALE_STORE_KEY = 'locale';

/**
 * The device's language as a BCP 47 tag (`fr-CA`), read through Hermes' `Intl`.
 * shortcut: only the device's first language, not its whole preference list; add expo-localization if a
 * fallback to the second language is ever wanted.
 */
export function deviceLocaleTag(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || null;
  } catch {
    return null;
  }
}

/** The choice saved on this device, else the device language, else English. */
export function initialLocale(saved: string | null | undefined, deviceTag: string | null): Locale {
  return resolveLocale(saved, deviceTag);
}

/**
 * At sign-in, the same rule as the web: an account's saved language wins (a new device picks it up); an account
 * without one adopts this device's language, so the emails we send follow it.
 */
export function accountLocale(
  metadata: Record<string, unknown> | undefined,
  current: Locale,
): { use: Locale } | { save: Locale } {
  const saved = metadata?.['locale'];
  return isLocale(saved) ? { use: saved } : { save: current };
}

const ZOD: Record<Locale, () => Parameters<typeof z.config>[0]> = {
  en: z.locales.en,
  fr: z.locales.fr,
  es: z.locales.es,
  pt: z.locales.pt,
  pl: z.locales.pl,
  ar: z.locales.ar,
  hi: z.locales.hi,
  ta: z.locales.ta,
  zh: z.locales.zhCN,
};

/**
 * Switches Zod's built-in messages and the layout direction. React Native applies a direction change on the next
 * launch only; returns whether this launch still shows the other direction.
 */
export function applyLocale(locale: Locale): { restartForDirection: boolean } {
  z.config(ZOD[locale]());
  const rtl = dirFor(locale) === 'rtl';
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
  return { restartForDirection: I18nManager.isRTL !== rtl };
}

/** Wraps a form resolver so the shared schemas' messages show in the active language (same as the web). */
export function localized<F extends FieldValues, C, O extends FieldValues>(
  resolver: Resolver<F, C, O>,
  t: Messages,
): Resolver<F, C, O> {
  return async (values, context, options) => {
    const result = await resolver(values, context, options);
    translateFormErrors(result.errors, t);
    return result;
  };
}
