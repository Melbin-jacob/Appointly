import { publicCancelResponseSchema, publicCancelSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { cancelBooking } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/bookings/:id/cancel — cancel from the manage link (late if inside the notice). */
export const POST = withApi({
  auth: 'public',
  cors: true,
  params: z.object({ id: uuidSchema }),
  body: publicCancelSchema,
  response: publicCancelResponseSchema,
  handler: async ({ params, body }) => cancelBooking(params.id, body.token, body.reason),
});

export const OPTIONS = corsPreflight;
