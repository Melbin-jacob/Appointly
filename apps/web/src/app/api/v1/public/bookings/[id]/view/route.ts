import { bookingSummarySchema, bookingViewSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { viewBooking } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/public/bookings/:id/view — the manage link's booking summary (token in the body). */
export const POST = withApi({
  auth: 'public',
  cors: true,
  params: z.object({ id: uuidSchema }),
  body: bookingViewSchema,
  response: bookingSummarySchema,
  handler: async ({ params, body }) => viewBooking(params.id, body.token),
});

export const OPTIONS = corsPreflight;
