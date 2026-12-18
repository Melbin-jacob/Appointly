import { staffHoursSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { readStaffHours, writeStaffHours } from '@/server/staff-handlers';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** GET /api/v1/staff/:id/hours — any member (schedules are shared within the business). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params,
  response: staffHoursSchema,
  handler: async ({ db, membership, params: { id } }) => readStaffHours(db, mustMember(membership), id),
});

/** PUT /api/v1/staff/:id/hours — owner sets a staff member's week. */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  body: staffHoursSchema,
  response: staffHoursSchema,
  handler: async ({ db, membership, params: { id }, body }) =>
    writeStaffHours(db, mustMember(membership), id, body),
});
