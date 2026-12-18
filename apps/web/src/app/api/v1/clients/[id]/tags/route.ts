import { clientTagsResponseSchema, setClientTagsSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { setClientTags } from '@/server/queries/clients';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** PUT /api/v1/clients/:id/tags — owner replaces the tag set (trimmed, de-duplicated, ≤ 20). */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema }),
  body: setClientTagsSchema,
  response: clientTagsResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => ({
    tags: await setClientTags(db, mustMember(membership).businessId, id, body.tags),
  }),
});
