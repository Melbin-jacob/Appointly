import { describe, expect, it } from 'vitest';

import { serverEnvSchema } from './env';
import { formatPrice, monthlyPrice, PRICING } from './pricing';

describe('pricing (D-12)', () => {
  it('is $30 for the business plus $15 per listed team member', () => {
    expect(PRICING.examples.map(monthlyPrice)).toEqual([30, 45, 75]);
  });
  it('clamps odd calculator input', () => {
    expect(monthlyPrice(-2)).toBe(30);
    expect(monthlyPrice(2.7)).toBe(60);
    expect(monthlyPrice(Number.NaN)).toBe(30);
    expect(monthlyPrice(10_000)).toBe(30 + PRICING.maxStaff * 15);
  });
  it('formats whole Canadian dollars', () => {
    expect(formatPrice(45)).toBe('$45');
  });
  it('advertises the same trial the server grants', () => {
    expect(serverEnvSchema.shape.TRIAL_DAYS.parse(undefined)).toBe(PRICING.trialDays);
  });
});
