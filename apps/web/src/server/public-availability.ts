import 'server-only';

import { bizFor, type Busy, freeStarts, staffWindow, validateBooking } from '@appointly/availability';
import { type AvailabilityInputs, toAvailabilityInputs } from '@appointly/db';
import { ApiError, type AvailabilityResponse, zonedParts, zonedToUtc } from '@appointly/shared';

import type { Db } from './supabase';

const DAY_MS = 86_400_000;

export async function loadAvailabilityInputs(
  db: Db,
  slug: string,
  serviceId: string,
  date: string,
  staffId?: string,
): Promise<AvailabilityInputs> {
  const { data, error } = await db.rpc('public_availability_inputs', {
    p_slug: slug,
    p_service_id: serviceId,
    p_date: date,
    ...(staffId ? { p_staff_id: staffId } : {}),
  });
  if (error) throw error;
  return toAvailabilityInputs(data);
}

/** Whole days from `a` to `b` (both `YYYY-MM-DD`). */
function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** A busy instant → wall-clock minutes relative to `date` (negative = the day before, > 1440 = after). */
function wallMinute(instant: string, date: string, tz: string): number {
  const p = zonedParts(new Date(instant), tz);
  return p.minute + dayDiff(date, p.date) * 1440;
}

function dayContext(inputs: AvailabilityInputs, date: string) {
  const shop = bizFor(date, inputs.weekdays, inputs.specialDay ? [inputs.specialDay] : []);
  const staff = inputs.staff.map((s) => ({
    id: s.id,
    day: staffWindow(date, s.week ?? undefined, s.off ? [{ fromDay: date, toDay: date }] : []),
    busy: s.busy.map<Busy>((b) => ({
      start: wallMinute(b.start, date, inputs.timezone),
      end: wallMinute(b.end, date, inputs.timezone),
    })),
  }));
  return { shop, staff };
}

/**
 * Free start times for one business-local date. With no staff chosen, slots from every eligible staff member
 * are merged (one per start time), preferring whoever is least busy that day. Past times are dropped.
 */
export function computeAvailability(
  inputs: AvailabilityInputs,
  date: string,
  now = Date.now(),
): AvailabilityResponse {
  const { shop, staff } = dayContext(inputs, date);
  if (!shop.on) return { date, status: 'closed', note: shop.note ?? null, slots: [] };

  const byMinute = new Map<number, { staffId: string; afterBooking: boolean }>();
  let anyWorking = false;
  const ordered = [...staff].sort((a, b) => a.busy.length - b.busy.length);
  for (const s of ordered) {
    const r = freeStarts({
      shop,
      slot: inputs.slotMinutes,
      duration: inputs.durationMins,
      staff: s.day,
      busy: s.busy,
    });
    if (r.kind !== 'ok') continue;
    anyWorking = true;
    const after = new Set(r.afterBooking);
    for (const m of r.starts) {
      if (!byMinute.has(m)) byMinute.set(m, { staffId: s.id, afterBooking: after.has(m) });
    }
  }
  if (!anyWorking && staff.length > 0)
    return { date, status: 'staff_off', note: shop.note ?? null, slots: [] };

  const slots = [...byMinute.entries()]
    .sort(([a], [b]) => a - b)
    .map(([m, v]) => ({ start: zonedToUtc(date, m, inputs.timezone), ...v }))
    .filter((s) => s.start.getTime() > now)
    .map((s) => ({ start: s.start.toISOString(), staffId: s.staffId, afterBooking: s.afterBooking }));
  return { date, status: 'ok', note: shop.note ?? null, slots };
}

/**
 * Server-side re-validation of a public booking (never trust the slot list the browser had). Returns the
 * business id and the exact instants to store; throws SUBSCRIPTION_INACTIVE / SHOP_CLOSED / STAFF_OFF /
 * OUTSIDE_HOURS / SLOT_TAKEN / VALIDATION. The EXCLUDE constraint still settles races.
 */
export async function validatePublicSlot(
  db: Db,
  req: { slug: string; serviceId: string; staffId: string; start: string },
): Promise<{ businessId: string; startsAt: string; endsAt: string }> {
  const start = new Date(req.start);
  if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) {
    throw new ApiError('VALIDATION', 'That time has already passed');
  }
  let inputs = await loadAvailabilityInputs(
    db,
    req.slug,
    req.serviceId,
    start.toISOString().slice(0, 10),
    req.staffId,
  );
  const local = zonedParts(start, inputs.timezone);
  if (local.date !== start.toISOString().slice(0, 10)) {
    inputs = await loadAvailabilityInputs(db, req.slug, req.serviceId, local.date, req.staffId);
  }
  if (!inputs.acceptingBookings) throw new ApiError('SUBSCRIPTION_INACTIVE');
  const { shop, staff } = dayContext(inputs, local.date);
  const s = staff.find((x) => x.id === req.staffId);
  if (!s) throw new ApiError('VALIDATION', "That staff member doesn't offer this service");

  const check = validateBooking({
    shop,
    staff: s.day,
    busy: s.busy,
    start: local.minute,
    duration: inputs.durationMins,
  });
  if (!check.ok)
    throw new ApiError(check.code, undefined, check.detail ? { details: { reason: check.detail } } : {});
  return {
    businessId: inputs.businessId,
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + inputs.durationMins * 60_000).toISOString(),
  };
}
