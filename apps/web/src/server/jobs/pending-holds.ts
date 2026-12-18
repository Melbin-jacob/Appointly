import 'server-only';

import { log } from '../log';
import { notifyMany } from '../notify';
import { createAdminClient, type Db } from '../supabase';

export interface HoldEvent {
  appointmentId: string;
  businessId: string;
  staffId: string;
  customerId: string;
  startsAt: string;
}

export interface PendingHoldsResult {
  escalated: HoldEvent[];
  expired: HoldEvent[];
  /** True when the batch cap was hit and work remains for the next run. */
  more: boolean;
}

const BATCH = 200;
const MAX_BATCHES = 5;

type Rpc = 'escalate_pending_holds' | 'expire_pending_holds';

async function drain(db: Db, fn: Rpc): Promise<{ events: HoldEvent[]; more: boolean }> {
  const events: HoldEvent[] = [];
  for (let i = 0; i < MAX_BATCHES; i++) {
    const { data, error } = await db.rpc(fn, { p_limit: BATCH });
    if (error) throw error;
    for (const r of data) {
      events.push({
        appointmentId: r.appointment_id,
        businessId: r.business_id,
        staffId: r.staff_id,
        customerId: r.customer_id,
        startsAt: r.starts_at,
      });
    }
    if (data.length < BATCH) return { events, more: false };
  }
  return { events, more: true };
}

/**
 * D-02 hold job (cron `pending-holds`, every 5 min): escalate requests unanswered for 12 h to the owner, then
 * expire lapsed holds (freeing the slot). Safe to run twice or concurrently: the SQL only touches rows still
 * in the source state and skips locked rows. Bounded per run so it fits a short `maxDuration`.
 * Owner / customer notifications for the returned events go through the notifications service.
 */
export async function runPendingHolds(db: Db = createAdminClient()): Promise<PendingHoldsResult> {
  const esc = await drain(db, 'escalate_pending_holds');
  const exp = await drain(db, 'expire_pending_holds');
  const result = { escalated: esc.events, expired: exp.events, more: esc.more || exp.more };
  // After the state changes are committed: owner escalations, customer expiry emails (D-02).
  const { failed } = await notifyMany([
    ...result.escalated.map((e) => ({ event: 'escalated' as const, appointmentId: e.appointmentId })),
    ...result.expired.map((e) => ({ event: 'expired' as const, appointmentId: e.appointmentId })),
  ]);
  log('info', 'pending-holds run', {
    escalated: result.escalated.length,
    expired: result.expired.length,
    more: result.more,
    notifyFailed: failed,
  });
  return result;
}
