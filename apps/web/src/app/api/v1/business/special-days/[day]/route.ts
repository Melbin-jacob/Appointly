import { calendarDateSchema } from '@appointly/shared';
import { z } from 'zod';

import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** DELETE /api/v1/business/special-days/:day — back to normal weekday hours. Idempotent. */
export const DELETE = withApi({
  auth: 'member',
  roles: ['owner'],
  params: z.object({ day: calendarDateSchema }),
  response: z.null(),
  status: 204,
  handler: async ({ db, membership, params }) => {
    const { error } = await db
      .from('special_days')
      .delete()
      .eq('business_id', mustMember(membership).businessId)
      .eq('day', params.day);
    if (error) throw error;
    return null;
  },
});
