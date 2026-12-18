import { verifyCheckResponseSchema, verifyCheckSchema } from '@appointly/shared';

import { checkVerification } from '@/server/public-booking';
import { RATE_LIMITS } from '@/server/rate-limit';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/verify/check — trade the emailed code for a 30-min verification token. */
export const POST = withApi({
  auth: 'public',
  rateLimit: RATE_LIMITS.auth,
  cors: true,
  body: verifyCheckSchema,
  response: verifyCheckResponseSchema,
  handler: async ({ body }) => ({ verificationToken: await checkVerification(body) }),
});

export const OPTIONS = corsPreflight;
