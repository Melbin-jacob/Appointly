import type { MemberRole } from './constants';
import { queryKeys } from './query-keys';

/**
 * Live updates (ARCHITECTURE §3.10): clients subscribe to `appointments` changes through Supabase Realtime
 * (Postgres changes, which apply the caller's RLS) and **invalidate** queries — they never patch caches by hand.
 * Shared by web and mobile.
 */

/** Changes that arrive together (a decision touches one row, a cron batch many) refetch once. */
export const REALTIME_DEBOUNCE_MS = 300;

export interface RealtimeMember {
  businessId: string;
  role: MemberRole;
  /** The caller's staff row, for staff. */
  staffId: string | null;
}

export interface AppointmentsSubscription {
  /** Channel topic (unique per business and role). */
  channel: string;
  /** PostgREST-style filter for `postgres_changes`. */
  filter: string;
}

/**
 * What to listen to: the owner hears every booking of the business; a staff member only their own (RLS would
 * hide the others anyway; the filter keeps traffic down). Null when there is nothing to listen to.
 */
export function appointmentsSubscription(m: RealtimeMember): AppointmentsSubscription | null {
  if (m.role === 'owner') {
    return { channel: `appointments:${m.businessId}:owner`, filter: `business_id=eq.${m.businessId}` };
  }
  if (m.staffId) {
    return { channel: `appointments:${m.businessId}:staff:${m.staffId}`, filter: `staff_id=eq.${m.staffId}` };
  }
  return null;
}

/** Query prefixes a booking change makes stale: bookings everywhere, client reliability, analytics. */
export function appointmentChangeKeys(businessId: string): readonly (readonly unknown[])[] {
  return [
    queryKeys.appointmentsAll(businessId),
    queryKeys.clientsAll(businessId),
    queryKeys.analyticsAll(businessId),
  ];
}
