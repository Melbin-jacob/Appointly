import { describe, expect, it } from 'vitest';

import {
  businessProfileFormSchema,
  type CancellationPolicy,
  cancellationPolicySchema,
  policyFormSchema,
  specialDayFormSchema,
  specialDaySchema,
  toBusinessUpdate,
  toCancellationPolicy,
  toSpecialDay,
  updateBusinessSchema,
} from './business';

describe('businessProfileFormSchema / toBusinessUpdate', () => {
  const base = {
    name: " Mike's Luxury ",
    address: '12 King St W, Toronto',
    phone: '',
    description: '',
    googleMapsLink: '',
    showPricingTab: false,
    pricingInfo: '',
    timezone: 'America/Toronto',
  };
  it('maps blanks to null and passes the PATCH schema', () => {
    const patch = toBusinessUpdate(businessProfileFormSchema.parse(base));
    expect(patch).toMatchObject({
      name: "Mike's Luxury",
      phone: null,
      googleMapsLink: null,
      pricingInfo: null,
    });
    expect(updateBusinessSchema.safeParse(patch).success).toBe(true);
  });
  it('rejects a non-https maps link and an unknown time zone', () => {
    expect(
      businessProfileFormSchema.safeParse({ ...base, googleMapsLink: 'http://maps.example' }).success,
    ).toBe(false);
    expect(businessProfileFormSchema.safeParse({ ...base, timezone: 'Mars/Olympus' }).success).toBe(false);
  });
});

describe('specialDayFormSchema / toSpecialDay', () => {
  it('drops times on a closed day', () => {
    const v = specialDayFormSchema.parse({
      day: '2027-01-01',
      isClosed: true,
      openMin: NaN,
      closeMin: NaN,
      note: '',
    });
    const day = toSpecialDay(v);
    expect(day).toEqual({ day: '2027-01-01', isClosed: true, openMin: null, closeMin: null, note: null });
    expect(specialDaySchema.safeParse(day).success).toBe(true);
  });
  it('keeps custom hours and refuses open after close', () => {
    const ok = { day: '2027-12-24', isClosed: false, openMin: 600, closeMin: 900, note: 'Christmas Eve' };
    expect(toSpecialDay(specialDayFormSchema.parse(ok))).toMatchObject({ openMin: 600, closeMin: 900 });
    expect(specialDayFormSchema.safeParse({ ...ok, openMin: 900, closeMin: 600 }).success).toBe(false);
    expect(specialDayFormSchema.safeParse({ ...ok, openMin: NaN }).success).toBe(false);
  });
});

describe('policyFormSchema / toCancellationPolicy', () => {
  const current: CancellationPolicy = {
    hoursNotice: 24,
    feeType: 'none',
    feeAmount: null,
    depositRequired: true,
    depositAmount: 10,
    depositType: 'fixed',
    policyText: null,
  };
  it('keeps deposit settings and clears the fee for "none"', () => {
    const v = policyFormSchema.parse({ hoursNotice: 12, feeType: 'none', feeAmount: '20', policyText: '' });
    const out = toCancellationPolicy(v, current);
    expect(out).toEqual({ ...current, hoursNotice: 12, feeAmount: null });
    expect(cancellationPolicySchema.safeParse(out).success).toBe(true);
  });
  it('needs an amount for a fee and caps percentages at 100', () => {
    expect(
      policyFormSchema.safeParse({ hoursNotice: 24, feeType: 'fixed', feeAmount: '', policyText: '' })
        .success,
    ).toBe(false);
    expect(
      policyFormSchema.safeParse({ hoursNotice: 24, feeType: 'percentage', feeAmount: '150', policyText: '' })
        .success,
    ).toBe(false);
    const v = policyFormSchema.parse({
      hoursNotice: 48,
      feeType: 'percentage',
      feeAmount: '50',
      policyText: 'Be kind',
    });
    expect(toCancellationPolicy(v, current)).toMatchObject({
      feeType: 'percentage',
      feeAmount: 50,
      policyText: 'Be kind',
    });
  });
});
