import { uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { removeTimeOff } from '@/server/staff-handlers';
import { withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** DELETE /api/v1/staff/:id/time-off/:timeOffId — owner. */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ id: uuidSchema, timeOffId: uuidSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, params: { id, timeOffId } }) => {
    await removeTimeOff(db, id, timeOffId);
    return null;
  },
});
