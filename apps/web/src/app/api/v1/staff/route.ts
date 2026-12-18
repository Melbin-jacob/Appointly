import { createStaffSchema, staffListResponseSchema, staffResponseSchema } from '@appointly/shared';

import { getStaff, listStaff, redactForViewer } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/staff — owner sees everyone (incl. removed); staff see active colleagues (no contact details). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: staffListResponseSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    const items = await listStaff(db, m.businessId, { includeInactive: m.role === 'owner' });
    return { items: items.map((s) => redactForViewer(s, m)) };
  },
});

/** POST /api/v1/staff — list a staff member without a login; default week copied from business hours. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: createStaffSchema,
  response: staffResponseSchema,
  status: 201,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const { data, error } = await db.rpc('create_staff', {
      p_business_id: businessId,
      p_display_name: body.displayName,
      ...(body.role ? { p_role_title: body.role } : {}),
      ...(body.color ? { p_color: body.color } : {}),
    });
    if (error) throw error;
    return { staff: await getStaff(db, businessId, data.id) };
  },
});
