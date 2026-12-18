import 'server-only';

import { z } from 'zod';

import { serverEnv } from '../env';
import { log } from '../log';
import { createAdminClient, type Db } from '../supabase';

/**
 * Expo push. Messages go out in chunks of 100; each accepted message returns a ticket that is stored and
 * checked for a receipt later (`checkPushReceipts`, run by cron). A token Expo reports as
 * `DeviceNotRegistered` (on the ticket or the receipt) is deleted, so dead devices stop costing requests.
 */

const SEND_URL = 'https://exp.host/--/api/v2/push/send';
const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
const CHUNK = 100;

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
}

const resultSchema = z.object({
  status: z.enum(['ok', 'error']),
  id: z.string().optional(),
  details: z.object({ error: z.string().optional() }).optional(),
});
const sendResponseSchema = z.object({ data: z.array(resultSchema) });
const receiptsResponseSchema = z.object({ data: z.record(z.string(), resultSchema) });

function headers(): Record<string, string> {
  const token = serverEnv().EXPO_ACCESS_TOKEN;
  return {
    accept: 'application/json',
    'content-type': 'application/json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function prune(db: Db, tokens: string[]): Promise<void> {
  if (tokens.length === 0) return;
  const { error } = await db.from('push_tokens').delete().in('expo_token', tokens);
  if (error) log('error', 'push token prune failed', { code: error.code });
  else log('info', 'push tokens pruned', { count: tokens.length });
}

/** Push to every device of these users. Best effort: failures are logged, never thrown. */
export async function sendPush(
  userIds: readonly string[],
  msg: PushMessage,
  db: Db = createAdminClient(),
): Promise<number> {
  if (userIds.length === 0) return 0;
  const { data: rows, error } = await db
    .from('push_tokens')
    .select('expo_token')
    .in('user_id', [...userIds]);
  if (error) {
    log('error', 'push token lookup failed', { code: error.code });
    return 0;
  }
  const tokens = rows.map((r) => r.expo_token);
  let sent = 0;
  for (let i = 0; i < tokens.length; i += CHUNK) {
    const chunk = tokens.slice(i, i + CHUNK);
    try {
      const res = await fetch(SEND_URL, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(
          chunk.map((to) => ({
            to,
            title: msg.title,
            body: msg.body,
            data: msg.data ?? {},
            sound: 'default',
          })),
        ),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        log('error', 'push send failed', { status: res.status });
        continue;
      }
      const parsed = sendResponseSchema.parse(await res.json());
      const tickets: { ticket_id: string; expo_token: string }[] = [];
      const dead: string[] = [];
      parsed.data.forEach((r, j) => {
        const to = chunk[j];
        if (!to) return;
        if (r.status === 'ok' && r.id) tickets.push({ ticket_id: r.id, expo_token: to });
        else if (r.details?.error === 'DeviceNotRegistered') dead.push(to);
      });
      sent += tickets.length;
      if (tickets.length) {
        const ins = await db.from('push_tickets').upsert(tickets, { ignoreDuplicates: true });
        if (ins.error) log('error', 'push ticket store failed', { code: ins.error.code });
      }
      await prune(db, dead);
    } catch (e) {
      log('error', 'push send failed', { cause: e instanceof Error ? e.name : typeof e });
    }
  }
  return sent;
}

/**
 * Receipt check (cron): tickets older than 15 min are looked up (≤ 1000 per run); dead tokens are pruned and
 * checked tickets deleted. Tickets older than a day are dropped unanswered (Expo keeps receipts ~24 h).
 */
export async function checkPushReceipts(
  db: Db = createAdminClient(),
  now = Date.now(),
): Promise<{ checked: number; pruned: number }> {
  await db
    .from('push_tickets')
    .delete()
    .lt('created_at', new Date(now - 86_400_000).toISOString());
  const { data: rows, error } = await db
    .from('push_tickets')
    .select('ticket_id, expo_token')
    .lt('created_at', new Date(now - 15 * 60_000).toISOString())
    .order('created_at')
    .limit(1000);
  if (error) throw error;
  if (rows.length === 0) return { checked: 0, pruned: 0 };

  const res = await fetch(RECEIPTS_URL, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ ids: rows.map((r) => r.ticket_id) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`push receipts failed: ${String(res.status)}`);
  const receipts = receiptsResponseSchema.parse(await res.json()).data;
  const dead = rows
    .filter((r) => receipts[r.ticket_id]?.details?.error === 'DeviceNotRegistered')
    .map((r) => r.expo_token);
  await prune(db, [...new Set(dead)]);
  // Tickets without a receipt yet stay for the next run.
  const done = rows.filter((r) => receipts[r.ticket_id]).map((r) => r.ticket_id);
  if (done.length) {
    const del = await db.from('push_tickets').delete().in('ticket_id', done);
    if (del.error) throw del.error;
  }
  return { checked: done.length, pruned: new Set(dead).size };
}
