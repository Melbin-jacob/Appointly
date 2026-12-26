import { fromServiceInput } from '@appointly/db';
import { createServiceSchema, serviceResponseSchema, servicesResponseSchema } from '@appointly/shared';

import { track } from '@/server/analytics';
import { getService, listServices } from '@/server/queries/business';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/services — owner sees inactive services too; staff see the active menu. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: servicesResponseSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    return { items: await listServices(db, m.businessId, { includeInactive: m.role === 'owner' }) };
  },
});

/** POST /api/v1/services — create a service (and, for `selected`, who performs it) atomically. */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: createServiceSchema,
  response: serviceResponseSchema,
  status: 201,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const { staffIds, ...fields } = body;
    const { data, error } = await db.rpc('save_service', {
      p_business_id: businessId,
      p_service: fromServiceInput(fields),
      ...(staffIds === undefined ? {} : { p_staff_ids: staffIds }),
    });
    if (error) throw error;
    track('first_service', businessId);
    return { service: await getService(db, businessId, data.id) };
  },
});
