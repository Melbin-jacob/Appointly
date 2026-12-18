import { fromUpdateStaff } from '@appointly/db';
import { staffResponseSchema, updateMyStaffSchema } from '@appointly/shared';

import { assertOwnImage, getStaff, myStaffId } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/staff/me — the caller's own staff profile. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: staffResponseSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    return { staff: await getStaff(db, m.businessId, myStaffId(m)) };
  },
});

/** PATCH /api/v1/staff/me — own profile only (column grants + RLS self policy); no permission/ids. */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  body: updateMyStaffSchema,
  response: staffResponseSchema,
  handler: async ({ db, membership, body }) => {
    const m = mustMember(membership);
    const staffId = myStaffId(m);
    assertOwnImage(body.photoUrl, 'staff-photos', `${m.businessId}/${staffId}`);
    const { error } = await db.from('staff').update(fromUpdateStaff(body)).eq('id', staffId);
    if (error) throw error;
    return { staff: await getStaff(db, m.businessId, staffId) };
  },
});
