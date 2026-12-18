import 'server-only';

import { toAppointment, toClientListItem, toClientNote } from '@appointly/db';
import {
  ApiError,
  type ClientDetail,
  type ClientListItem,
  type ClientNote,
  type Membership,
  type PaginationQuery,
} from '@appointly/shared';

import { type CsvCell, toCsv } from '../csv';
import type { Db } from '../supabase';

const CUSTOMER_COLUMNS = 'id, name, phone, email';

/** PostgREST quoted value: backslash and double quote escaped. */
function quoted(v: string): string {
  return `"${v.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

/**
 * Search text → quoted ilike pattern. The text is kept as typed (commas, quotes and parens are safe inside a
 * quoted PostgREST value); LIKE wildcards are escaped so they match literally, and `*` (PostgREST's wildcard
 * alias) is dropped.
 */
function searchPattern(q: string): string | null {
  const t = q.replaceAll('*', ' ').trim();
  return t ? quoted(`%${t.replace(/[\\%_]/g, (c) => `\\${c}`)}%`) : null;
}

function encodeCursor(name: string, id: string): string {
  return Buffer.from(JSON.stringify([name, id])).toString('base64url');
}
function decodeCursor(c: string): { name: string; id: string } {
  try {
    const v: unknown = JSON.parse(Buffer.from(c, 'base64url').toString());
    if (
      Array.isArray(v) &&
      typeof v[0] === 'string' &&
      typeof v[1] === 'string' &&
      /^[0-9a-f-]{36}$/i.test(v[1])
    ) {
      return { name: v[0], id: v[1] };
    }
  } catch {
    // fall through
  }
  throw new ApiError('VALIDATION', 'Invalid cursor');
}

/** Reliability, tags and block flags for a page of customers (three queries, any page size). */
async function decorate(
  db: Db,
  m: Membership,
  customers: { id: string; name: string; phone: string | null; email: string | null }[],
): Promise<ClientListItem[]> {
  const ids = customers.map((c) => c.id);
  if (ids.length === 0) return [];
  const [rel, tags, blocked] = await Promise.all([
    db.from('client_reliability').select('*').eq('business_id', m.businessId).in('customer_id', ids),
    db.from('client_tags').select('customer_id, tag').eq('business_id', m.businessId).in('customer_id', ids),
    // Owner-only table: staff get no rows (and do not need the flag).
    m.role === 'owner'
      ? db
          .from('blocked_clients')
          .select('customer_id')
          .eq('business_id', m.businessId)
          .in('customer_id', ids)
      : Promise.resolve({ data: [] as { customer_id: string }[], error: null }),
  ]);
  if (rel.error) throw rel.error;
  if (tags.error) throw tags.error;
  if (blocked.error) throw blocked.error;
  const blockedIds = new Set(blocked.data.map((b) => b.customer_id));
  return customers.map((c) =>
    toClientListItem(c, {
      reliability: rel.data.find((r) => r.customer_id === c.id),
      tags: tags.data.filter((t) => t.customer_id === c.id).map((t) => t.tag),
      isBlocked: blockedIds.has(c.id),
    }),
  );
}

/** Owner: every client; staff: clients they have served (RLS). Ordered by name, searchable. */
export async function listClients(
  db: Db,
  m: Membership,
  q: PaginationQuery & { q?: string | undefined },
): Promise<{ items: ClientListItem[]; nextCursor: string | null }> {
  let query = db.from('customers').select(CUSTOMER_COLUMNS).eq('business_id', m.businessId);
  const pattern = q.q ? searchPattern(q.q) : null;
  if (pattern) query = query.or(`name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`);
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    query = query.or(`name.gt.${quoted(c.name)},and(name.eq.${quoted(c.name)},id.gt.${c.id})`);
  }
  const { data, error } = await query
    .order('name', { ascending: true })
    .order('id', { ascending: true })
    .limit(q.limit + 1);
  if (error) throw error;
  const rows = data.slice(0, q.limit);
  const last = rows.at(-1);
  return {
    items: await decorate(db, m, rows),
    nextCursor: data.length > q.limit && last ? encodeCursor(last.name, last.id) : null,
  };
}

async function getCustomer(db: Db, businessId: string, id: string) {
  const { data, error } = await db
    .from('customers')
    .select(CUSTOMER_COLUMNS)
    .eq('business_id', businessId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiError('NOT_FOUND');
  return data;
}

/** Detail: reliability, tags, notes (newest 50) and history (latest 20 the caller can see). */
export async function getClient(db: Db, m: Membership, id: string): Promise<ClientDetail> {
  const customer = await getCustomer(db, m.businessId, id);
  const [[item], notes, history, block] = await Promise.all([
    decorate(db, m, [customer]),
    db
      .from('client_notes')
      .select('*')
      .eq('business_id', m.businessId)
      .eq('customer_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
    db
      .from('appointments')
      .select('*')
      .eq('business_id', m.businessId)
      .eq('customer_id', id)
      .order('starts_at', { ascending: false })
      .limit(20),
    m.role === 'owner'
      ? db
          .from('blocked_clients')
          .select('reason')
          .eq('business_id', m.businessId)
          .eq('customer_id', id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (notes.error) throw notes.error;
  if (history.error) throw history.error;
  if (block.error) throw block.error;
  if (!item) throw new ApiError('NOT_FOUND');
  return {
    ...item,
    notes: notes.data.map(toClientNote),
    recent: history.data.map((a) => {
      const { client: _client, ...rest } = toAppointment(a, customer, null);
      return rest;
    }),
    blockedReason: block.data?.reason ?? null,
  };
}

export async function addClientNote(
  db: Db,
  m: Membership,
  userId: string,
  id: string,
  note: string,
): Promise<ClientNote> {
  await getCustomer(db, m.businessId, id);
  const { data, error } = await db
    .from('client_notes')
    .insert({ business_id: m.businessId, customer_id: id, note, created_by: userId })
    .select('*')
    .single();
  if (error) throw error;
  return toClientNote(data);
}

export async function setClientTags(
  db: Db,
  businessId: string,
  id: string,
  tags: string[],
): Promise<string[]> {
  const { data, error } = await db.rpc('set_client_tags', {
    p_business_id: businessId,
    p_customer_id: id,
    p_tags: tags,
  });
  if (error) throw error;
  return data;
}

export async function blockClient(
  db: Db,
  businessId: string,
  userId: string,
  id: string,
  reason: string | null,
) {
  await getCustomer(db, businessId, id);
  // Insert if absent, then set the reason (re-blocking updates it). The owner has no UPDATE on the keys.
  const ins = await db
    .from('blocked_clients')
    .upsert({ business_id: businessId, customer_id: id }, { ignoreDuplicates: true });
  if (ins.error) throw ins.error;
  const upd = await db
    .from('blocked_clients')
    .update({ reason, blocked_by: userId, blocked_at: new Date().toISOString() })
    .eq('business_id', businessId)
    .eq('customer_id', id);
  if (upd.error) throw upd.error;
}

export async function unblockClient(db: Db, businessId: string, id: string) {
  await getCustomer(db, businessId, id);
  const { error } = await db
    .from('blocked_clients')
    .delete()
    .eq('business_id', businessId)
    .eq('customer_id', id);
  if (error) throw error;
}

// ── CSV exports (owner; PIPEDA / Law 25 data portability) ──────────────────────────────────────────
const EXPORT_PAGE = 1000;
const EXPORT_MAX_ROWS = 100_000;

async function allPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const out: T[] = [];
  for (let from = 0; from < EXPORT_MAX_ROWS; from += EXPORT_PAGE) {
    const { data, error } = await fetchPage(from, from + EXPORT_PAGE - 1);
    if (error) throw error instanceof Error ? error : new ApiError('INTERNAL');
    out.push(...(data ?? []));
    if (!data || data.length < EXPORT_PAGE) return out;
  }
  throw new ApiError('PAYLOAD_TOO_LARGE', 'Export too large; contact support');
}

export async function exportClientsCsv(db: Db, m: Membership): Promise<string> {
  const customers = await allPages((from, to) =>
    db
      .from('customers')
      .select('id, name, email, phone, created_at, email_consent_at, sms_consent_at')
      .eq('business_id', m.businessId)
      .order('created_at')
      .order('id')
      .range(from, to),
  );
  const rows: CsvCell[][] = [];
  for (let i = 0; i < customers.length; i += 200) {
    const chunk = customers.slice(i, i + 200);
    const decorated = await decorate(db, m, chunk);
    chunk.forEach((c, j) => {
      const d = decorated[j];
      rows.push([
        c.id,
        c.name,
        c.email,
        c.phone,
        d?.reliability.total,
        d?.reliability.noShows,
        d?.reliability.lateCancels,
        d?.reliability.lastVisit,
        d?.tags.join('; '),
        d?.isBlocked,
        c.email_consent_at,
        c.sms_consent_at,
        c.created_at,
      ]);
    });
  }
  return toCsv(
    [
      'id',
      'name',
      'email',
      'phone',
      'visits',
      'no_shows',
      'late_cancels',
      'last_visit',
      'tags',
      'blocked',
      'email_consent_at',
      'sms_consent_at',
      'created_at',
    ],
    rows,
  );
}

export async function exportAppointmentsCsv(db: Db, m: Membership): Promise<string> {
  const appts = await allPages((from, to) =>
    db
      .from('appointments')
      .select(
        'id, starts_at, ends_at, status, source, note, late_cancel, cancel_reason, created_at, customers(id, name, email, phone), staff(display_name), services(name)',
      )
      .eq('business_id', m.businessId)
      .order('starts_at')
      .order('id')
      .range(from, to),
  );
  return toCsv(
    [
      'id',
      'start',
      'end',
      'status',
      'source',
      'staff',
      'service',
      'client_id',
      'client_name',
      'client_email',
      'client_phone',
      'note',
      'late_cancel',
      'cancel_reason',
      'created_at',
    ],
    appts.map((a) => [
      a.id,
      a.starts_at,
      a.ends_at,
      a.status,
      a.source,
      a.staff.display_name,
      a.services.name,
      a.customers.id,
      a.customers.name,
      a.customers.email,
      a.customers.phone,
      a.note,
      a.late_cancel,
      a.cancel_reason,
      a.created_at,
    ]),
  );
}
