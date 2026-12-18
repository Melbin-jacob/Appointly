import { availabilityQuerySchema, availabilityResponseSchema, usernameSchema } from '@appointly/shared';
import { z } from 'zod';

import { computeAvailability, loadAvailabilityInputs } from '@/server/public-availability';
import { corsPreflight, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/public/businesses/:slug/availability?serviceId&staffId?&date — free start times for a
 * business-local date (packages/availability). Without staffId, slots of every eligible staff member are
 * merged (one per start). Anonymous.
 */
export const GET = withApi({
  auth: 'public',
  cors: true,
  params: z.object({ slug: usernameSchema }),
  query: availabilityQuerySchema,
  response: availabilityResponseSchema,
  handler: async ({ db, params: { slug }, query }) => {
    const inputs = await loadAvailabilityInputs(db, slug, query.serviceId, query.date, query.staffId);
    return computeAvailability(inputs, query.date);
  },
});

export const OPTIONS = corsPreflight;
