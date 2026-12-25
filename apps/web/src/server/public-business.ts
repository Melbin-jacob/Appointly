import 'server-only';

import { toPublicBusiness } from '@appointly/db';
import { type PublicBusiness, usernameSchema } from '@appointly/shared';
import { cache } from 'react';

import { fromDbError } from './errors';
import { createCookieClient } from './supabase';

/**
 * The booking page's business (same `public_business` RPC as GET /public/businesses/:slug), for Server
 * Components. Null for an unknown or malformed slug; other failures throw.
 */
export const loadPublicBusiness = cache(async (slug: string): Promise<PublicBusiness | null> => {
  if (!usernameSchema.safeParse(slug).success) return null;
  const db = await createCookieClient();
  const { data, error } = await db.rpc('public_business', { p_slug: slug });
  if (error) {
    const e = fromDbError(error);
    if (e.code === 'BUSINESS_NOT_FOUND') return null;
    throw e;
  }
  return toPublicBusiness(data);
});
