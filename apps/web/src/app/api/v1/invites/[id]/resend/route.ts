import { createInviteResponseSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { resendInvite } from '@/server/queries/invites';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/invites/:id/resend — owner: new link + fresh expiry, emailed again; the old link stops working. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema }),
  response: createInviteResponseSchema,
  handler: async ({ db, membership, params: { id } }) =>
    resendInvite(db, mustMember(membership).businessId, id),
});
