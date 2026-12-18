import 'server-only';

import { toBusiness } from '@appointly/db';
import { type Business, type Membership } from '@appointly/shared';
import { cache } from 'react';

import { listMemberships } from './auth';
import { createCookieClient } from './supabase';

export interface SessionContext {
  userId: string;
  email: string | null;
  memberships: Membership[];
  active: Membership | null;
  business: Business | null;
}

/**
 * For Server Components: the signed-in user's memberships and active business (null when signed out).
 * Memoised per request, so a layout and its page share one lookup.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const db = await createCookieClient();
  const { data } = await db.auth.getClaims();
  const sub = data?.claims.sub;
  if (typeof sub !== 'string') return null;
  const memberships = await listMemberships(db);
  const active = memberships[0] ?? null;
  let business: Business | null = null;
  if (active) {
    const res = await db.from('businesses').select('*').eq('id', active.businessId).single();
    if (res.error) throw res.error;
    business = toBusiness(res.data);
  }
  const email = typeof data?.claims.email === 'string' ? data.claims.email : null;
  return { userId: sub, email, memberships, active, business };
});
