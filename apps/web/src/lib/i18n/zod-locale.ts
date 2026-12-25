import type { Locale } from '@appointly/shared';
import { z } from 'zod';

/** Zod's built-in messages ("Too small…") per locale; the shared schemas' own messages translate via copy. */
export function zodLocale(locale: Locale) {
  switch (locale) {
    case 'fr':
      return z.locales.fr();
    case 'es':
      return z.locales.es();
    case 'pt':
      return z.locales.pt();
    case 'pl':
      return z.locales.pl();
    case 'ar':
      return z.locales.ar();
    case 'hi':
      return z.locales.hi();
    case 'ta':
      return z.locales.ta();
    case 'zh':
      return z.locales.zhCN();
    case 'en':
      return z.locales.en();
  }
}
