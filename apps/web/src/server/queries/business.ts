import 'server-only';

import {
  toBusinessDayHours,
  toBusinessProfile,
  toCancellationPolicy,
  toService,
  toSpecialDay,
} from '@appointly/db';
import {
  ApiError,
  type BusinessHours,
  type BusinessProfile,
  type CancellationPolicy,
  type Service,
  slotMinutesSchema,
  type SpecialDay,
} from '@appointly/shared';

import type { Db } from '../supabase';

/** Typed read helpers shared by route handlers (no raw SQL in routes — CLAUDE.md). All run as the caller. */

export async function getBusinessProfile(db: Db, businessId: string): Promise<BusinessProfile> {
  const { data, error } = await db.from('businesses').select('*').eq('id', businessId).maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError('BUSINESS_NOT_FOUND');
  return toBusinessProfile(data);
}

export async function getBusinessHours(db: Db, businessId: string): Promise<BusinessHours> {
  const [biz, hours] = await Promise.all([
    db.from('businesses').select('slot_minutes').eq('id', businessId).single(),
    db.from('business_hours').select('*').eq('business_id', businessId).order('weekday'),
  ]);
  if (biz.error) throw biz.error;
  if (hours.error) throw hours.error;
  return {
    slotMinutes: slotMinutesSchema.parse(biz.data.slot_minutes),
    weekdays: hours.data.map(toBusinessDayHours),
  };
}

export async function listSpecialDays(db: Db, businessId: string, fromDay?: string): Promise<SpecialDay[]> {
  let q = db.from('special_days').select('*').eq('business_id', businessId);
  if (fromDay) q = q.gte('day', fromDay);
  const { data, error } = await q.order('day');
  if (error) throw error;
  return data.map(toSpecialDay);
}

export async function getCancellationPolicy(db: Db, businessId: string): Promise<CancellationPolicy> {
  const { data, error } = await db
    .from('cancellation_policies')
    .select('*')
    .eq('business_id', businessId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError('NOT_FOUND');
  return toCancellationPolicy(data);
}

export async function listServices(
  db: Db,
  businessId: string,
  opts: { includeInactive: boolean; ids?: string[] },
): Promise<Service[]> {
  let q = db.from('services').select('*, staff_services(staff_id)').eq('business_id', businessId);
  if (!opts.includeInactive) q = q.eq('is_active', true);
  if (opts.ids) q = q.in('id', opts.ids);
  const { data, error } = await q.order('display_order').order('name');
  if (error) throw error;
  return data.map(({ staff_services, ...row }) =>
    toService(
      row,
      staff_services.map((s) => s.staff_id),
    ),
  );
}

export async function getService(db: Db, businessId: string, serviceId: string): Promise<Service> {
  const [svc] = await listServices(db, businessId, { includeInactive: true, ids: [serviceId] });
  if (!svc) throw new ApiError('NOT_FOUND');
  return svc;
}
