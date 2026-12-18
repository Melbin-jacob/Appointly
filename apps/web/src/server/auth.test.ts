import { ApiError, type Membership } from '@appointly/shared';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/server/supabase', () => ({}));
vi.mock('@/server/env', () => ({ serverEnv: () => ({ PLATFORM_ADMIN_EMAILS: ['admin@test.dev'] }) }));

const { bearerToken, isPlatformAdmin, pickMembership, requireRole } = await import('./auth');

const A: Membership = {
  businessId: '6f1c1b8e-4b4a-4d8e-9a43-0b6f3d0a2b11',
  businessName: 'A',
  slug: 'a',
  role: 'owner',
  staffId: null,
};
const B: Membership = {
  businessId: '7f1c1b8e-4b4a-4d8e-9a43-0b6f3d0a2b11',
  businessName: 'B',
  slug: 'b',
  role: 'staff',
  staffId: '9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a',
};

describe('bearerToken', () => {
  it('extracts a JWT-shaped bearer token only', () => {
    expect(bearerToken('Bearer aaa.bbb.ccc')).toBe('aaa.bbb.ccc');
    expect(bearerToken('bearer aaa.bbb.ccc')).toBeNull();
    expect(bearerToken('Bearer not-a-jwt')).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});

describe('pickMembership (D-01)', () => {
  it('uses the only membership when no header is sent', () => {
    expect(pickMembership([A], null)).toBe(A);
  });
  it('requires a choice when there are several', () => {
    expect(pickMembership([A, B], null)).toBeNull();
    expect(pickMembership([A, B], B.businessId.toUpperCase())).toBe(B);
  });
  it('forbids businesses the caller is not a member of', () => {
    expect(() => pickMembership([A], B.businessId)).toThrow(ApiError);
  });
});

describe('requireRole', () => {
  it('enforces roles', () => {
    expect(requireRole(A, 'owner')).toBe(A);
    expect(() => requireRole(B, 'owner')).toThrow(/FORBIDDEN/);
    expect(() => requireRole(null, 'owner', 'staff')).toThrow(ApiError);
  });
});

describe('isPlatformAdmin', () => {
  it('needs both the allow-list and a confirmed email', () => {
    expect(isPlatformAdmin({ id: 'x', email: 'admin@test.dev' }, true)).toBe(true);
    expect(isPlatformAdmin({ id: 'x', email: 'admin@test.dev' }, false)).toBe(false);
    expect(isPlatformAdmin({ id: 'x', email: 'someone@test.dev' }, true)).toBe(false);
  });
});
