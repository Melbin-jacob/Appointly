import { toPublicBusiness } from '@appointly/db';
import { publicBusinessSchema, usernameSchema } from '@appointly/shared';
import { z } from 'zod';

import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/public/businesses/:slug — the booking page: profile, active services and staff (no contact
 * details), hours (special days for the next 120 days) and the cancellation policy. Anonymous.
 */
export const GET = withApi({
  auth: 'public',
  cors: true,
  params: z.object({ slug: usernameSchema }),
  response: publicBusinessSchema,
  handler: async ({ db, params: { slug } }) => {
    const { data, error } = await db.rpc('public_business', { p_slug: slug });
    if (error) throw error;
    return toPublicBusiness(data);
  },
});

export const OPTIONS = corsPreflight;
