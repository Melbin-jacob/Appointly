import { uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { myStaffId } from '@/server/queries/staff';
import { removeTimeOff } from '@/server/staff-handlers';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** DELETE /api/v1/staff/me/time-off/:id */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, membership, params: { id } }) => {
    await removeTimeOff(db, myStaffId(mustMember(membership)), id);
    return null;
  },
});
