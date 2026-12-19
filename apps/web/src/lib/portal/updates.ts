import type { Appointment } from '@appointly/shared';

export const UPDATES_DAYS = 14;

/** Bookings decided in the last two weeks, newest decision first ("Booking updates"). */
export function recentDecisions(items: readonly Appointment[], now: number): Appointment[] {
  const since = now - UPDATES_DAYS * 86_400_000;
  return items
    .filter((a) => a.decidedAt !== null && Date.parse(a.decidedAt) >= since)
    .sort((a, b) => Date.parse(b.decidedAt ?? '') - Date.parse(a.decidedAt ?? ''));
}
