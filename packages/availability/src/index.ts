/**
 * Pure free-time engine (no I/O, no clock, no time zones). All times are minutes after midnight in the
 * business's own time zone; dates are `YYYY-MM-DD` calendar dates. Weekday 0 = Monday … 6 = Sunday.
 * Port of the prototype's `_bizFor` / `_staffWindow` / `_freeStarts` (docs/HANDOFF.md §6.1).
 */

export type SlotMinutes = 15 | 30 | 45 | 60;

/** One weekday's shop hours. */
export interface WeekdayHours {
  isOpen: boolean;
  openMin: number;
  closeMin: number;
}

/** A dated override; wins over the weekday's hours. */
export interface SpecialDay {
  day: string;
  isClosed: boolean;
  openMin?: number | null;
  closeMin?: number | null;
  note?: string | null;
}

export interface StaffWeekday {
  isWorking: boolean;
  startMin: number;
  endMin: number;
}

export interface TimeOff {
  fromDay: string;
  toDay: string;
}

/** Shop hours resolved for one date. */
export interface Hours {
  on: boolean;
  open: number;
  close: number;
  note?: string;
}

export interface StaffDay {
  working: boolean;
  start?: number;
  end?: number;
  reason?: 'time_off' | 'not_working';
}

/** A blocking booking on the same day (pending, accepted or completed — D-02). */
export interface Busy {
  start: number;
  end: number;
}

export type FreeResult =
  | { kind: 'closed'; note?: string }
  | { kind: 'staff_off'; reason: 'time_off' | 'not_working' }
  | { kind: 'ok'; starts: number[]; afterBooking: number[] };

export type BookingCheck =
  | { ok: true }
  | { ok: false; code: 'SHOP_CLOSED' | 'STAFF_OFF' | 'OUTSIDE_HOURS' | 'SLOT_TAKEN'; detail?: string };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar date → weekday index (0 = Monday). Pure: uses the date's own Y/M/D, no time zone. */
export function weekdayOf(isoDate: string): number {
  const m = ISO_DATE.exec(isoDate);
  if (!m) throw new RangeError(`Invalid date: ${isoDate}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) throw new RangeError(`Invalid date: ${isoDate}`);
  return (d.getUTCDay() + 6) % 7;
}

/** Hours for one date: a special day wins over the weekday's usual hours. */
export function bizFor(
  isoDate: string,
  weekdays: readonly WeekdayHours[],
  specialDays: readonly SpecialDay[] = [],
): Hours {
  const ex = specialDays.find((s) => s.day === isoDate);
  if (ex) {
    if (ex.isClosed || ex.openMin == null || ex.closeMin == null || ex.openMin >= ex.closeMin) {
      return { on: false, open: 0, close: 0, note: ex.note ?? 'Closed' };
    }
    return { on: true, open: ex.openMin, close: ex.closeMin, ...(ex.note ? { note: ex.note } : {}) };
  }
  const w = weekdays[weekdayOf(isoDate)];
  if (!w || !w.isOpen || w.openMin >= w.closeMin) return { on: false, open: 0, close: 0 };
  return { on: true, open: w.openMin, close: w.closeMin };
}

/** The staff member's own window for a date. `schedule` undefined = no personal hours (shop hours apply). */
export function staffWindow(
  isoDate: string,
  schedule: readonly StaffWeekday[] | undefined,
  timeOff: readonly TimeOff[] = [],
): StaffDay | undefined {
  if (timeOff.some((t) => isoDate >= t.fromDay && isoDate <= t.toDay))
    return { working: false, reason: 'time_off' };
  if (!schedule) return undefined;
  const c = schedule[weekdayOf(isoDate)];
  if (!c) return undefined;
  if (!c.isWorking || c.startMin >= c.endMin) return { working: false, reason: 'not_working' };
  return { working: true, start: c.startMin, end: c.endMin };
}

function overlaps(start: number, end: number, busy: readonly Busy[]): boolean {
  return busy.some((b) => start < b.end && end > b.start);
}

/**
 * Free start times for one staff member on one day.
 * Candidates = every grid step from shop open, plus the end of every busy booking ("right after a booking").
 */
export function freeStarts(a: {
  shop: Hours;
  slot: SlotMinutes;
  duration: number;
  staff?: StaffDay | undefined;
  busy: readonly Busy[];
}): FreeResult {
  if (!a.shop.on) return a.shop.note ? { kind: 'closed', note: a.shop.note } : { kind: 'closed' };
  if (!Number.isInteger(a.duration) || a.duration <= 0)
    throw new RangeError('duration must be a positive integer');
  let lo = a.shop.open;
  let hi = a.shop.close;
  if (a.staff) {
    if (!a.staff.working) return { kind: 'staff_off', reason: a.staff.reason ?? 'not_working' };
    lo = Math.max(lo, a.staff.start ?? lo);
    hi = Math.min(hi, a.staff.end ?? hi);
  }
  const cand = new Set<number>();
  const after = new Set<number>();
  for (let m = a.shop.open; m < a.shop.close; m += a.slot) cand.add(m);
  for (const b of a.busy) {
    cand.add(b.end);
    after.add(b.end);
  }
  const starts = [...cand]
    .filter((m) => m >= lo && m + a.duration <= hi && !overlaps(m, m + a.duration, a.busy))
    .sort((x, y) => x - y);
  const gridOff = starts.filter((m) => after.has(m) && (m - a.shop.open) % a.slot !== 0);
  return { kind: 'ok', starts, afterBooking: gridOff };
}

/**
 * Server-side check for one proposed booking (any start minute, not only grid steps — admins may book off-grid).
 * The DB EXCLUDE constraint remains the final guard against races.
 */
export function validateBooking(a: {
  shop: Hours;
  staff?: StaffDay | undefined;
  busy: readonly Busy[];
  start: number;
  duration: number;
}): BookingCheck {
  if (!a.shop.on)
    return a.shop.note
      ? { ok: false, code: 'SHOP_CLOSED', detail: a.shop.note }
      : { ok: false, code: 'SHOP_CLOSED' };
  if (a.staff && !a.staff.working)
    return { ok: false, code: 'STAFF_OFF', detail: a.staff.reason ?? 'not_working' };
  const end = a.start + a.duration;
  if (a.start < a.shop.open || end > a.shop.close)
    return { ok: false, code: 'OUTSIDE_HOURS', detail: 'shop' };
  if (a.staff && ((a.staff.start ?? a.start) > a.start || (a.staff.end ?? end) < end)) {
    return { ok: false, code: 'OUTSIDE_HOURS', detail: 'staff' };
  }
  if (overlaps(a.start, end, a.busy)) return { ok: false, code: 'SLOT_TAKEN' };
  return { ok: true };
}
