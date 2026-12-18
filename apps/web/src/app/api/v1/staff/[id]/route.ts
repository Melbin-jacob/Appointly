import { fromUpdateStaff } from '@appointly/db';
import { staffResponseSchema, updateStaffSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { assertOwnImage, getStaff } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** PATCH /api/v1/staff/:id — owner edits profile and permission level (owner_update_staff RPC). */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  body: updateStaffSchema,
  response: staffResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    assertOwnImage(body.photoUrl, 'staff-photos', `${businessId}/${id}`);
    const patch = {
      ...fromUpdateStaff(body),
      ...(body.permissionLevel === undefined ? {} : { permission_level: body.permissionLevel }),
    };
    const { error } = await db.rpc('owner_update_staff', { p_staff_id: id, p_patch: patch });
    if (error) throw error;
    return { staff: await getStaff(db, businessId, id) };
  },
});

/** DELETE /api/v1/staff/:id — deactivate and unlink the login; history is kept. */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  response: z.null(),
  status: 204,
  handler: async ({ db, params: { id } }) => {
    const { error } = await db.rpc('deactivate_staff', { p_staff_id: id });
    if (error) throw error;
    return null;
  },
});
