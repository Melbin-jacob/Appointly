import { availabilityResponseSchema, memberAvailabilityQuerySchema } from '@appointly/shared';

import { memberAvailability } from '@/server/member-availability';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/availability?serviceId&staffId?&date&ignoreId? — free start times for the caller's business
 * (owner: any staff; staff: their own). `ignoreId` frees the edited booking's own time.
 */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: memberAvailabilityQuerySchema,
  response: availabilityResponseSchema,
  handler: async ({ db, membership, query }) => memberAvailability(db, mustMember(membership), query),
});
