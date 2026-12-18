import {
  createTimeOffSchema,
  timeOffListResponseSchema,
  timeOffResponseSchema,
  uuidSchema,
} from '@appointly/shared';
import { z } from 'zod';

import { getStaff } from '@/server/queries/staff';
import { addTimeOff, listTimeOff } from '@/server/staff-handlers';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** GET /api/v1/staff/:id/time-off — upcoming time off (any member). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params,
  response: timeOffListResponseSchema,
  handler: async ({ db, membership, params: { id } }) => {
    await getStaff(db, mustMember(membership).businessId, id);
    return { items: await listTimeOff(db, id) };
  },
});

/** POST /api/v1/staff/:id/time-off — owner books time off for a staff member. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  body: createTimeOffSchema,
  response: timeOffResponseSchema,
  status: 201,
  handler: async ({ db, membership, params: { id }, body }) => ({
    item: await addTimeOff(db, mustMember(membership), id, body),
  }),
});
