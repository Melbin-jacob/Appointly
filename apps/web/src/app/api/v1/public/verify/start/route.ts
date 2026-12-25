import { verifyStartSchema } from '@appointly/shared';
import { z } from 'zod';

import { requestLocale } from '@/lib/i18n/server';
import { startVerification } from '@/server/public-booking';
import { RATE_LIMITS } from '@/server/rate-limit';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/verify/start — Turnstile, then email a 6-digit code (D-14; 10-min TTL, 5/hour). */
export const POST = withApi({
  auth: 'public',
  rateLimit: RATE_LIMITS.verifyStart,
  cors: true,
  body: verifyStartSchema,
  response: z.null(),
  status: 204,
  handler: async ({ body, req }) => {
    await startVerification(body, req.headers, requestLocale(req));
    return null;
  },
});

export const OPTIONS = corsPreflight;
