import 'server-only';

import {
  ApiError,
  type AvailabilityResponse,
  type MemberAvailabilityQuery,
  type Membership,
} from '@appointly/shared';

import { computeAvailability, loadAvailabilityInputs } from './public-availability';
import type { Db } from './supabase';

/**
 * Free start times for the admin booking form and staff reschedules: the public computation
 * (`packages/availability` via `computeAvailability`), for the caller's business. Staff only see their own
 * column. With `ignoreId`, that booking's own time counts as free (moving a booking within its slot).
 * Unlike the public page, it does not depend on online booking being open.
 */
export async function memberAvailability(
  db: Db,
  m: Membership,
  q: MemberAvailabilityQuery,
  now = Date.now(),
): Promise<AvailabilityResponse> {
  let staffId = q.staffId;
  if (m.role !== 'owner') {
    if (!m.staffId || (staffId && staffId !== m.staffId)) throw new ApiError('FORBIDDEN');
    staffId = m.staffId;
  }
  const biz = await db.from('businesses').select('slug').eq('id', m.businessId).maybeSingle();
  if (biz.error) throw biz.error;
  if (!biz.data) throw new ApiError('NOT_FOUND');
  const inputs = await loadAvailabilityInputs(db, biz.data.slug, q.serviceId, q.date, staffId);

  if (q.ignoreId) {
    const own = await db
      .from('appointments')
      .select('staff_id, starts_at, ends_at')
      .eq('id', q.ignoreId)
      .eq('business_id', m.businessId)
      .maybeSingle();
    if (own.error) throw own.error;
    if (!own.data) throw new ApiError('NOT_FOUND');
    const { staff_id, starts_at, ends_at } = own.data;
    // The EXCLUDE constraint means one staff member has at most one blocking booking at a given instant.
    const [s, e] = [Date.parse(starts_at), Date.parse(ends_at)];
    for (const st of inputs.staff) {
      if (st.id !== staff_id) continue;
      st.busy = st.busy.filter((b) => !(Date.parse(b.start) === s && Date.parse(b.end) === e));
    }
  }
  return computeAvailability(inputs, q.date, now);
}
