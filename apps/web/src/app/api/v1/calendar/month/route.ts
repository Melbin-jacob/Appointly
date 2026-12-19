import { calendarMonthQuerySchema, calendarMonthResponseSchema } from '@appointly/shared';

import { getCalendarMonth } from '@/server/queries/calendar';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/calendar/month?month=YYYY-MM — booking counts per business-local date (pending, accepted,
 * completed) for the mini month calendar. Staff see their own.
 */
export const GET = withApi({
  auth: 'member',
  roles: ['owner', 'staff'],
  query: calendarMonthQuerySchema,
  response: calendarMonthResponseSchema,
  handler: async ({ db, membership, query }) => getCalendarMonth(db, mustMember(membership), query.month),
});
