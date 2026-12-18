import 'server-only';

import {
  bizFor,
  type BookingCheck,
  type Busy,
  type StaffWeekday,
  staffWindow,
  validateBooking,
  type WeekdayHours,
} from '@appointly/availability';
import { ApiError, BLOCKING_STATUSES, zonedParts } from '@appointly/shared';
import type { PostgrestError } from '@supabase/supabase-js';

import type { Db } from './supabase';

export interface SlotRequest {
  businessId: string;
  staffId: string;
  serviceId: string;
  /** ISO instant with offset (already schema-validated). */
  start: string;
}

export interface SlotResult {
  check: BookingCheck;
  startsAt: string;
  endsAt: string;
}

const MINUTE = 60_000;
/** Look this far either side of the start for blocking bookings (covers any booking that can overlap). */
const BUSY_WINDOW_MS = 13 * 60 * MINUTE;

function must<T>(res: { data: T | null; error: PostgrestError | null }): T {
  if (res.error) throw res.error;
  if (res.data === null) throw new ApiError('NOT_FOUND');
  return res.data;
}

/**
 * Evaluate one proposed booking with `packages/availability` (CLAUDE.md: the only place availability is
 * computed). Loads the business's hours for the business-local date, the staff member's week and time off,
 * the service length (+ buffer: the staff member is busy for both) and their blocking bookings. Throws
 * VALIDATION for an inactive / unknown staff member or service; returns the availability verdict otherwise.
 * The DB EXCLUDE constraint is still the final guard against races.
 */
export async function evaluateSlot(
  db: Db,
  req: SlotRequest,
  opts: { ignoreId?: string } = {},
): Promise<SlotResult> {
  const start = new Date(req.start);
  if (Number.isNaN(start.getTime())) throw new ApiError('VALIDATION', 'Invalid start time');

  const [biz, service, staff] = await Promise.all([
    db.from('businesses').select('timezone').eq('id', req.businessId).maybeSingle().then(must),
    db
      .from('services')
      .select('duration_mins, buffer_mins, is_active, staff_mode, staff_services(staff_id)')
      .eq('id', req.serviceId)
      .eq('business_id', req.businessId)
      .maybeSingle(),
    db
      .from('staff')
      .select('is_active, staff_hours(weekday, is_working, start_min, end_min)')
      .eq('id', req.staffId)
      .eq('business_id', req.businessId)
      .maybeSingle(),
  ]);
  if (service.error) throw service.error;
  if (staff.error) throw staff.error;
  if (!staff.data?.is_active)
    throw new ApiError('VALIDATION', 'That staff member is not available for bookings');
  const svc = service.data;
  if (!svc?.is_active) throw new ApiError('VALIDATION', 'That service is not available');
  if (svc.staff_mode === 'selected' && !svc.staff_services.some((s) => s.staff_id === req.staffId)) {
    throw new ApiError('VALIDATION', "That staff member doesn't offer this service");
  }

  const local = zonedParts(start, biz.timezone);
  const duration = svc.duration_mins + svc.buffer_mins;
  const end = new Date(start.getTime() + duration * MINUTE);

  let busyQuery = db
    .from('appointments')
    .select('id, starts_at, ends_at')
    .eq('staff_id', req.staffId)
    .in('status', [...BLOCKING_STATUSES])
    .lt('starts_at', new Date(end.getTime() + BUSY_WINDOW_MS).toISOString())
    .gt('ends_at', new Date(start.getTime() - BUSY_WINDOW_MS).toISOString());
  if (opts.ignoreId) busyQuery = busyQuery.neq('id', opts.ignoreId);

  const [weekHours, special, timeOff, busyRows] = await Promise.all([
    db
      .from('business_hours')
      .select('weekday, is_open, open_min, close_min')
      .eq('business_id', req.businessId)
      .then(must),
    db
      .from('special_days')
      .select('day, is_closed, open_min, close_min, note')
      .eq('business_id', req.businessId)
      .eq('day', local.date)
      .then(must),
    db
      .from('staff_time_off')
      .select('from_day, to_day')
      .eq('staff_id', req.staffId)
      .lte('from_day', local.date)
      .gte('to_day', local.date)
      .then(must),
    busyQuery.then(must),
  ]);

  const weekdays: WeekdayHours[] = Array.from({ length: 7 }, (_, d) => {
    const h = weekHours.find((r) => r.weekday === d);
    return h
      ? { isOpen: h.is_open, openMin: h.open_min, closeMin: h.close_min }
      : { isOpen: false, openMin: 0, closeMin: 0 };
  });
  const shop = bizFor(
    local.date,
    weekdays,
    special.map((s) => ({
      day: s.day,
      isClosed: s.is_closed,
      openMin: s.open_min,
      closeMin: s.close_min,
      note: s.note,
    })),
  );
  const rows = staff.data.staff_hours;
  const schedule: StaffWeekday[] | undefined =
    rows.length === 7
      ? [...rows]
          .sort((a, b) => a.weekday - b.weekday)
          .map((r) => ({ isWorking: r.is_working, startMin: r.start_min, endMin: r.end_min }))
      : undefined;
  const staffDay = staffWindow(
    local.date,
    schedule,
    timeOff.map((t) => ({ fromDay: t.from_day, toDay: t.to_day })),
  );
  // Busy ranges relative to this start in absolute time, so overlap math is exact across DST changes.
  const busy: Busy[] = busyRows.map((b) => ({
    start: local.minute + (Date.parse(b.starts_at) - start.getTime()) / MINUTE,
    end: local.minute + (Date.parse(b.ends_at) - start.getTime()) / MINUTE,
  }));

  return {
    check: validateBooking({ shop, staff: staffDay, busy, start: local.minute, duration }),
    startsAt: start.toISOString(),
    endsAt: end.toISOString(),
  };
}

/** `evaluateSlot` that throws the business error (SHOP_CLOSED, STAFF_OFF, OUTSIDE_HOURS, SLOT_TAKEN). */
export async function assertSlot(db: Db, req: SlotRequest, opts: { ignoreId?: string } = {}) {
  const res = await evaluateSlot(db, req, opts);
  if (Date.parse(res.startsAt) <= Date.now())
    throw new ApiError('VALIDATION', 'That time has already passed');
  if (!res.check.ok) {
    throw new ApiError(
      res.check.code,
      undefined,
      res.check.detail ? { details: { reason: res.check.detail } } : {},
    );
  }
  return res;
}
