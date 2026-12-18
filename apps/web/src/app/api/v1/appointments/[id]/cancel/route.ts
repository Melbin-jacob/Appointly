import { appointmentResponseSchema, cancelAppointmentSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { notifyLater } from '@/server/notify';
import { getAppointment } from '@/server/queries/appointments';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/appointments/:id/cancel — owner or assigned staff, before the start. `lateCancel` defaults to
 * "inside the policy's notice period" and can be set explicitly (e.g. false when the shop cancels).
 */
export const POST = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params: z.object({ id: uuidSchema }),
  body: cancelAppointmentSchema,
  response: appointmentResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db.rpc('cancel_appointment', {
      p_id: id,
      ...(body.reason ? { p_reason: body.reason } : {}),
      ...(body.lateCancel === undefined ? {} : { p_late_cancel: body.lateCancel }),
    });
    if (error) throw error;
    notifyLater('cancelled_by_shop', id);
    return { appointment: await getAppointment(db, businessId, id) };
  },
});
