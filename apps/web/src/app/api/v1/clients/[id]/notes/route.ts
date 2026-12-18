import { addClientNoteSchema, clientNoteResponseSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { addClientNote } from '@/server/queries/clients';
import { mustMember, mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/clients/:id/notes — owner, or staff who have served the client. Written as the caller. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  body: addClientNoteSchema,
  response: clientNoteResponseSchema,
  status: 201,
  handler: async ({ db, user, membership, params: { id }, body }) => ({
    note: await addClientNote(db, mustMember(membership), mustUser(user).id, id, body.note),
  }),
});
