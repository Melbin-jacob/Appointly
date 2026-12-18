import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { authedClaims, BIZ_ID, businessRow, fakeDb, USER_ID } from '@/test/fake-db';

let db = fakeDb();
vi.mock('@/server/supabase', () => ({
  createCookieClient: () => Promise.resolve(db),
  createBearerClient: () => db,
}));
vi.mock('@/server/env', () => ({
  serverEnv: () => ({ PLATFORM_ADMIN_EMAILS: ['mike@test.dev'] }),
}));
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

const { GET: me } = await import('@/app/api/v1/me/route');
const { POST: register } = await import('@/app/api/v1/auth/register-business/route');

function req(method: string, path: string, init: { body?: unknown; headers?: Record<string, string> } = {}) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...init.headers },
    ...(init.body === undefined
      ? {}
      : { body: typeof init.body === 'string' ? init.body : JSON.stringify(init.body) }),
  });
}

const validBody = {
  businessName: "Mike's Luxury",
  username: 'mikes-luxury',
  address: '1 King St W',
  timezone: 'America/Toronto',
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('withApi', () => {
  it('rejects anonymous callers with 401 in the error shape and a request id', async () => {
    db = fakeDb({ claims: null });
    const res = await me(req('GET', '/api/v1/me'));
    expect(res.status).toBe(401);
    const body = (await res.json()) as { error: { code: string; requestId: string } };
    expect(body.error.code).toBe('UNAUTHENTICATED');
    expect(res.headers.get('x-request-id')).toBe(body.error.requestId);
  });

  it('rejects tokens whose role is not authenticated', async () => {
    db = fakeDb({ claims: { sub: USER_ID, role: 'anon' } });
    expect((await me(req('GET', '/api/v1/me'))).status).toBe(401);
  });

  it('returns 400 VALIDATION with field details', async () => {
    db = fakeDb({ claims: authedClaims });
    const res = await register(
      req('POST', '/api/v1/auth/register-business', { body: { ...validBody, username: 'x' } }),
    );
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; details: { path: string }[] } };
    expect(body.error.code).toBe('VALIDATION');
    expect(body.error.details.map((d) => d.path)).toContain('username');
  });

  it('returns 400 for malformed JSON and 413 for oversized bodies', async () => {
    db = fakeDb({ claims: authedClaims });
    expect((await register(req('POST', '/api/v1/auth/register-business', { body: '{nope' }))).status).toBe(
      400,
    );
    const big = { ...validBody, address: 'x'.repeat(5000) };
    expect((await register(req('POST', '/api/v1/auth/register-business', { body: big }))).status).toBe(413);
  });

  it('maps RPC business errors (P0001) to their codes', async () => {
    db = fakeDb({
      claims: authedClaims,
      rpc: { register_business: { data: null, error: { code: 'P0001', message: 'USERNAME_TAKEN' } } },
    });
    const res = await register(req('POST', '/api/v1/auth/register-business', { body: validBody }));
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('USERNAME_TAKEN');
  });

  it('never leaks unexpected database errors', async () => {
    db = fakeDb({
      claims: authedClaims,
      rpc: {
        register_business: {
          data: null,
          error: { code: '42P01', message: 'relation "secret_table" does not exist' },
        },
      },
    });
    const res = await register(req('POST', '/api/v1/auth/register-business', { body: validBody }));
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('secret_table');
    expect(text).toContain('INTERNAL');
  });
});

describe('POST /auth/register-business', () => {
  it('creates the business as the caller and returns the DTO (201)', async () => {
    db = fakeDb({ claims: authedClaims, rpc: { register_business: { data: businessRow, error: null } } });
    const res = await register(
      req('POST', '/api/v1/auth/register-business', {
        body: { ...validBody, ownerId: 'evil', subscriptionStatus: 'active' },
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { business: Record<string, unknown> };
    expect(body.business.slug).toBe('mikes-luxury');
    expect(body.business).not.toHaveProperty('stripeCustomerId');
    expect(db.rpc).toHaveBeenCalledWith('register_business', {
      p_name: "Mike's Luxury",
      p_slug: 'mikes-luxury',
      p_address: '1 King St W',
      p_phone: null,
      p_timezone: 'America/Toronto',
    });
  });

  it('surfaces EMAIL_NOT_CONFIRMED as 403', async () => {
    db = fakeDb({
      claims: authedClaims,
      rpc: { register_business: { data: null, error: { code: 'P0001', message: 'EMAIL_NOT_CONFIRMED' } } },
    });
    expect((await register(req('POST', '/api/v1/auth/register-business', { body: validBody }))).status).toBe(
      403,
    );
  });
});

describe('GET /me', () => {
  const membership = {
    business_id: BIZ_ID,
    business_name: "Mike's Luxury",
    slug: 'mikes-luxury',
    role: 'owner',
    staff_id: null,
  };

  it('returns memberships and the active business', async () => {
    db = fakeDb({
      claims: authedClaims,
      emailConfirmedAt: '2026-12-17T00:00:00Z',
      rpc: { my_memberships: { data: [membership], error: null } },
      businessRow,
    });
    const res = await me(req('GET', '/api/v1/me'));
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown> & { activeBusiness: { id: string } };
    expect(body).toMatchObject({
      userId: USER_ID,
      email: 'mike@test.dev',
      emailConfirmed: true,
      isPlatformAdmin: true,
    });
    expect(body.activeBusiness.id).toBe(BIZ_ID);
  });

  it('handles users without a business', async () => {
    db = fakeDb({
      claims: { ...authedClaims, email: 'other@test.dev' },
      emailConfirmedAt: null,
      rpc: { my_memberships: { data: [], error: null } },
    });
    const body = (await (await me(req('GET', '/api/v1/me'))).json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      memberships: [],
      activeBusiness: null,
      isPlatformAdmin: false,
      emailConfirmed: false,
    });
  });

  it('refuses an X-Business-Id the caller does not belong to', async () => {
    db = fakeDb({ claims: authedClaims, rpc: { my_memberships: { data: [membership], error: null } } });
    const res = await me(
      req('GET', '/api/v1/me', { headers: { 'x-business-id': 'bbbbbbbb-1111-4000-8000-000000000001' } }),
    );
    expect(res.status).toBe(403);
  });

  it('rejects a malformed X-Business-Id', async () => {
    db = fakeDb({ claims: authedClaims, rpc: { my_memberships: { data: [membership], error: null } } });
    expect((await me(req('GET', '/api/v1/me', { headers: { 'x-business-id': "1' or 1=1" } }))).status).toBe(
      400,
    );
  });
});
