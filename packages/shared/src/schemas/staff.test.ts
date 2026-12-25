import { describe, expect, it } from 'vitest';

import {
  acceptInviteSchema,
  DEFAULT_JOIN_WEEKDAYS,
  joinFormSchema,
  myProfileFormSchema,
  staffFormSchema,
  timeOffFormSchema,
  toAcceptInvite,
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

describe('join form', () => {
  const token = 'a'.repeat(43);
  it('maps to a valid accept body: blank role → null, days sorted Monday first', () => {
    const v = joinFormSchema.parse({
      displayName: ' Sam N. ',
      role: '  ',
      weekdays: [...DEFAULT_JOIN_WEEKDAYS].reverse(),
    });
    const body = toAcceptInvite(token, v);
    expect(body.profile).toEqual({ displayName: 'Sam N.', role: null });
    expect(body.hours.map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(acceptInviteSchema.safeParse(body).success).toBe(true);
  });
  it('defaults to Monday–Friday 9–5', () => {
    expect(DEFAULT_JOIN_WEEKDAYS.filter((d) => d.isWorking).map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4]);
    expect(DEFAULT_JOIN_WEEKDAYS.every((d) => d.startMin === 540 && d.endMin === 1020)).toBe(true);
  });
  it('rejects a blank name and a day that ends before it starts', () => {
    const r = joinFormSchema.safeParse({
      displayName: ' ',
      role: '',
      weekdays: DEFAULT_JOIN_WEEKDAYS.map((d) => (d.weekday === 2 ? { ...d, endMin: 480 } : d)),
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.')).sort()).toEqual(['displayName', 'weekdays.2.endMin']);
  });
});
