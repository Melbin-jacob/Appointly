import { createdIdSchema, publicWaitlistSchema } from '@appointly/shared';

import { requestLocale } from '@/lib/i18n/server';
import { joinWaitlist } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/waitlist — a verified visitor asks to hear about openings. */
export const POST = withApi({
  auth: 'public',
  cors: true,
  body: publicWaitlistSchema,
  response: createdIdSchema,
  status: 201,
  handler: async ({ body, req }) => ({ id: await joinWaitlist(body, requestLocale(req)) }),
});

export const OPTIONS = corsPreflight;
