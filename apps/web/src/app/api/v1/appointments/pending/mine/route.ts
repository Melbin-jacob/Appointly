import { ApiError, pendingMineResponseSchema } from '@appointly/shared';

import { evaluateSlot } from '@/server/booking-rules';
import { listPendingFor } from '@/server/queries/appointments';
import { myStaffId } from '@/server/queries/staff';
import { mustMember, withApi } from '@/server/with-api';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/appointments/pending/mine — requests addressed to the caller. `availabilityWarning` is the
 * availability code (SHOP_CLOSED / STAFF_OFF / OUTSIDE_HOURS / SLOT_TAKEN, or VALIDATION when the
 * service or staff member was deactivated) when the request no longer fits
 * (hours or time off changed since it was made), so the UI can warn before accepting.
 */
export const GET = withApi({
  auth: 'member',
  roles: ['staff'],
  response: pendingMineResponseSchema,
  handler: async ({ db, membership }) => {
    const m = mustMember(membership);
    const items = await listPendingFor(db, m.businessId, myStaffId(m));
    return {
      items: await Promise.all(
        items.map(async (a) => {
          try {
            const { check } = await evaluateSlot(
              db,
              { businessId: m.businessId, staffId: a.staffId, serviceId: a.serviceId, start: a.start },
              { ignoreId: a.id },
            );
            return { ...a, availabilityWarning: check.ok ? null : check.code };
          } catch (e) {
            // Service or staff member deactivated since the request was made.
            if (e instanceof ApiError && e.code === 'VALIDATION')
              return { ...a, availabilityWarning: e.code };
            throw e;
          }
        }),
      ),
    };
  },
});
