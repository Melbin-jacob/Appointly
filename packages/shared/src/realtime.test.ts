import { describe, expect, it } from 'vitest';

import { queryKeys } from './query-keys';
import { appointmentChangeKeys, appointmentsSubscription } from './realtime';

const B = '0e4c5d6a-1111-4000-8000-000000000001';
const S = '0e4c5d6a-1111-4000-8000-000000000002';

/** TanStack's prefix match (objects match partially). */
function isPrefix(prefix: readonly unknown[], key: readonly unknown[]): boolean {
  return prefix.every((p, i) =>
    p !== null && typeof p === 'object'
      ? Object.entries(p).every(([k, v]) => (key[i] as Record<string, unknown> | undefined)?.[k] === v)
      : p === key[i],
  );
}

describe('realtime subscriptions', () => {
  it('owners hear the whole business, staff only their own bookings', () => {
    expect(appointmentsSubscription({ businessId: B, role: 'owner', staffId: null })?.filter).toBe(
      `business_id=eq.${B}`,
    );
    expect(appointmentsSubscription({ businessId: B, role: 'staff', staffId: S })?.filter).toBe(
      `staff_id=eq.${S}`,
    );
    expect(appointmentsSubscription({ businessId: B, role: 'staff', staffId: null })).toBeNull();
  });

  it('a booking change refreshes every booking-derived query, clients and analytics — nothing else', () => {
    const stale = [
      queryKeys.appointments(B, { status: 'pending' }),
      queryKeys.calendarWeek(B, '2027-03-08'),
      queryKeys.calendarMonth(B, '2027-03'),
      queryKeys.freeTimes(B, { date: '2027-03-08' }),
      queryKeys.pendingMine(B),
      queryKeys.showUpDue(B),
      queryKeys.myBookings(B, 'updates'),
      queryKeys.clients(B, { q: 'a' }),
      queryKeys.client(B, S),
      queryKeys.analytics(B, '2027-03-01', '2027-03-31'),
    ];
    const fresh = [
      queryKeys.services(B),
      queryKeys.staff(B),
      queryKeys.business(B),
      queryKeys.waitlist(B, 'open'),
      queryKeys.appointments('other-business'),
    ];
    const keys = appointmentChangeKeys(B);
    for (const k of stale) expect(keys.some((p) => isPrefix(p, k))).toBe(true);
    for (const k of fresh) expect(keys.some((p) => isPrefix(p, k))).toBe(false);
  });
});
