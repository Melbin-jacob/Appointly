import { clientDetailResponseSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { getClient } from '@/server/queries/clients';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/clients/:id — reliability, tags, notes and history the caller may see. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  response: clientDetailResponseSchema,
  handler: async ({ db, membership, params: { id } }) => ({
    client: await getClient(db, mustMember(membership), id),
  }),
});
