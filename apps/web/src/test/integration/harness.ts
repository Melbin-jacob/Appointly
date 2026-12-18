import type { Database } from '@appointly/db';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { inject, vi } from 'vitest';

/**
 * Integration harness: real users (Auth admin API, test-only secret key), real access tokens, real route
 * handlers. The app code under test sees the bearer token + publishable key; the secret key is configured only
 * for the code paths allowed to use it (invite lookup/accept).
 */
const cfg = inject('supabase');
process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL = cfg.url;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = cfg.publishableKey;
process.env.SUPABASE_SECRET_KEY = cfg.secretKey;
process.env.INVITE_TOKEN_PEPPER = 'integration-test-pepper-0123456789abcdef';
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));
// Outside Next there is no request scope for `cookies()`: behave like a request that carries no cookies.
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ getAll: () => [], set: () => undefined }),
}));

const opts = { auth: { persistSession: false, autoRefreshToken: false } } as const;
/** Test fixtures only — bypasses RLS. Never used by the code under test. */
export const admin: SupabaseClient<Database> = createClient<Database>(cfg.url, cfg.secretKey, opts);

export interface TestUser {
  id: string;
  email: string;
  token: string;
}

let n = 0;
export async function createUser(prefix = 'user'): Promise<TestUser> {
  n += 1;
  const email = `${prefix}-${Date.now().toString(36)}-${n}-${Math.random().toString(36).slice(2, 7)}@example.com`;
  const password = 'integration-pass-1';
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const anon = createClient<Database>(cfg.url, cfg.publishableKey, opts);
  const signedIn = await anon.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  return { id: created.data.user.id, email, token: signedIn.data.session.access_token };
}

type Handler = (req: NextRequest, ctx?: { params?: Promise<Record<string, string>> }) => Promise<Response>;

export interface CallOptions {
  as?: TestUser | null;
  body?: unknown;
  params?: Record<string, string>;
  businessId?: string;
  headers?: Record<string, string>;
}

export interface CallResult<T = unknown> {
  status: number;
  body: T;
}

/** Invoke a route handler exactly as Next would. */
export async function call<T = unknown>(
  handler: Handler,
  method: string,
  path: string,
  o: CallOptions = {},
): Promise<CallResult<T>> {
  // A fresh client IP per call keeps suites clear of the per-IP rate limits; pass `headers` to pin one.
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-forwarded-for': `10.${String(Math.floor(Math.random() * 250))}.${String(Math.floor(Math.random() * 250))}.${String(Math.floor(Math.random() * 250))}`,
  };
  if (o.as) headers.authorization = `Bearer ${o.as.token}`;
  if (o.businessId) headers['x-business-id'] = o.businessId;
  Object.assign(headers, o.headers);
  const req = new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }),
  });
  const res = await handler(req, o.params ? { params: Promise.resolve(o.params) } : undefined);
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}

export interface Shop {
  owner: TestUser;
  businessId: string;
  slug: string;
}

/** A confirmed owner with a freshly registered business (through the real endpoint). */
export async function createShop(): Promise<Shop> {
  const { POST } = await import('@/app/api/v1/auth/register-business/route');
  const owner = await createUser('owner');
  const slug = `it-${Math.random().toString(36).slice(2, 10)}`;
  const res = await call<{ business: { id: string } }>(POST, 'POST', '/api/v1/auth/register-business', {
    as: owner,
    body: {
      businessName: 'Integration Cuts',
      username: slug,
      address: '1 Test St',
      timezone: 'America/Toronto',
    },
  });
  if (res.status !== 201) throw new Error(`register-business failed: ${JSON.stringify(res.body)}`);
  return { owner, businessId: res.body.business.id, slug };
}

/** A staff member with a login, linked to the shop (fixture: real linking happens via invites). */
export async function addStaff(
  shop: Shop,
  displayName = 'Devon K.',
): Promise<{ user: TestUser; staffId: string }> {
  const user = await createUser('staff');
  const { data, error } = await admin
    .from('staff')
    .insert({
      business_id: shop.businessId,
      user_id: user.id,
      display_name: displayName,
      joined_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error) throw error;
  return { user, staffId: data.id };
}

/** A listed staff member without a login. */
export async function addListedStaff(shop: Shop, displayName: string): Promise<string> {
  const { data, error } = await admin
    .from('staff')
    .insert({ business_id: shop.businessId, display_name: displayName })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}
