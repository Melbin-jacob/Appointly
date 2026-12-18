import { toAnalyticsSummary } from '@appointly/db';
import { analyticsQuerySchema, analyticsSummarySchema } from '@appointly/shared';

import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/analytics/summary?from&to — owner; business-local dates, inclusive, ≤ 1 year. Aggregated in
 * the database (`analytics_summary`): status counts, revenue at booking-time prices, no-show rate, the five
 * busiest weekday/hour slots and per-staff results.
 */
export const GET = withApi({
  auth: 'member',
  roles: ['owner'],
  query: analyticsQuerySchema,
  response: analyticsSummarySchema,
  handler: async ({ db, membership, query }) => {
    const { data, error } = await db.rpc('analytics_summary', {
      p_business_id: mustMember(membership).businessId,
      p_from: query.from,
      p_to: query.to,
    });
    if (error) throw error;
    return toAnalyticsSummary(data);
  },
});
