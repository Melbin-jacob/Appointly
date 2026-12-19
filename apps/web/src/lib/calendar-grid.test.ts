import type { CalendarResponse } from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { addMonths, buildCalendarGrid, mondayOf, monthCells, weekdayOf } from './calendar-grid';

type Day = CalendarResponse['days'][number];
type Booking = Day['bookings'][number];
const TZ = 'UTC';
const open = (date: string, openMin = 540, closeMin = 1080): Day => ({
  date,
  hours: { isOpen: true, openMin, closeMin, note: null },
  bookings: [],
});
const closed = (date: string): Day => ({
  date,
  hours: { isOpen: false, openMin: 0, closeMin: 0, note: null },
  bookings: [],
});
let n = 0;
const booking = (
  date: string,
  minute: number,
  length: number,
  staff: string,
  status: Booking['status'] = 'accepted',
): Booking => {
  const start = Date.parse(`${date}T00:00:00Z`) + minute * 60_000;
  n++;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    staffId: `staff-${staff}`,
    staffName: staff,
    color: null,
    clientName: `Client ${String(n)}`,
    serviceName: 'Cut',
    start: new Date(start).toISOString(),
    end: new Date(start + length * 60_000).toISOString(),
    status,
  };
};
const week = (): Day[] => [
  open('2027-01-04'),
  open('2027-01-05'),
  open('2027-01-06', 600, 1260),
  open('2027-01-07'),
  open('2027-01-08'),
  open('2027-01-09', 600, 960),
  closed('2027-01-10'),
];

describe('buildCalendarGrid', () => {
  it('spans the widest open window, shades closed cells and drops a closed, empty Sunday', () => {
    const g = buildCalendarGrid(week(), 30, TZ);
    expect(g.days.map((d) => d.date)).toHaveLength(6);
    expect(g.rows[0]?.minute).toBe(540);
    expect(g.rows.at(-1)?.minute).toBe(1230); // Wednesday closes at 21:00
    expect(g.rows[0]?.cells[2]?.closed).toBe(true); // Wednesday opens at 10:00
    expect(g.rows[0]?.cells[0]?.closed).toBe(false);
    expect(g.rows.at(-1)?.cells[0]?.closed).toBe(true);
  });

  it('shows Sunday when it opens or has bookings', () => {
    const w = week();
    w[6] = open('2027-01-10', 600, 900);
    expect(buildCalendarGrid(w, 30, TZ).days).toHaveLength(7);
    const w2 = week();
    w2[6] = { ...closed('2027-01-10'), bookings: [booking('2027-01-10', 600, 30, 'Devon')] };
    const g = buildCalendarGrid(w2, 30, TZ);
    expect(g.days).toHaveLength(7);
    expect(g.rows.find((r) => r.minute === 600)?.cells[6]).toMatchObject({ closed: true });
  });

  it('groups staff in the same slot and continues long bookings', () => {
    const w = week();
    w[0] = {
      ...open('2027-01-04'),
      bookings: [booking('2027-01-04', 600, 90, 'Devon'), booking('2027-01-04', 600, 30, 'Aisha', 'pending')],
    };
    const g = buildCalendarGrid(w, 30, TZ);
    const at = (m: number) => g.rows.find((r) => r.minute === m)?.cells[0];
    expect(at(600)?.chips.map((c) => [c.staffName, c.pending])).toEqual([
      ['Devon', false],
      ['Aisha', true],
    ]);
    expect(at(630)?.continues.map((c) => c.staffName)).toEqual(['Devon']);
    expect(at(660)?.continues.map((c) => c.staffName)).toEqual(['Devon']);
    expect(at(690)?.continues).toEqual([]);
    expect(g.staff.map((s) => s.name)).toEqual(['Aisha', 'Devon']);
    expect(g.total).toBe(2);
  });

  it('stretches the rows for bookings outside the hours and leaves out no-shows', () => {
    const w = week();
    w[1] = {
      ...open('2027-01-05'),
      bookings: [booking('2027-01-05', 465, 45, 'Devon'), booking('2027-01-05', 720, 30, 'Aisha', 'no_show')],
    };
    const g = buildCalendarGrid(w, 30, TZ);
    expect(g.rows[0]?.minute).toBe(450); // 7:45 floored to the 30-min grid
    expect(g.rows[0]?.cells[1]?.chips).toHaveLength(1);
    expect(g.total).toBe(1);
  });

  it('starts a chip in the row containing an off-grid start', () => {
    const w = week();
    w[0] = { ...open('2027-01-04'), bookings: [booking('2027-01-04', 615, 30, 'Devon')] };
    const g = buildCalendarGrid(w, 30, TZ);
    const at = (m: number) => g.rows.find((r) => r.minute === m)?.cells[0];
    expect(at(600)?.chips).toHaveLength(1);
    expect(at(630)?.continues).toHaveLength(1);
  });
});

describe('week and month helpers', () => {
  it('uses 0 = Monday', () => {
    expect(weekdayOf('2027-01-04')).toBe(0);
    expect(weekdayOf('2027-01-10')).toBe(6);
    expect(mondayOf('2027-01-10')).toBe('2027-01-04');
    expect(mondayOf('2027-01-04')).toBe('2027-01-04');
  });
  it('lays out a month Monday first', () => {
    const cells = monthCells('2027-01'); // 1 Jan 2027 is a Friday
    expect(cells.slice(0, 5)).toEqual([null, null, null, null, '2027-01-01']);
    expect(cells.filter(Boolean)).toHaveLength(31);
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
  });
});
