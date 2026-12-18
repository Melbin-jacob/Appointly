import { uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { markNotificationRead } from '@/server/queries/notifications';
import { mustUser, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** POST /api/v1/notifications/:id/read — mark one of your notifications read. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, user, params }) => {
    await markNotificationRead(db, mustUser(user).id, params.id);
    return null;
  },
});
