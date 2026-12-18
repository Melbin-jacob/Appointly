import { blockClientSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { blockClient, unblockClient } from '@/server/queries/clients';
import { mustMember, mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** POST /api/v1/clients/:id/block — owner. Blocked clients cannot book online (public booking checks this). */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  body: blockClientSchema,
  response: z.null(),
  status: 204,
  handler: async ({ db, user, membership, params: { id }, body }) => {
    await blockClient(db, mustMember(membership).businessId, mustUser(user).id, id, body.reason ?? null);
    return null;
  },
});

/** DELETE /api/v1/clients/:id/block — owner unblocks. */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  response: z.null(),
  status: 204,
  handler: async ({ db, membership, params: { id } }) => {
    await unblockClient(db, mustMember(membership).businessId, id);
    return null;
  },
});
