import type { Appointment, AppointmentStatus } from '@appointly/shared';

/** Appointments screen tabs → the statuses each lists, and the order (upcoming first vs newest first). */
export const APPOINTMENT_TABS = ['pending', 'confirmed', 'done', 'declined', 'cancelled', 'expired'] as const;
export type AppointmentTab = (typeof APPOINTMENT_TABS)[number];

export const TAB_QUERY: Record<
  AppointmentTab,
  { status: readonly AppointmentStatus[]; order: 'asc' | 'desc' }
> = {
  pending: { status: ['pending'], order: 'asc' },
  confirmed: { status: ['accepted'], order: 'asc' },
  done: { status: ['completed', 'no_show'], order: 'desc' },
  declined: { status: ['declined'], order: 'desc' },
  cancelled: { status: ['cancelled'], order: 'desc' },
  expired: { status: ['expired'], order: 'desc' },
};

/** Show-up can be recorded from start + 5 min (record_show_up). */
export const SHOW_UP_AFTER_MS = 5 * 60_000;

/**
 * Who decides a pending request (PRD §2.3 routing, D-08), from the owner's point of view:
 * - `waiting`: the assigned staff member has a login, so it's theirs ("⏳ Waiting for X" + "Decide myself");
 * - `escalated`: as `waiting`, but nobody answered for 12 h (D-02), so the owner is asked directly;
 * - `decide`: the staff member has no login, or is the owner themself: ✓ Accept / ✕ Decline;
 * - `lapsed`: the hold has run out; the expiry job will mark it expired, and it can no longer be accepted.
 */
export type PendingRouting = 'waiting' | 'escalated' | 'decide' | 'lapsed';

export function pendingRouting(
  appt: Pick<Appointment, 'staffId' | 'holdExpiresAt' | 'escalatedAt'>,
  staff: { hasLogin: boolean } | undefined,
  myStaffId: string | null,
  now: number,
): PendingRouting {
  if (appt.holdExpiresAt && Date.parse(appt.holdExpiresAt) <= now) return 'lapsed';
  if (!staff?.hasLogin || appt.staffId === myStaffId) return 'decide';
  return appt.escalatedAt ? 'escalated' : 'waiting';
}

/** Owner or assigned staff may cancel pending/confirmed bookings that have not started (cancel_appointment). */
export function canCancel(appt: Pick<Appointment, 'status' | 'start'>, now: number): boolean {
  return (appt.status === 'pending' || appt.status === 'accepted') && Date.parse(appt.start) > now;
}

/**
 * Show-up actions for the owner: `ask` once a confirmed booking is 5 min past its start; `correct` to flip an
 * answered booking between Done and No-show; otherwise none.
 */
export function showUpAction(
  appt: Pick<Appointment, 'status' | 'start'>,
  now: number,
): 'ask' | 'correct' | null {
  if (appt.status === 'completed' || appt.status === 'no_show') return 'correct';
  if (appt.status === 'accepted' && now >= Date.parse(appt.start) + SHOW_UP_AFTER_MS) return 'ask';
  return null;
}
