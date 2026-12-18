import 'server-only';

import { toMembership } from '@appointly/db';
import { ApiError, type MemberRole, type Membership } from '@appointly/shared';

import { serverEnv } from './env';
import { createBearerClient, createCookieClient, type Db } from './supabase';

export interface AuthUser {
  id: string;
  email: string | null;
}

export interface RequestAuth {
  user: AuthUser | null;
  /** Supabase client acting as the caller (RLS applies); anonymous when `user` is null. */
  db: Db;
}

/** `Authorization: Bearer <jwt>` → token; anything else → null (fall back to the cookie session). */
export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const m = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(header.trim());
  return m?.[1] ?? null;
}

/**
 * Resolve the caller. Identity comes only from a verified JWT (`getClaims` checks the signature against the
 * project's JWKS — D-05), never from the request body.
 */
export async function authenticate(req: Request): Promise<RequestAuth> {
  const token = bearerToken(req.headers.get('authorization'));
  const db = token ? createBearerClient(token) : await createCookieClient();
  const { data, error } = token ? await db.auth.getClaims(token) : await db.auth.getClaims();
  if (error || !data) return { user: null, db };
  const sub = data.claims.sub;
  if (typeof sub !== 'string' || data.claims.role !== 'authenticated') return { user: null, db };
  const email = typeof data.claims.email === 'string' ? data.claims.email.toLowerCase() : null;
  return { user: { id: sub, email }, db };
}

export async function listMemberships(db: Db): Promise<Membership[]> {
  const { data, error } = await db.rpc('my_memberships');
  if (error) throw error;
  return data.map(toMembership);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Pick the active membership: `X-Business-Id` if sent (must be one of the caller's memberships — D-01),
 * otherwise the only membership. Returns null when the caller has none or must choose.
 */
export function pickMembership(memberships: Membership[], headerValue: string | null): Membership | null {
  if (headerValue) {
    if (!UUID.test(headerValue)) throw new ApiError('VALIDATION', 'Invalid X-Business-Id header');
    const m = memberships.find((x) => x.businessId === headerValue.toLowerCase());
    if (!m) throw new ApiError('FORBIDDEN');
    return m;
  }
  return memberships.length === 1 ? (memberships[0] ?? null) : null;
}

/** Route-level role check; RLS remains the security boundary underneath. */
export function requireRole(membership: Membership | null, ...roles: MemberRole[]): Membership {
  if (!membership) throw new ApiError('FORBIDDEN', 'No business selected');
  if (!roles.includes(membership.role)) throw new ApiError('FORBIDDEN');
  return membership;
}

/** Platform admins: listed in PLATFORM_ADMIN_EMAILS *and* confirmed (sign-in requires confirmation). */
export function isPlatformAdmin(user: AuthUser | null, emailConfirmed: boolean): boolean {
  if (!user?.email || !emailConfirmed) return false;
  return serverEnv().PLATFORM_ADMIN_EMAILS.includes(user.email);
}

/** Whether the caller's email is confirmed — asks the Auth server (authoritative; not in JWT claims). */
export async function emailConfirmed(db: Db, req: Request): Promise<boolean> {
  const token = bearerToken(req.headers.get('authorization'));
  const { data, error } = token ? await db.auth.getUser(token) : await db.auth.getUser();
  if (error) return false;
  return Boolean(data.user.email_confirmed_at);
}
