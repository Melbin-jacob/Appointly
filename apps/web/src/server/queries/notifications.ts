import 'server-only';

import { toNotification } from '@appointly/db';
import { ApiError, type Notification, type NotificationsQuery } from '@appointly/shared';

import type { Db } from '../supabase';

// Cursor = base64url("<created_at ISO>|<id>"), ordered newest first by (created_at, id).
function encodeCursor(r: { created_at: string; id: string }): string {
  return Buffer.from(`${new Date(r.created_at).toISOString()}|${r.id}`).toString('base64url');
}
function decodeCursor(c: string): { at: string; id: string } {
  const [at, id] = Buffer.from(c, 'base64url').toString().split('|');
  if (!at || !id || Number.isNaN(Date.parse(at)) || !/^[0-9a-f-]{36}$/i.test(id)) {
    throw new ApiError('VALIDATION', 'Invalid cursor');
  }
  return { at: new Date(at).toISOString(), id };
}

/** The caller's own notifications in the active business (RLS: recipient only), newest first. */
export async function listNotifications(
  db: Db,
  userId: string,
  businessId: string,
  q: NotificationsQuery,
): Promise<{ items: Notification[]; nextCursor: string | null }> {
  let query = db
    .from('notifications')
    .select('*')
    .eq('recipient_user_id', userId)
    .eq('business_id', businessId);
  if (q.unreadOnly) query = query.eq('is_read', false);
  if (q.cursor) {
    const c = decodeCursor(q.cursor);
    query = query.or(`created_at.lt."${c.at}",and(created_at.eq."${c.at}",id.lt.${c.id})`);
  }
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(q.limit + 1);
  if (error) throw error;
  const rows = data.slice(0, q.limit);
  const last = rows.at(-1);
  return {
    items: rows.map(toNotification),
    nextCursor: data.length > q.limit && last ? encodeCursor(last) : null,
  };
}

/** Mark one of the caller's notifications read; 404 when it is not theirs (RLS hides it). */
export async function markNotificationRead(db: Db, userId: string, id: string): Promise<void> {
  const { data, error } = await db
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id)
    .eq('recipient_user_id', userId)
    .select('id');
  if (error) throw error;
  if (data.length === 0) throw new ApiError('NOT_FOUND');
}
