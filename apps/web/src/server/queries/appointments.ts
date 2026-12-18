import 'server-only';

import { type Database, toAppointment } from '@appointly/db';
import { ApiError, type Appointment, type ListAppointmentsQuery } from '@appointly/shared';

import type { Db } from '../supabase';

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

const SELECT = '*, customers(id, name, phone, email)';

type Joined = Row<'appointments'> & { customers: Pick<Row<'customers'>, 'id' | 'name' | 'phone' | 'email'> };

/** Attach the client and their per-business reliability (one extra query for the whole page). */
async function hydrate(db: Db, businessId: string, rows: Joined[]): Promise<Appointment[]> {
  const ids = [...new Set(rows.map((r) => r.customer_id))];
  const { data: rel, error } = ids.length
    ? await db.from('client_reliability').select('*').eq('business_id', businessId).in('customer_id', ids)
    : { data: [], error: null };
  if (error) throw error;
  return rows.map((r) => {
    const { customers, ...row } = r;
    return toAppointment(
      row,
      customers,
      rel.find((x) => x.customer_id === r.customer_id),
    );
  });
}

// Cursor = base64url("<starts_at ISO>|<id>"), ordered by (starts_at, id).
function encodeCursor(r: { starts_at: string; id: string }): string {
  return Buffer.from(`${new Date(r.starts_at).toISOString()}|${r.id}`).toString('base64url');
}
function decodeCursor(c: string): { at: string; id: string } {
  const [at, id] = Buffer.from(c, 'base64url').toString().split('|');
  if (!at || !id || Number.isNaN(Date.parse(at)) || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new ApiError('VALIDATION', 'Invalid cursor');
  }
  return { at: new Date(at).toISOString(), id };
}

/** Owner: every booking; staff: their own (RLS). Ordered by start time (`order`, default ascending). */
export async function listAppointments(
  db: Db,
  businessId: string,
  q: ListAppointmentsQuery,
): Promise<{ items: Appointment[]; nextCursor: string | null }> {
  let query = db.from('appointments').select(SELECT).eq('business_id', businessId);
  if (q.status?.length) query = query.in('status', q.status);
  if (q.staffId) query = query.eq('staff_id', q.staffId);
  if (q.from) query = query.gte('starts_at', q.from);
  if (q.to) query = query.lt('starts_at', q.to);
  const ascending = q.order === 'asc';
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    const op = ascending ? 'gt' : 'lt';
    query = query.or(`starts_at.${op}."${c.at}",and(starts_at.eq."${c.at}",id.${op}.${c.id})`);
  }
  const { data, error } = await query
    .order('starts_at', { ascending })
    .order('id', { ascending })
    .limit(q.limit + 1);
  if (error) throw error;
  const pageRows = data.slice(0, q.limit);
  const last = pageRows.at(-1);
  return {
    items: await hydrate(db, businessId, pageRows),
    nextCursor: data.length > q.limit && last ? encodeCursor(last) : null,
  };
}

export async function getAppointment(db: Db, businessId: string, id: string): Promise<Appointment> {
  const { data, error } = await db
    .from('appointments')
    .select(SELECT)
    .eq('business_id', businessId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError('NOT_FOUND');
  const [appt] = await hydrate(db, businessId, [data]);
  if (!appt) throw new ApiError('NOT_FOUND');
  return appt;
}

/** The caller's own pending requests (staff), oldest hold first. */
export async function listPendingFor(db: Db, businessId: string, staffId: string): Promise<Appointment[]> {
  const { data, error } = await db
    .from('appointments')
    .select(SELECT)
    .eq('business_id', businessId)
    .eq('staff_id', staffId)
    .eq('status', 'pending')
    .order('hold_expires_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return hydrate(db, businessId, data);
}

/** Accepted, started ≥ 5 min ago, unanswered; the caller's own (last 14 days). */
export async function listShowUpDue(db: Db, businessId: string, staffId: string) {
  const now = Date.now();
  const { data, error } = await db
    .from('appointments')
    .select('id, starts_at, customers(name)')
    .eq('business_id', businessId)
    .eq('staff_id', staffId)
    .eq('status', 'accepted')
    .lte('starts_at', new Date(now - 5 * 60_000).toISOString())
    .gte('starts_at', new Date(now - 14 * 86_400_000).toISOString())
    .order('starts_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return data.map((r) => ({ id: r.id, clientName: r.customers.name, startsAt: r.starts_at }));
}
