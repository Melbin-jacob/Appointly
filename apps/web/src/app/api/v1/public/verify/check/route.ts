import { verifyCheckResponseSchema, verifyCheckSchema } from '@appointly/shared';

import { checkVerification } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/verify/check — trade the emailed code for a 30-min verification token. */
export const POST = withApi({
  auth: 'public',
  cors: true,
  body: verifyCheckSchema,
  response: verifyCheckResponseSchema,
  handler: async ({ body }) => ({ verificationToken: await checkVerification(body) }),
});

export const OPTIONS = corsPreflight;
