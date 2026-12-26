import { toBusiness } from '@appointly/db';
import { registerBusinessResponseSchema, registerBusinessSchema } from '@appointly/shared';

import { track } from '@/server/analytics';
import { RATE_LIMITS } from '@/server/rate-limit';
import { withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/auth/register-business — creates the caller's business (trialing, default hours Mon–Sat 9–18,
 * 30-min slots, default cancellation policy). Atomic in SQL (`public.register_business`), runs as the caller.
 */
export const POST = withApi({
  auth: 'user',
  rateLimit: RATE_LIMITS.auth,
  body: registerBusinessSchema,
  response: registerBusinessResponseSchema,
  status: 201,
  maxBodyBytes: 4 * 1024,
  handler: async ({ db, body }) => {
    const { data, error } = await db.rpc('register_business', {
      p_name: body.businessName,
      p_slug: body.username,
      p_address: body.address,
      p_phone: body.phone ?? '', // SQL maps '' to null (generated types make RPC args non-null)
      p_timezone: body.timezone,
    });
    if (error) throw error;
    track('signup', data.id);
    return { business: toBusiness(data) };
  },
});
