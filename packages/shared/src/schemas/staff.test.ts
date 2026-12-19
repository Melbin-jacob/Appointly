import { describe, expect, it } from 'vitest';

import { staffFormSchema, toStaffUpdate, updateStaffSchema } from './staff';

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
