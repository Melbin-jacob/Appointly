import 'server-only';

import { toWaitlistEntry } from '@appointly/db';
import {
  ApiError,
  WAITLIST_VIEW_STATUSES,
  type WaitlistEntry,
  type WaitlistQuery,
  type WaitlistStatus,
} from '@appointly/shared';

import type { Db } from '../supabase';

const COLUMNS =
  'id, status, date_from, date_to, preferred_time, created_at, service_id, staff_id, customers(id, name, email, phone), services(name), staff(display_name)';
const LIMIT = 200;

/** Owner list (RLS: `waitlist_owner`): open entries by first wanted date; closed ones newest first. */
export async function listWaitlist(db: Db, businessId: string, q: WaitlistQuery): Promise<WaitlistEntry[]> {
  const { data, error } = await db
    .from('waitlist')
    .select(COLUMNS)
    .eq('business_id', businessId)
    .in('status', [...WAITLIST_VIEW_STATUSES[q.view]])
    .order(q.view === 'open' ? 'date_from' : 'created_at', { ascending: q.view === 'open' })
    .order('id')
    .limit(LIMIT);
  if (error) throw error;
  return data.map(toWaitlistEntry);
}

export async function setWaitlistStatus(
  db: Db,
  businessId: string,
  id: string,
  status: WaitlistStatus,
): Promise<WaitlistEntry> {
  const { data, error } = await db
    .from('waitlist')
    .update({ status })
    .eq('business_id', businessId)
    .eq('id', id)
    .select(COLUMNS);
  if (error) throw error;
  const row = data[0];
  if (!row) throw new ApiError('NOT_FOUND');
  return toWaitlistEntry(row);
}
