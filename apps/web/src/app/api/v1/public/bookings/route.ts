import {
  ApiError,
  idempotencyKeySchema,
  publicBookingResponseSchema,
  publicBookingSchema,
} from '@appointly/shared';

import { requestLocale } from '@/lib/i18n/server';
import { createPublicBooking } from '@/server/public-booking';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/public/bookings — a verified visitor requests a time with one staff member (pending, D-02).
 * Requires an `Idempotency-Key` header; a retry with the same key and request returns the same booking.
 */
export const POST = withApi({
  auth: 'public',
  cors: true,
  body: publicBookingSchema,
  response: publicBookingResponseSchema,
  status: 201,
  handler: async ({ body, req }) => {
    const key = idempotencyKeySchema.safeParse(req.headers.get('idempotency-key'));
    if (!key.success) throw new ApiError('VALIDATION', 'Idempotency-Key header is required');
    return createPublicBooking(body, key.data, requestLocale(req));
  },
});

export const OPTIONS = corsPreflight;
