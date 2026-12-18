import { createTimeOffSchema, timeOffListResponseSchema, timeOffResponseSchema } from '@appointly/shared';

import { myStaffId } from '@/server/queries/staff';
import { addTimeOff, listTimeOff } from '@/server/staff-handlers';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/staff/me/time-off — the caller's upcoming time off. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: timeOffListResponseSchema,
  handler: async ({ db, membership }) => ({
    items: await listTimeOff(db, myStaffId(mustMember(membership))),
  }),
});

/** POST /api/v1/staff/me/time-off */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  body: createTimeOffSchema,
  response: timeOffResponseSchema,
  status: 201,
  handler: async ({ db, membership, body }) => {
    const m = mustMember(membership);
    return { item: await addTimeOff(db, m, myStaffId(m), body) };
  },
});
