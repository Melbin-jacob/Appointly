import { waitlistPageSchema, waitlistQuerySchema } from '@appointly/shared';

import { listWaitlist } from '@/server/queries/waitlist';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/waitlist?view=open|closed — owner: customers waiting for an opening. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner'],
  query: waitlistQuerySchema,
  response: waitlistPageSchema,
  handler: async ({ db, membership, query }) => ({
    items: await listWaitlist(db, mustMember(membership).businessId, query),
  }),
});
