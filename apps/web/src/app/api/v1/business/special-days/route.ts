import { fromSpecialDay } from '@appointly/db';
import { specialDaySchema, specialDaysResponseSchema } from '@appointly/shared';

import { listSpecialDays } from '@/server/queries/business';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/business/special-days — owner and staff (staff need to see closures). */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  response: specialDaysResponseSchema,
  handler: async ({ db, membership }) => ({
    items: await listSpecialDays(db, mustMember(membership).businessId),
  }),
});

/** POST /api/v1/business/special-days — add or replace one day (special day beats weekday hours). */
export const POST = withApi({
  auth: 'member',
  roles: ['owner'],
  body: specialDaySchema,
  response: specialDaysResponseSchema,
  status: 201,
  handler: async ({ db, membership, body }) => {
    const { businessId } = mustMember(membership);
    const { error } = await db
      .from('special_days')
      .upsert(fromSpecialDay(businessId, body), { onConflict: 'business_id,day' });
    if (error) throw error;
    return { items: await listSpecialDays(db, businessId) };
  },
});
