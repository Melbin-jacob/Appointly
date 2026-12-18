import { fromServiceInput } from '@appointly/db';
import { serviceResponseSchema, updateServiceSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { getService } from '@/server/queries/business';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** PATCH /api/v1/services/:id — partial update; `staffIds` (if sent) replaces who performs it. */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  body: updateServiceSchema,
  response: serviceResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    const { staffIds, ...fields } = body;
    const { error } = await db.rpc('save_service', {
      p_business_id: businessId,
      p_service: fromServiceInput(fields),
      p_service_id: id,
      ...(staffIds === undefined ? {} : { p_staff_ids: staffIds }),
    });
    if (error) throw error;
    return { service: await getService(db, businessId, id) };
  },
});

/**
 * DELETE /api/v1/services/:id — deactivates (past bookings keep pointing at it; FK is RESTRICT).
 * Hidden from the booking page; the owner can re-activate it with PATCH { isActive: true }.
 */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params,
  response: z.null(),
  status: 204,
  handler: async ({ db, membership, params: { id } }) => {
    const { error } = await db.rpc('save_service', {
      p_business_id: mustMember(membership).businessId,
      p_service: fromServiceInput({ isActive: false }),
      p_service_id: id,
    });
    if (error) throw error;
    return null;
  },
});
