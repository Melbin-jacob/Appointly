import { intlLocale, type Locale } from '@appointly/shared';

const dateCache = new Map<string, Intl.DateTimeFormat>();
const numberCache = new Map<string, Intl.NumberFormat>();

/** A cached `Intl.DateTimeFormat` for the app locale (formatters are costly to build; options are static). */
export function dateFmt(locale: Locale, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = dateCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(intlLocale(locale), options);
    dateCache.set(key, fmt);
  }
  return fmt;
}

/** A cached `Intl.NumberFormat` for the app locale. */
export function numberFmt(locale: Locale, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = numberCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(intlLocale(locale), options);
    numberCache.set(key, fmt);
  }
  return fmt;
}
