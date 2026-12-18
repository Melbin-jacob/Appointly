import { staffHoursSchema } from '@appointly/shared';

import { myStaffId } from '@/server/queries/staff';
import { readStaffHours, writeStaffHours } from '@/server/staff-handlers';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/staff/me/hours */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: staffHoursSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    return readStaffHours(db, m, myStaffId(m));
  },
});

/** PUT /api/v1/staff/me/hours — staff own their availability (PRD §2.2). */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  body: staffHoursSchema,
  response: staffHoursSchema,
  handler: async ({ db, membership, body }) => {
    const m = mustMember(membership);
    return writeStaffHours(db, m, myStaffId(m), body);
  },
});
