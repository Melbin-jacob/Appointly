import { calendarQuerySchema, calendarResponseSchema } from '@appointly/shared';

import { getCalendar } from '@/server/queries/calendar';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/calendar?weekStart=YYYY-MM-DD — 7 business-local days from weekStart (any weekday, Sunday
 * included): hours per date and pending/accepted/completed/no-show bookings. Staff see their own.
 */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: calendarQuerySchema,
  response: calendarResponseSchema,
  handler: async ({ db, membership, query }) => getCalendar(db, mustMember(membership), query.weekStart),
});
