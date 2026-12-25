import { fromAppointmentPatch } from '@appointly/db';
import { ApiError, appointmentResponseSchema, updateAppointmentSchema, uuidSchema } from '@appointly/shared';
import { z } from 'zod';

import { assertSlot } from '@/server/booking-rules';
import { notifyLater } from '@/server/notify';
import { getAppointment } from '@/server/queries/appointments';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

const params = z.object({ id: uuidSchema });

/** GET /api/v1/appointments/:id — owner, or the assigned staff member. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params,
  response: appointmentResponseSchema,
  handler: async ({ db, membership, params: { id } }) => ({
    appointment: await getAppointment(db, mustMember(membership).businessId, id),
  }),
});

/**
 * PATCH /api/v1/appointments/:id — reschedule / reassign / change service / note. Owner: pending or accepted;
 * assigned staff: their own pending requests (not reassign). Any change to time, staff or service is
 * re-validated like a new booking (ignoring this booking's own slot). A new time is sent to the customer, a new
 * staff member gets the booking in their inbox.
 */
export const PATCH = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  params,
  body: updateAppointmentSchema,
  response: appointmentResponseSchema,
  handler: async ({ db, membership, params: { id }, body }) => {
    const m = mustMember(membership);
    const current = await getAppointment(db, m.businessId, id);
    if (m.role !== 'owner' && body.staffId !== undefined && body.staffId !== current.staffId) {
      throw new ApiError('FORBIDDEN', 'Only the owner can reassign a booking');
    }
    let slot: { startsAt: string; endsAt: string } | undefined;
    if (body.start !== undefined || body.staffId !== undefined || body.serviceId !== undefined) {
      slot = await assertSlot(
        db,
        {
          businessId: m.businessId,
          staffId: body.staffId ?? current.staffId,
          serviceId: body.serviceId ?? current.serviceId,
          start: body.start ?? current.start,
        },
        { ignoreId: id },
      );
    }
    const { error } = await db.rpc('reschedule_appointment', {
      p_id: id,
      p_patch: fromAppointmentPatch({
        ...(slot ? { startsAt: slot.startsAt, endsAt: slot.endsAt } : {}),
        ...(body.staffId === undefined ? {} : { staffId: body.staffId }),
        ...(body.serviceId === undefined ? {} : { serviceId: body.serviceId }),
        ...(body.note === undefined ? {} : { note: body.note }),
      }),
    });
    if (error) throw error;
    const updated = await getAppointment(db, m.businessId, id);
    if (updated.start !== current.start) notifyLater('rescheduled', id);
    if (updated.staffId !== current.staffId) notifyLater('reassigned', id);
    return { appointment: updated };
  },
});
