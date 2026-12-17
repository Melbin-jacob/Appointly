import { describe, expect, it } from 'vitest';

import { registerBusinessSchema, signUpSchema } from './auth';

describe('registerBusinessSchema', () => {
  const base = {
    businessName: "Mike's Luxury",
    username: 'mikes-luxury',
    address: '1 King St W, Toronto',
    timezone: 'America/Toronto',
  };

  it('accepts a valid payload and normalises username', () => {
    const r = registerBusinessSchema.parse({ ...base, username: '  Mikes-Luxury ' });
    expect(r.username).toBe('mikes-luxury');
  });

  it.each(['ab', 'has space', '-lead', 'trail-', 'double--dash', 'emoji✂'])(
    'rejects username %s',
    (username) => {
      expect(registerBusinessSchema.safeParse({ ...base, username }).success).toBe(false);
    },
  );

  it('rejects unknown time zones', () => {
    expect(registerBusinessSchema.safeParse({ ...base, timezone: 'Nowhere/Land' }).success).toBe(false);
  });

  it('strips unknown keys (no business_id / owner injection)', () => {
    const r = registerBusinessSchema.parse({ ...base, ownerId: 'x', subscriptionStatus: 'active' });
    expect(r).not.toHaveProperty('ownerId');
    expect(r).not.toHaveProperty('subscriptionStatus');
  });
});

describe('signUpSchema', () => {
  it('requires a reasonable password', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'short1' }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'onlyletters' }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: 'A@B.co', password: 'longer-pass-1' }).data?.email).toBe('a@b.co');
  });
});
