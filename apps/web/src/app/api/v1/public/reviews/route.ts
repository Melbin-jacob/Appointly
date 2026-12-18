import { createdIdSchema, publicReviewSchema } from '@appointly/shared';

import { submitReview } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/reviews — review a completed booking from its manage link (one per booking). */
export const POST = withApi({
  auth: 'public',
  cors: true,
  body: publicReviewSchema,
  response: createdIdSchema,
  status: 201,
  handler: async ({ body }) => ({ id: await submitReview(body) }),
});

export const OPTIONS = corsPreflight;
