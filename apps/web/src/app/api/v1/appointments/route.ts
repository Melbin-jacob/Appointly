import { fromCustomerInput } from '@appointly/db';
import {
  appointmentResponseSchema,
  appointmentsPageSchema,
  createAppointmentSchema,
  listAppointmentsQuerySchema,
} from '@appointly/shared';

import { track } from '@/server/analytics';
import { assertSlot } from '@/server/booking-rules';
import { notifyLater } from '@/server/notify';
import { getAppointment, listAppointments } from '@/server/queries/appointments';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/appointments — owner: all bookings; staff: their own (RLS). Cursor-paginated by start time. */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: listAppointmentsQuerySchema,
  response: appointmentsPageSchema,
  handler: async ({ db, membership, query }) =>
    listAppointments(db, mustMember(membership).businessId, query),
});

/**
 * POST /api/v1/appointments — owner books for an existing or new client. Hours, staff window, time off and
 * overlap are checked with packages/availability (422 SHOP_CLOSED / STAFF_OFF / OUTSIDE_HOURS, 409 SLOT_TAKEN);
 * the EXCLUDE constraint settles races.
 */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: createAppointmentSchema,
  response: appointmentResponseSchema,
  status: 201,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const slot = await assertSlot(db, {
      businessId,
      staffId: body.staffId,
      serviceId: body.serviceId,
      start: body.start,
    });
    const { data, error } = await db.rpc('create_appointment', {
      p_business_id: businessId,
      p_staff_id: body.staffId,
      p_service_id: body.serviceId,
      p_starts_at: slot.startsAt,
      p_ends_at: slot.endsAt,
      p_status: body.status,
      ...(body.customerId ? { p_customer_id: body.customerId } : {}),
      ...(body.customer ? { p_customer: fromCustomerInput(body.customer) } : {}),
      ...(body.note ? { p_note: body.note } : {}),
    });
    if (error) throw error;
    notifyLater(body.status === 'accepted' ? 'accepted' : 'requested', data.id);
    track('first_booking', businessId, { source: 'shop' });
    return { appointment: await getAppointment(db, businessId, data.id) };
  },
});
