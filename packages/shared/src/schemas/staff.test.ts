import { describe, expect, it } from 'vitest';

import {
  myProfileFormSchema,
  staffFormSchema,
  timeOffFormSchema,
  toCreateTimeOff,
  toMyStaffUpdate,
  toStaffUpdate,
  updateMyStaffSchema,
  updateStaffSchema,
} from './staff';

const base = { displayName: ' Devon K. ', role: '', email: '', phone: '', bio: '  ', color: '#B8862B' };

describe('staffFormSchema / toStaffUpdate', () => {
  it('maps blank optional fields to null and passes the PATCH schema', () => {
    const v = staffFormSchema.parse(base);
    const patch = toStaffUpdate(v);
    expect(patch).toEqual({
      displayName: 'Devon K.',
      role: null,
      email: null,
      phone: null,
      bio: null,
      color: '#B8862B',
    });
    expect(updateStaffSchema.safeParse(patch).success).toBe(true);
  });

  it('keeps filled fields and normalises email', () => {
    const v = staffFormSchema.parse({ ...base, role: 'Senior Barber', email: 'Devon@Example.COM' });
    expect(toStaffUpdate(v)).toMatchObject({ role: 'Senior Barber', email: 'devon@example.com' });
  });

  it('rejects an invalid email, a blank name and a bad colour', () => {
    expect(staffFormSchema.safeParse({ ...base, email: 'nope' }).success).toBe(false);
    expect(staffFormSchema.safeParse({ ...base, displayName: '  ' }).success).toBe(false);
    expect(staffFormSchema.safeParse({ ...base, color: 'red' }).success).toBe(false);
  });
});

describe('myProfileFormSchema / toMyStaffUpdate', () => {
  it('has no colour and passes the strict /staff/me schema', () => {
    const v = myProfileFormSchema.parse({
      displayName: 'Devon K.',
      role: '',
      email: '',
      phone: '',
      bio: 'Fades',
    });
    const patch = toMyStaffUpdate(v);
    expect(patch).toEqual({ displayName: 'Devon K.', role: null, email: null, phone: null, bio: 'Fades' });
    expect(updateMyStaffSchema.safeParse(patch).success).toBe(true);
  });
});

describe('timeOffFormSchema / toCreateTimeOff', () => {
  it('makes an empty "To" a single day and a blank reason null', () => {
    const v = timeOffFormSchema.parse({ fromDay: '2027-02-03', toDay: '', reason: ' ' });
    expect(toCreateTimeOff(v)).toEqual({ fromDay: '2027-02-03', toDay: '2027-02-03', reason: null });
  });
  it('refuses an end before the start', () => {
    const r = timeOffFormSchema.safeParse({ fromDay: '2027-02-03', toDay: '2027-02-01', reason: '' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['toDay']);
  });
});
