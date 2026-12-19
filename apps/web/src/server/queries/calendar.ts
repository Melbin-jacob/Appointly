import 'server-only';

import { bizFor, type WeekdayHours } from '@appointly/availability';
import { toCalendarBooking } from '@appointly/db';
import {
  ApiError,
  type CalendarMonthResponse,
  type CalendarResponse,
  type Membership,
  zonedParts,
} from '@appointly/shared';

import type { Db } from '../supabase';

/** Statuses shown on the calendar: everything that holds (or held) the chair. */
const CALENDAR_STATUSES = ['pending', 'accepted', 'completed', 'no_show'];
const DAY_MS = 86_400_000;

/** `YYYY-MM-DD` + n days (calendar arithmetic on the date itself; no time zone involved). */
function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, (d ?? 1) + n)).toISOString().slice(0, 10);
}

/**
 * Seven business-local days from `weekStart`: the shop hours for each date (special days win) and the
 * bookings on it. Owner sees everyone; staff see their own bookings (RLS).
 */
export async function getCalendar(db: Db, m: Membership, weekStart: string): Promise<CalendarResponse> {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const first = dates[0] ?? weekStart;
  const last = dates[6] ?? weekStart;

  const [biz, hours, special, staff, appts] = await Promise.all([
    db.from('businesses').select('timezone').eq('id', m.businessId).maybeSingle(),
    db.from('business_hours').select('weekday, is_open, open_min, close_min').eq('business_id', m.businessId),
    db
      .from('special_days')
      .select('day, is_closed, open_min, close_min, note')
      .eq('business_id', m.businessId)
      .gte('day', first)
      .lte('day', last),
    db.from('staff').select('id, display_name, color').eq('business_id', m.businessId),
    // ±1 day around the UTC dates covers every offset; exact bucketing by local date below.
    db
      .from('appointments')
      .select('id, staff_id, starts_at, ends_at, status, customers(name), services(name)')
      .eq('business_id', m.businessId)
      .in('status', CALENDAR_STATUSES)
      .gte('starts_at', new Date(Date.parse(`${first}T00:00:00Z`) - DAY_MS).toISOString())
      .lt('starts_at', new Date(Date.parse(`${last}T00:00:00Z`) + 2 * DAY_MS).toISOString())
      .order('starts_at')
      .limit(5000),
  ]);
  for (const r of [biz, hours, special, staff, appts]) if (r.error) throw r.error;
  if (!biz.data) throw new ApiError('BUSINESS_NOT_FOUND');
  const tz = biz.data.timezone;

  const weekdays: WeekdayHours[] = Array.from({ length: 7 }, (_, d) => {
    const h = hours.data?.find((r) => r.weekday === d);
    return h
      ? { isOpen: h.is_open, openMin: h.open_min, closeMin: h.close_min }
      : { isOpen: false, openMin: 0, closeMin: 0 };
  });
  const specials = (special.data ?? []).map((s) => ({
    day: s.day,
    isClosed: s.is_closed,
    openMin: s.open_min,
    closeMin: s.close_min,
    note: s.note,
  }));
  const staffById = new Map((staff.data ?? []).map((s) => [s.id, s]));

  const byDate = new Map<string, CalendarResponse['days'][number]['bookings']>(dates.map((d) => [d, []]));
  for (const a of appts.data ?? []) {
    const day = byDate.get(zonedParts(new Date(a.starts_at), tz).date);
    day?.push(toCalendarBooking(a, staffById.get(a.staff_id), a.customers.name, a.services.name));
  }

  return {
    days: dates.map((date) => {
      const h = bizFor(date, weekdays, specials);
      return {
        date,
        hours: { isOpen: h.on, openMin: h.open, closeMin: h.close, note: h.note ?? null },
        bookings: byDate.get(date) ?? [],
      };
    }),
  };
}

/** Statuses counted on the mini month calendar: the ones that block time (no-shows no longer do). */
const MONTH_STATUSES = ['pending', 'accepted', 'completed'];

/**
 * Booking counts per business-local date for `month` (`YYYY-MM`), only dates that have any. Owner: every
 * booking; staff: their own (RLS).
 */
export async function getCalendarMonth(db: Db, m: Membership, month: string): Promise<CalendarMonthResponse> {
  const first = `${month}-01`;
  const next = addDays(first, 32).slice(0, 7);
  const biz = await db.from('businesses').select('timezone').eq('id', m.businessId).maybeSingle();
  if (biz.error) throw biz.error;
  if (!biz.data) throw new ApiError('BUSINESS_NOT_FOUND');
  const tz = biz.data.timezone;
  const { data, error } = await db
    .from('appointments')
    .select('starts_at, status')
    .eq('business_id', m.businessId)
    .in('status', MONTH_STATUSES)
    .gte('starts_at', new Date(Date.parse(`${first}T00:00:00Z`) - DAY_MS).toISOString())
    .lt('starts_at', new Date(Date.parse(`${next}-01T00:00:00Z`) + DAY_MS).toISOString())
    .limit(20000);
  if (error) throw error;
  const counts = new Map<string, { total: number; pending: number }>();
  for (const a of data) {
    const date = zonedParts(new Date(a.starts_at), tz).date;
    if (!date.startsWith(month)) continue;
    const c = counts.get(date) ?? { total: 0, pending: 0 };
    c.total++;
    if (a.status === 'pending') c.pending++;
    counts.set(date, c);
  }
  return {
    days: [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, c]) => ({ date, ...c })),
  };
}
