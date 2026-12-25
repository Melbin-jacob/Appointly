import { DEFAULT_LOCALE, type Locale } from '../i18n';
import { ar } from './ar';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { hi } from './hi';
import { pl } from './pl';
import type { Plural } from './plural';
import { pt } from './pt';
import { ta } from './ta';
import { validationCopy, type ValidationKey } from './validation';
import { zh } from './zh';

/** Widens the English literals to the shape a translation must fill (plural entries stay plural). */
type Widen<T> = T extends string
  ? string
  : T extends { readonly other: string }
    ? Plural
    : T extends readonly string[]
      ? { readonly [K in keyof T]: string }
      : { readonly [K in keyof T]: Widen<T[K]> };

/** The full copy for one locale: what `getCopy` returns and what components read. */
export type Copy = Widen<Omit<typeof en, 'locale'>> & { readonly locale: Locale };

/**
 * What a translation file provides: every string (TypeScript checks nothing is missing) except the legal
 * documents themselves, which stay in English until the legal review (D-19).
 */
export type Messages = Omit<Copy, 'legal'> & { readonly legal: Omit<Copy['legal'], 'pages'> };

const TRANSLATIONS: Partial<Record<Locale, Messages>> = { fr, es, pt, pl, ar, hi, ta, zh };

const cache = new Map<Locale, Copy>();

/** Copy for `locale`; English for a locale without a translation yet. Same object for repeated calls. */
export function getCopy(locale: Locale = DEFAULT_LOCALE): Copy {
  const hit = cache.get(locale);
  if (hit) return hit;
  const messages = TRANSLATIONS[locale];
  const copy: Copy = messages ? { ...messages, legal: { ...messages.legal, pages: en.legal.pages } } : en;
  cache.set(locale, copy);
  return copy;
}

export function hasTranslation(locale: Locale): boolean {
  return locale === 'en' || locale in TRANSLATIONS;
}

/** A schema's English validation message in the copy's language (unknown messages pass through). */
export function translateValidation(copy: Messages, message: string | undefined): string | undefined {
  if (message === undefined) return undefined;
  const key = (Object.keys(validationCopy) as ValidationKey[]).find((k) => validationCopy[k] === message);
  return key ? copy.validation[key] : message;
}

/**
 * Rewrites every `message` in a form-errors tree (react-hook-form's nested fields, arrays and `root`) into the
 * copy's language, in place. Skips `ref` (a DOM element or native view).
 */
export function translateFormErrors(node: unknown, copy: Messages, seen = new Set<object>()): void {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  const record = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (key === 'ref') continue;
    if (key === 'message' && typeof value === 'string') record[key] = translateValidation(copy, value);
    else translateFormErrors(value, copy, seen);
  }
}
