import { updateWaitlistSchema, uuidSchema, waitlistEntryResponseSchema } from '@appointly/shared';
import { z } from 'zod';

import { setWaitlistStatus } from '@/server/queries/waitlist';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** PATCH /api/v1/waitlist/:id — owner: mark contacted (`notified`), booked, or removed (`expired`). */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema }),
  body: updateWaitlistSchema,
  response: waitlistEntryResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => ({
    entry: await setWaitlistStatus(db, mustMember(membership).businessId, id, body.status),
  }),
});
