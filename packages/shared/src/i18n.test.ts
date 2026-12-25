import { describe, expect, it } from 'vitest';

import { AVAILABLE_LOCALES, dirFor, intlLocale, LOCALES, matchLocale, resolveLocale } from './i18n';

describe('locales', () => {
  it('matches Accept-Language by quality, then order, on the primary subtag', () => {
    expect(matchLocale('fr-CA,fr;q=0.9,en;q=0.8', LOCALES)).toBe('fr');
    expect(matchLocale('de-DE,de;q=0.9,es;q=0.5,pt;q=0.7', LOCALES)).toBe('pt');
    expect(matchLocale('zh-Hant-TW', LOCALES)).toBe('zh');
    expect(matchLocale('de, it', LOCALES)).toBe('en');
    expect(matchLocale('fr;q=0, ar', LOCALES)).toBe('ar');
    expect(matchLocale('', LOCALES)).toBe('en');
    expect(matchLocale(null, LOCALES)).toBe('en');
  });

  it('a saved choice beats the browser; an unknown cookie is ignored', () => {
    expect(resolveLocale('pl', 'fr', LOCALES)).toBe('pl');
    expect(resolveLocale('xx', 'fr', LOCALES)).toBe('fr');
    expect(resolveLocale(undefined, undefined, LOCALES)).toBe('en');
  });

  it('only offers locales with a shipped translation', () => {
    expect(matchLocale('pl, fr;q=0.5')).toBe(AVAILABLE_LOCALES.includes('pl') ? 'pl' : 'fr');
    expect(resolveLocale('xx', 'fr-CA')).toBe('fr');
  });

  it('Arabic is right-to-left with Latin digits; every locale formats', () => {
    expect(dirFor('ar')).toBe('rtl');
    expect(LOCALES.filter((l) => dirFor(l) === 'rtl')).toEqual(['ar']);
    expect(new Intl.NumberFormat(intlLocale('ar')).format(45)).toBe('45');
    for (const l of LOCALES) expect(() => new Intl.DateTimeFormat(intlLocale(l)).format(0)).not.toThrow();
  });
});
