import { staffServicesSchema } from '@appointly/shared';

import { getStaff, myStaffId } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** PUT /api/v1/staff/me/services — the services the caller performs (exactly this set). */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  body: staffServicesSchema,
  response: staffServicesSchema,
  handler: async ({ db, membership, body }) => {
    const m = mustMember(membership);
    const staffId = myStaffId(m);
    const { error } = await db.rpc('set_staff_services', {
      p_staff_id: staffId,
      p_service_ids: body.serviceIds,
    });
    if (error) throw error;
    return { serviceIds: (await getStaff(db, m.businessId, staffId)).serviceIds };
  },
});
