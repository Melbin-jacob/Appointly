import 'server-only';

import { notifyMany, notifyTrialEnded } from '../notify';
import { checkPushReceipts } from '../notify/push';
import { createAdminClient, type Db } from '../supabase';

/**
 * Scheduled jobs (D-09) other than pending holds (`pending-holds.ts`). Each claims due rows in SQL (flag set
 * atomically, skip locked) and then notifies only what it claimed. Runs are bounded (MAX_BATCHES × BATCH) to
 * fit a short `maxDuration`; `more: true` means the next run continues.
 */

const BATCH = 200;
const MAX_BATCHES = 5;

type ClaimRpc = 'claim_due_reminders' | 'claim_showup_prompts';

async function drainClaims(db: Db, fn: ClaimRpc): Promise<{ ids: string[]; more: boolean }> {
  const ids: string[] = [];
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await db.rpc(fn, { p_limit: BATCH });
    if (error) throw error;
    ids.push(...data.map((r) => r.appointment_id));
    if (data.length < BATCH) return { ids, more: false };
  }
  return { ids, more: true };
}

/** Hourly: reminder email (+ SMS) for accepted bookings starting within 24 h. */
export async function runReminders(db: Db = createAdminClient()) {
  const { ids, more } = await drainClaims(db, 'claim_due_reminders');
  const { failed } = await notifyMany(
    ids.map((appointmentId) => ({ event: 'reminder' as const, appointmentId })),
  );
  return { reminded: ids.length, failed, more };
}

/** Every 5 min: push the assigned staff member to record whether the client showed up. */
export async function runShowupPrompts(db: Db = createAdminClient()) {
  const { ids, more } = await drainClaims(db, 'claim_showup_prompts');
  const { failed } = await notifyMany(
    ids.map((appointmentId) => ({ event: 'showup_prompt' as const, appointmentId })),
  );
  return { prompted: ids.length, failed, more };
}

/** Daily: ended trials become `restricted`; owners are told. */
export async function runTrialExpiry(db: Db = createAdminClient()) {
  let expired = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await db.rpc('expire_trials', { p_limit: BATCH });
    if (error) throw error;
    for (const b of data) {
      await notifyTrialEnded(
        { businessId: b.business_id, name: b.name, ownerId: b.owner_id, ownerEmail: b.owner_email },
        db,
      );
    }
    expired += data.length;
    if (data.length < BATCH) return { expired, more: false };
  }
  return { expired, more: true };
}

/** Daily: pending invites past their expiry become `expired`. */
export async function runExpireInvites(db: Db = createAdminClient()) {
  const { data, error } = await db.rpc('expire_staff_invites');
  if (error) throw error;
  return { expired: data };
}

/** Hourly: Expo push receipts; prunes devices that are gone. */
export async function runPushReceipts(db: Db = createAdminClient()) {
  let checked = 0;
  let pruned = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const r = await checkPushReceipts(db);
    checked += r.checked;
    pruned += r.pruned;
    if (r.checked < 1000) return { checked, pruned, more: false };
  }
  return { checked, pruned, more: true };
}
