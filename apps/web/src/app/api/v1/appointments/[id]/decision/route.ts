import { appointmentResponseSchema, decisionSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { notifyLater } from '@/server/notify';
import { getAppointment } from '@/server/queries/appointments';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/appointments/:id/decision — the assigned staff member accepts/declines a pending request; the
 * owner may decide instead ("Decide myself", D-08). Same decision twice = no-op; flipping it = 409 CONFLICT.
 */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  body: decisionSchema,
  response: appointmentResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db.rpc('decide_appointment', {
      p_id: id,
      p_accepted: body.accepted,
      ...(body.note ? { p_note: body.note } : {}),
    });
    if (error) throw error;
    notifyLater(body.accepted ? 'accepted' : 'declined', id);
    return { appointment: await getAppointment(db, businessId, id) };
  },
});
