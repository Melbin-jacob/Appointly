/**
 * Locales (D-11, D-19): the same nine on web and mobile. Arabic is right-to-left. The user's choice is kept in
 * the `locale` cookie (and on their account); without one, the browser's languages decide.
 */
export const LOCALES = ['en', 'fr', 'es', 'pt', 'pl', 'ar', 'hi', 'ta', 'zh'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
/**
 * Locales with a translation shipped and offered in the picker (D-19: all nine since stage 2). Kept separate from
 * `LOCALES` so a new language can land in code before it is offered (a test checks each one has its copy).
 */
export const AVAILABLE_LOCALES: readonly Locale[] = LOCALES;
export const LOCALE_COOKIE = 'locale';

/** Each language in its own name, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  pl: 'Polski',
  ar: 'العربية',
  hi: 'हिन्दी',
  ta: 'தமிழ்',
  zh: '中文',
};

const RTL: readonly Locale[] = ['ar'];

/**
 * BCP 47 tags for `Intl` formatting. Canadian English and French (the home market); Arabic with Latin digits so
 * times, prices and codes read the same everywhere in the app.
 */
const INTL: Record<Locale, string> = {
  en: 'en-CA',
  fr: 'fr-CA',
  es: 'es',
  pt: 'pt-BR',
  pl: 'pl-PL',
  ar: 'ar-u-nu-latn',
  hi: 'hi-IN',
  ta: 'ta-IN',
  zh: 'zh-CN',
};

/** One of the offered locales (`available`, by default those with a shipped translation). */
export function isLocale(value: unknown, available: readonly Locale[] = AVAILABLE_LOCALES): value is Locale {
  return typeof value === 'string' && (available as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): 'ltr' | 'rtl' {
  return RTL.includes(locale) ? 'rtl' : 'ltr';
}

export function intlLocale(locale: Locale): string {
  return INTL[locale];
}

/**
 * Best available match for an `Accept-Language` header (`fr-CA,fr;q=0.9,en;q=0.8`): highest quality first, matched on the
 * primary language subtag. Falls back to English.
 */
export function matchLocale(
  acceptLanguage: string | null | undefined,
  available: readonly Locale[] = AVAILABLE_LOCALES,
): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);
      return {
        lang: tag.trim().toLowerCase().split('-')[0] ?? '',
        q: q === undefined ? 1 : Number(q),
        index,
      };
    })
    .filter((r) => r.lang && r.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return ranked.map((r) => r.lang).find((l): l is Locale => isLocale(l, available)) ?? DEFAULT_LOCALE;
}

/** Cookie value, then the browser's languages. */
export function resolveLocale(
  cookie: string | null | undefined,
  acceptLanguage: string | null | undefined,
  available: readonly Locale[] = AVAILABLE_LOCALES,
): Locale {
  return isLocale(cookie, available) ? cookie : matchLocale(acceptLanguage, available);
}
