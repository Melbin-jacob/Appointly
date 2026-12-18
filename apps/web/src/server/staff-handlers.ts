import 'server-only';

import { fromStaffDayHours } from '@appointly/db';
import { toTimeOff } from '@appointly/db';
import {
  type CreateTimeOffInput,
  type Membership,
  type StaffHours,
  staffHoursSchema,
  type TimeOff,
} from '@appointly/shared';
import { ApiError } from '@appointly/shared';

import { getStaff, listTimeOff } from './queries/staff';
import type { Db } from './supabase';

/** Shared by /staff/me/* (self) and /staff/:id/* (owner). RLS + RPC checks decide who may write. */

export async function readStaffHours(db: Db, m: Membership, staffId: string): Promise<StaffHours> {
  const staff = await getStaff(db, m.businessId, staffId);
  return staffHoursSchema.parse({ weekdays: staff.schedule });
}

export async function writeStaffHours(
  db: Db,
  m: Membership,
  staffId: string,
  body: StaffHours,
): Promise<StaffHours> {
  const { error } = await db.rpc('set_staff_hours', {
    p_staff_id: staffId,
    p_weekdays: body.weekdays.map((d) => {
      const { business_id: _b, staff_id: _s, ...row } = fromStaffDayHours(m.businessId, staffId, d);
      return row;
    }),
  });
  if (error) throw error;
  return readStaffHours(db, m, staffId);
}

export async function addTimeOff(
  db: Db,
  m: Membership,
  staffId: string,
  body: CreateTimeOffInput,
): Promise<TimeOff> {
  await getStaff(db, m.businessId, staffId); // 404 for staff outside the active business
  const { data, error } = await db
    .from('staff_time_off')
    .insert({
      business_id: m.businessId,
      staff_id: staffId,
      from_day: body.fromDay,
      to_day: body.toDay,
      reason: body.reason ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return toTimeOff(data);
}

export async function removeTimeOff(db: Db, staffId: string, timeOffId: string): Promise<void> {
  const { data, error } = await db
    .from('staff_time_off')
    .delete()
    .eq('id', timeOffId)
    .eq('staff_id', staffId)
    .select('id');
  if (error) throw error;
  if (data.length === 0) throw new ApiError('NOT_FOUND');
}

export { listTimeOff };
