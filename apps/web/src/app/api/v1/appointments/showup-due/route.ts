import { showUpDueResponseSchema } from '@appointly/shared';

import { listShowUpDue } from '@/server/queries/appointments';
import { myStaffId } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/** GET /api/v1/appointments/showup-due — the caller's accepted bookings that started ≥ 5 min ago, unanswered. */
export const GET = withApi({
  auth: 'member',
  roles: ['staff'],
  response: showUpDueResponseSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    return { items: await listShowUpDue(db, m.businessId, myStaffId(m)) };
  },
});
