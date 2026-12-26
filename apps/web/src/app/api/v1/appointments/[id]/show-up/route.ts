import { showUpResponseSchema, showUpSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { track } from '@/server/analytics';
import { notifyLater } from '@/server/notify';
import { getAppointment } from '@/server/queries/appointments';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/appointments/:id/show-up — from start + 5 min. Assigned staff answer once (repeat = no-op);
 * the owner may correct. Returns the client's updated reliability (maintained by a DB trigger). A completed
 * visit asks the customer for a review once (`review_request`; consent and dedupe checked when sending).
 */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  body: showUpSchema,
  response: showUpResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db.rpc('record_show_up', { p_id: id, p_showed: body.showed });
    if (error) throw error;
    const appointment = await getAppointment(db, businessId, id);
    if (appointment.status === 'completed') notifyLater('review_request', id);
    if (!body.showed) track('no_show_marked', businessId);
    return { appointment, reliability: appointment.client.reliability };
  },
});
