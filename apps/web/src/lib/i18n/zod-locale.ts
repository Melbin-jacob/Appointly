import type { Locale } from '@appointly/shared';

/**
 * Zod's built-in messages ("Too small…") per locale, loaded on demand so a page ships only its own language
 * (Zod already speaks English). The shared schemas' own messages translate via copy.
 */
const LOADERS = {
  fr: () => import('zod/v4/locales/fr.js'),
  es: () => import('zod/v4/locales/es.js'),
  pt: () => import('zod/v4/locales/pt.js'),
  pl: () => import('zod/v4/locales/pl.js'),
  ar: () => import('zod/v4/locales/ar.js'),
  hi: () => import('zod/v4/locales/hi.js'),
  ta: () => import('zod/v4/locales/ta.js'),
  zh: () => import('zod/v4/locales/zh-CN.js'),
} satisfies Record<Exclude<Locale, 'en'>, () => Promise<unknown>>;

export async function zodLocale(locale: Exclude<Locale, 'en'>) {
  return (await LOADERS[locale]()).default();
}
