import { fromBusinessDayHours } from '@appointly/db';
import { businessHoursSchema } from '@appointly/shared';

import { getBusinessHours } from '@/server/queries/business';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/business/hours — slot length + weekday hours (owner and staff). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: businessHoursSchema,
  handler: async ({ db, membership }) => getBusinessHours(db, mustMember(membership).businessId),
});

/** PUT /api/v1/business/hours — replaces the whole week atomically (`set_business_hours`). */
export const PUT = withApi({
  auth: 'member',
  roles: ['owner'],
  body: businessHoursSchema,
  response: businessHoursSchema,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db.rpc('set_business_hours', {
      p_business_id: businessId,
      p_slot_minutes: body.slotMinutes,
      p_weekdays: body.weekdays.map((d) => {
        const { business_id: _ignored, ...row } = fromBusinessDayHours(businessId, d);
        return row;
      }),
    });
    if (error) throw error;
    return getBusinessHours(db, businessId);
  },
});
