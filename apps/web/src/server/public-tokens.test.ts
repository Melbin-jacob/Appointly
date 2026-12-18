import { beforeAll, describe, expect, it } from 'vitest';

beforeAll(() => {
  process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  process.env.INVITE_TOKEN_PEPPER = 'unit-test-pepper-0123456789abcdef0123';
});

const t = await import('./public-tokens');
const { manageTokenSchema } = await import('@appointly/shared');

describe('public tokens', () => {
  it('codes are 6 digits and hashed per email', () => {
    const code = t.generateEmailCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(t.hashEmailCode('A@b.dev', code)).toBe(t.hashEmailCode(' a@B.DEV', code));
    expect(t.hashEmailCode('a@b.dev', code)).not.toBe(t.hashEmailCode('c@b.dev', code));
    expect(t.hashEmailCode('a@b.dev', code)).toHaveLength(64);
  });

  it('verification tokens round-trip, expire and resist tampering', () => {
    const now = Date.now();
    const token = t.signVerificationToken({ email: 'Ana@Example.com', businessId: 'b1' }, now);
    expect(t.readVerificationToken(token, now)).toEqual({ email: 'ana@example.com', businessId: 'b1' });
    expect(t.readVerificationToken(token, now + 31 * 60_000)).toBeNull();

    const [v, payload, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ e: 'eve@x.dev', b: 'b1', x: now + 60_000 })).toString(
      'base64url',
    );
    expect(t.readVerificationToken(`${v}.${forged}.${sig}`, now)).toBeNull();
    expect(t.readVerificationToken(`${v}.${payload}.${sig}x`, now)).toBeNull();
    expect(t.readVerificationToken('garbage', now)).toBeNull();
  });

  it('manage tokens are stable per booking, valid links, and stored only as a hash', () => {
    const id = '0e4c5d6a-1111-4000-8000-000000000001';
    const token = t.manageTokenFor(id);
    expect(token).toBe(t.manageTokenFor(id));
    expect(manageTokenSchema.safeParse(token).success).toBe(true);
    expect(t.hashManageToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(t.manageTokenFor('0e4c5d6a-1111-4000-8000-000000000002')).not.toBe(token);
  });
});
