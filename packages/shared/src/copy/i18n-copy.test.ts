import { describe, expect, it } from 'vitest';

import { AVAILABLE_LOCALES, intlLocale, LOCALES } from '../i18n';
import { en } from './en';
import { errorCopy, format } from './index';
import { getCopy, hasTranslation, translateFormErrors, translateValidation } from './messages';
import { plural } from './plural';
import { validationCopy } from './validation';

/** Every leaf string with its path (plural forms get `path.form`). */
function leaves(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  }
  return [];
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
/** The English string a translated leaf corresponds to (any plural form maps to English `other`). */
function englishFor(path: string): string | undefined {
  const map = new Map(leaves(en));
  return map.get(path) ?? map.get(path.replace(/\.(zero|one|two|few|many)$/, '.other'));
}

describe('plurals', () => {
  it('pick the CLDR category per language', () => {
    const msg = { one: '{n} visit', other: '{n} visits' };
    expect(plural('en', msg, 1)).toBe('1 visit');
    expect(plural('en', msg, 0)).toBe('0 visits');
    expect(plural('fr', { one: '{n} visite', other: '{n} visites' }, 0)).toBe('0 visite');
    const pl = { one: '{n} wizyta', few: '{n} wizyty', many: '{n} wizyt', other: '{n} wizyty' };
    expect([1, 2, 5, 22, 25].map((n) => plural('pl', pl, n))).toEqual([
      '1 wizyta',
      '2 wizyty',
      '5 wizyt',
      '22 wizyty',
      '25 wizyt',
    ]);
    // A missing category falls back to `other`.
    expect(plural('ar', { other: '{n} زيارات' }, 2)).toBe('2 زيارات');
  });
});

describe('translations', () => {
  it('every available locale has its copy; unavailable ones fall back to English', () => {
    for (const l of AVAILABLE_LOCALES) expect(hasTranslation(l), l).toBe(true);
    for (const l of LOCALES.filter((x) => !AVAILABLE_LOCALES.includes(x))) {
      expect(getCopy(l)).toBe(en);
    }
  });

  for (const locale of AVAILABLE_LOCALES.filter((l) => l !== 'en')) {
    it(`${locale}: same placeholders as English in every string, nothing empty or left in English`, () => {
      const copy = getCopy(locale);
      expect(copy.locale).toBe(locale);
      const bad: string[] = [];
      let same = 0;
      let total = 0;
      for (const [path, text] of leaves(copy)) {
        if (path.startsWith('legal.pages') || path === 'locale') continue;
        const source = englishFor(path);
        if (source === undefined) {
          bad.push(`${path}: not in English`);
          continue;
        }
        if (text.trim() === '') bad.push(`${path}: empty`);
        if (placeholders(text).join() !== placeholders(source).join()) {
          bad.push(
            `${path}: {${placeholders(text).join(',')}} vs English {${placeholders(source).join(',')}}`,
          );
        }
        total++;
        if (text === source) same++;
      }
      expect(bad).toEqual([]);
      // Identical strings are fine for a few (emoji, "{n} min", brand-free labels) but not for most.
      expect(same / total).toBeLessThan(0.1);
      // The legal documents stay in English until the legal review (D-19).
      expect(copy.legal.pages).toBe(en.legal.pages);
    });

    it(`${locale}: every counted phrase has each plural form the language uses for whole numbers`, () => {
      const rules = new Intl.PluralRules(intlLocale(locale));
      const needed = new Set(Array.from({ length: 201 }, (_, n) => rules.select(n)));
      const missing: string[] = [];
      const walk = (value: unknown, path: string): void => {
        if (!value || typeof value !== 'object') return;
        if ('other' in value && typeof value.other === 'string') {
          for (const form of needed) if (!(form in value)) missing.push(`${path}.${form}`);
          return;
        }
        for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k);
      };
      walk(getCopy(locale), '');
      expect(missing).toEqual([]);
    });
  }

  it('validation messages and error codes follow the locale', () => {
    const fr = getCopy('fr');
    expect(translateValidation(fr, validationCopy.chooseStars)).toBe(fr.validation.chooseStars);
    expect(translateValidation(fr, 'Something Zod said')).toBe('Something Zod said');
    expect(errorCopy('SLOT_TAKEN', fr)).toBe(fr.errors.SLOT_TAKEN);
    expect(errorCopy('SLOT_TAKEN')).toBe(en.errors.SLOT_TAKEN);
    expect(format(fr.book.codeSent, { email: 'a@b.c' })).toContain('a@b.c');
  });
});

describe('translateFormErrors', () => {
  it('rewrites nested field, array and root messages in place, and leaves refs and unknown text alone', () => {
    const fr = getCopy('fr');
    const ref = { message: validationCopy.checkDates };
    const errors = {
      dateTo: { type: 'custom', message: validationCopy.checkDates, ref },
      hours: [undefined, { open: { message: validationCopy.setHoursOrClosed } }],
      root: { message: 'Something only the server said' },
    };
    translateFormErrors(errors, fr);
    expect(errors.dateTo.message).toBe(fr.validation.checkDates);
    expect(errors.hours[1]?.open.message).toBe(fr.validation.setHoursOrClosed);
    expect(errors.root.message).toBe('Something only the server said');
    expect(ref.message).toBe(validationCopy.checkDates);
  });
});
