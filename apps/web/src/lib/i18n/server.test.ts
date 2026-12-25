import { describe, expect, it } from 'vitest';

import { requestLocale } from './server';

const req = (h: Record<string, string>) => ({ headers: new Headers(h) });

describe('requestLocale', () => {
  it('prefers the saved choice, then the browser, then English', () => {
    expect(requestLocale(req({ cookie: 'a=1; locale=fr; b=2', 'accept-language': 'en' }))).toBe('fr');
    expect(requestLocale(req({ 'accept-language': 'fr-CA,fr;q=0.9,en;q=0.8' }))).toBe('fr');
    expect(requestLocale(req({ cookie: 'locale=xx', 'accept-language': 'de' }))).toBe('en');
    expect(requestLocale(req({}))).toBe('en');
  });
});
