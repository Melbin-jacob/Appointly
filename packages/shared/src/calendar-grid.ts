import type { CalendarResponse } from './schemas';
import { addDaysIso, zonedParts } from './time';

type Day = CalendarResponse['days'][number];
type Booking = Day['bookings'][number];

export interface GridChip {
  id: string;
  staffId: string;
  staffName: string;
  color: string | null;
  clientName: string;
  serviceName: string;
  start: string;
  pending: boolean;
}
export interface GridContinuation {
  staffId: string;
  staffName: string;
  color: string | null;
  pending: boolean;
}
export interface GridCell {
  /** Outside that day's opening hours (or the shop is closed that day): shaded. */
  closed: boolean;
  chips: GridChip[];
  /** Staff still busy from a booking that started in an earlier row ("↳ Name"). */
  continues: GridContinuation[];
}
export interface CalendarGrid {
  step: number;
  days: Day[];
  rows: { minute: number; cells: GridCell[] }[];
  staff: { id: string; name: string; color: string | null }[];
  total: number;
}

const DEFAULT_OPEN = 9 * 60;
const DEFAULT_CLOSE = 18 * 60;

/**
 * Week grid (PRD §5.2, prototype `buildCalGrid`): columns = the week's open days plus any day with bookings
 * (so Sunday shows when it opens); rows every `step` minutes across the widest open window, stretched so a
 * booking outside the hours is never hidden. Each booking is a chip named after its staff member in their
 * colour, in the row it starts; the rows it still covers get a "↳ Name" continuation. No-shows are left out:
 * they no longer block the chair. Minutes are business-local wall time.
 */
export function buildCalendarGrid(week: readonly Day[], step: number, timeZone: string): CalendarGrid {
  const visible = (d: Day) => d.bookings.filter((b) => b.status !== 'no_show');
  let days = week.filter((d) => d.hours.isOpen || visible(d).length > 0);
  if (days.length === 0) days = [...week];

  const items = days.map((d) =>
    visible(d).map((b) => {
      const minute = zonedParts(new Date(b.start), timeZone).minute;
      const length = Math.max(1, Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000));
      return { b, minute, length };
    }),
  );
  const open = days.filter((d) => d.hours.isOpen);
  let lo = open.length ? Math.min(...open.map((d) => d.hours.openMin)) : DEFAULT_OPEN;
  let hi = open.length ? Math.max(...open.map((d) => d.hours.closeMin)) : DEFAULT_CLOSE;
  for (const i of items.flat()) {
    lo = Math.min(lo, i.minute);
    hi = Math.max(hi, i.minute + i.length);
  }
  lo = Math.floor(lo / step) * step;
  hi = Math.min(24 * 60, Math.ceil(hi / step) * step);

  const rowCount = Math.max(1, (hi - lo) / step);
  const rows = Array.from({ length: rowCount }, (_, r) => {
    const minute = lo + r * step;
    return {
      minute,
      cells: days.map<GridCell>((d) => ({
        closed: !d.hours.isOpen || minute < d.hours.openMin || minute >= d.hours.closeMin,
        chips: [],
        continues: [],
      })),
    };
  });

  const toChip = (b: Booking): GridChip => ({
    id: b.id,
    staffId: b.staffId,
    staffName: b.staffName,
    color: b.color,
    clientName: b.clientName,
    serviceName: b.serviceName,
    start: b.start,
    pending: b.status === 'pending',
  });
  items.forEach((dayItems, col) => {
    for (const { b, minute, length } of [...dayItems].sort((x, y) => x.minute - y.minute)) {
      const first = Math.floor((minute - lo) / step);
      rows[first]?.cells[col]?.chips.push(toChip(b));
      const last = Math.ceil((minute + length - lo) / step) - 1;
      for (let r = first + 1; r <= last; r++) {
        const cell = rows[r]?.cells[col];
        if (!cell || cell.continues.some((c) => c.staffId === b.staffId)) continue;
        cell.continues.push({
          staffId: b.staffId,
          staffName: b.staffName,
          color: b.color,
          pending: b.status === 'pending',
        });
      }
    }
  });
  // A staff member starting a booking in a row doesn't also need a continuation chip there.
  for (const row of rows) {
    for (const cell of row.cells) {
      cell.continues = cell.continues.filter((c) => !cell.chips.some((x) => x.staffId === c.staffId));
    }
  }

  const staff = new Map<string, { id: string; name: string; color: string | null }>();
  for (const { b } of items.flat())
    staff.set(b.staffId, { id: b.staffId, name: b.staffName, color: b.color });
  return {
    step,
    days,
    rows,
    staff: [...staff.values()].sort((a, b) => a.name.localeCompare(b.name)),
    total: items.flat().length,
  };
}

/** Weekday of a calendar date, 0 = Monday … 6 = Sunday. */
export function weekdayOf(date: string): number {
  return (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** The Monday on or before `date`. */
export function mondayOf(date: string): string {
  return addDaysIso(date, -weekdayOf(date));
}

/**
 * Mini month calendar cells, Monday first: leading `null`s pad the first week, then each date of `month`
 * (`YYYY-MM`).
 */
export function monthCells(month: string): (string | null)[] {
  const first = `${month}-01`;
  const cells: (string | null)[] = Array.from({ length: weekdayOf(first) }, () => null);
  for (let d = first; d.startsWith(month); d = addDaysIso(d, 1)) cells.push(d);
  return cells;
}

/** `YYYY-MM` + n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const t = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1 + n, 1));
  return t.toISOString().slice(0, 7);
}
