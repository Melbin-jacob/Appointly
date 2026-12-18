import { uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { revokeInvite } from '@/server/queries/invites';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** DELETE /api/v1/invites/:id — owner revokes a pending invite; the link stops working. */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, membership, params: { id } }) => {
    await revokeInvite(db, mustMember(membership).businessId, id);
    return null;
  },
});
