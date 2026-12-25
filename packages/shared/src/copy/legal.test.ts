import { describe, expect, it } from 'vitest';

import { siteValues } from '../site-values';
import { format } from '.';
import { legalCopy } from './legal';
import { marketingCopy } from './marketing';

/** Every string in a copy tree. */
function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (v && typeof v === 'object') return Object.values(v).flatMap(strings);
  return [];
}

// Filled per use by the page itself (dates, counts, computed prices, link text).
const PAGE_KEYS = ['date', 'email', 'year', 'perDay', 'price', 'n', 'terms', 'privacy'];

describe('marketing and legal copy', () => {
  it('leaves no placeholder unfilled', () => {
    const extra = Object.fromEntries(PAGE_KEYS.map((k) => [k, 'x']));
    for (const s of strings([legalCopy, marketingCopy])) {
      expect(format(s, { ...siteValues(), ...extra })).not.toMatch(/\{\w+\}/);
    }
  });

  it('names the product and company only through placeholders (brand.ts is the single source)', () => {
    const v = siteValues();
    for (const s of strings([legalCopy, marketingCopy])) {
      expect(s).not.toContain(String(v.product));
      expect(s).not.toContain('@');
    }
  });

  it('gives every legal section a unique anchor', () => {
    for (const page of Object.values(legalCopy.pages)) {
      const ids = page.sections.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(id).toMatch(/^[a-z-]+$/);
    }
  });

  it('states the decided trial terms (D-17: no card)', () => {
    expect(format(marketingCopy.landing.trialNote, siteValues())).toBe(
      '14-day free trial · No credit card needed',
    );
  });
});
