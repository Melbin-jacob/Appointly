import 'server-only';

import { BRAND, en, format } from '@appointly/shared';
import { after } from 'next/server';

import { sendEmail } from '../email';
import { serverEnv } from '../env';
import { log } from '../log';
import { manageTokenFor } from '../public-tokens';
import { createAdminClient, type Db } from '../supabase';
import { sendPush } from './push';
import { sendSms, smsRecipient } from './sms';
import { formatWhen, renderEmail } from './templates';

/**
 * Notifications service (PRD §2.1 matrix, D-02, D-08). One entry point per appointment event; it loads what
 * it needs with the secret key, records the event once (`notification_events`) and fans out:
 *
 * | event                 | customer            | staff / owner (row + push)                          |
 * |-----------------------|---------------------|-----------------------------------------------------|
 * | requested             | email               | assigned staff (owner if the staff has no account)  |
 * | accepted / declined   | email + SMS*        | —                                                   |
 * | cancelled_by_shop     | email + SMS*        | —                                                   |
 * | cancelled_by_customer | —                   | assigned staff (owner if no account)                |
 * | expired               | email               | assigned staff (owner if no account)                |
 * | escalated             | —                   | owner                                               |
 * | showup_prompt         | —                   | assigned staff (owner if no account)                |
 * | reminder              | email + SMS*        | —                                                   |
 * | review_request        | email**             | —                                                   |
 *
 * *SMS only when the business has the add-on, the customer consented and the number is E.164.
 * **Once per visit, when it is completed, only if the customer gave email consent (online booking) and has
 * not reviewed it yet; it links to the manage page, which carries the star rating.
 * Delivery is best effort: errors are logged with the event kind, never thrown into the caller's request.
 */

export type AppointmentEvent =
  | 'requested'
  | 'accepted'
  | 'declined'
  | 'cancelled_by_shop'
  | 'cancelled_by_customer'
  | 'expired'
  | 'escalated'
  | 'showup_prompt'
  | 'reminder'
  | 'review_request';

const SELECT =
  'id, business_id, starts_at, status, decision_note, cancel_reason, businesses(name, slug, timezone, address, owner_id, sms_enabled), staff(display_name, user_id), customers(name, email, phone, email_consent_at, sms_consent_at), services(name)';

async function loadContext(db: Db, appointmentId: string) {
  const { data, error } = await db.from('appointments').select(SELECT).eq('id', appointmentId).single();
  if (error) throw error;
  return data;
}

/** A review request goes only for a completed visit, to a consenting customer, before any review of it. */
async function wantsReviewRequest(
  db: Db,
  a: { id: string; status: string; customers: { email: string | null; email_consent_at: string | null } },
): Promise<boolean> {
  if (a.status !== 'completed' || !a.customers.email || a.customers.email_consent_at === null) return false;
  const { count, error } = await db
    .from('reviews')
    .select('id', { count: 'exact', head: true })
    .eq('appointment_id', a.id);
  if (error) throw error;
  return count === 0;
}

/** Claim the event; false when it was already dispatched (retry, rerun, repeated no-op decision). */
async function claim(db: Db, key: string, businessId: string): Promise<boolean> {
  const { data, error } = await db
    .from('notification_events')
    .upsert(
      { dedupe_key: key, business_id: businessId },
      { onConflict: 'dedupe_key', ignoreDuplicates: true },
    )
    .select('dedupe_key');
  if (error) throw error;
  return data.length > 0;
}

export async function notifyAppointment(
  event: AppointmentEvent,
  appointmentId: string,
  db: Db = createAdminClient(),
): Promise<void> {
  const a = await loadContext(db, appointmentId);
  const b = a.businesses;
  // Checked before claiming, so a corrected answer (no-show → showed) can still send it once.
  if (event === 'review_request' && !(await wantsReviewRequest(db, a))) return;
  // A reminder belongs to one start time: a rescheduled booking gets its own.
  const key = event === 'reminder' ? `reminder:${a.id}:${a.starts_at}` : `${event}:${a.id}`;
  if (!(await claim(db, key, a.business_id))) return;

  const appUrl = serverEnv().NEXT_PUBLIC_APP_URL;
  const when = formatWhen(a.starts_at, b.timezone);
  const link = new URL(`/book/${b.slug}/manage/${a.id}#${manageTokenFor(a.id)}`, appUrl).toString();
  const bookLink = new URL(`/book/${b.slug}`, appUrl).toString();
  const noteText = event === 'cancelled_by_shop' ? a.cancel_reason : a.decision_note;
  const values = {
    name: a.customers.name,
    customer: a.customers.name,
    business: b.name,
    service: a.services.name,
    staff: a.staff.display_name,
    when,
    address: b.address,
    link,
    bookLink,
    note: noteText ? format(en.notify.customer.noteLine, { business: b.name, note: noteText }) : '',
  };

  const tasks: Promise<unknown>[] = [];
  const c = en.notify.customer;
  const email = (subject: string, body: string) => {
    if (!a.customers.email) return;
    const r = renderEmail(subject, body, values);
    tasks.push(sendEmail({ to: a.customers.email, ...r, kind: `appointment-${event}` }));
  };
  const sms = (template: string) => {
    const to = smsRecipient({
      businessEnabled: b.sms_enabled,
      consented: a.customers.sms_consent_at !== null,
      phone: a.customers.phone,
    });
    if (to) tasks.push(sendSms(to, format(template, values), `appointment-${event}`));
  };
  const inbox = (userIds: (string | null)[], title: string, body: string) => {
    const ids = [...new Set(userIds.filter((u): u is string => u !== null))];
    if (ids.length === 0) return;
    const t = format(title, values);
    const m = format(body, values);
    tasks.push(
      (async () => {
        const { error } = await db.from('notifications').insert(
          ids.map((recipient_user_id) => ({
            business_id: a.business_id,
            recipient_user_id,
            appointment_id: a.id,
            kind: event,
            title: t,
            body: m,
          })),
        );
        if (error) log('error', 'notification row insert failed', { kind: event, code: error.code });
        await sendPush(ids, { title: t, body: m, data: { appointmentId: a.id, kind: event } }, db);
      })(),
    );
  };
  const assignee = a.staff.user_id ?? b.owner_id;
  const s = en.notify.staff;

  switch (event) {
    case 'requested':
      email(c.requestedSubject, c.requestedBody);
      inbox([assignee], s.requestedTitle, s.requestedBody);
      break;
    case 'accepted':
      email(c.acceptedSubject, c.acceptedBody);
      sms(en.notify.sms.accepted);
      break;
    case 'declined':
      email(c.declinedSubject, c.declinedBody);
      sms(en.notify.sms.declined);
      break;
    case 'cancelled_by_shop':
      email(c.cancelledSubject, c.cancelledBody);
      sms(en.notify.sms.cancelled);
      break;
    case 'cancelled_by_customer':
      inbox([assignee], s.cancelledTitle, s.cancelledBody);
      break;
    case 'expired':
      email(c.expiredSubject, c.expiredBody);
      inbox([assignee], s.expiredTitle, s.expiredBody);
      break;
    case 'escalated':
      inbox([b.owner_id], s.escalatedTitle, s.escalatedBody);
      break;
    case 'showup_prompt':
      inbox([assignee], s.showupTitle, s.showupBody);
      break;
    case 'reminder':
      email(c.reminderSubject, c.reminderBody);
      sms(en.notify.sms.reminder);
      break;
    case 'review_request':
      email(c.reviewSubject, c.reviewBody);
      break;
  }
  await Promise.allSettled(tasks);
}

/** Trial ended (cron `trial-expiry`): owner email + in-app row + push, once per business. */
export async function notifyTrialEnded(
  t: { businessId: string; name: string; ownerId: string; ownerEmail: string | null },
  db: Db = createAdminClient(),
): Promise<void> {
  if (!(await claim(db, `trial_ended:${t.businessId}`, t.businessId))) return;
  const o = en.notify.owner;
  const values = {
    business: t.name,
    product: BRAND.name,
    link: new URL('/admin/billing', serverEnv().NEXT_PUBLIC_APP_URL).toString(),
  };
  const title = format(o.trialEndedTitle, values);
  const body = format(o.trialEndedBody, values);
  const tasks: Promise<unknown>[] = [];
  if (t.ownerEmail) {
    tasks.push(
      sendEmail({
        to: t.ownerEmail,
        ...renderEmail(o.trialEndedSubject, o.trialEndedEmail, values),
        kind: 'trial-ended',
      }),
    );
  }
  tasks.push(
    (async () => {
      const { error } = await db.from('notifications').insert({
        business_id: t.businessId,
        recipient_user_id: t.ownerId,
        kind: 'trial_ended',
        title,
        body,
      });
      if (error) log('error', 'notification row insert failed', { kind: 'trial_ended', code: error.code });
      await sendPush([t.ownerId], { title, body, data: { kind: 'trial_ended' } }, db);
    })(),
  );
  await Promise.allSettled(tasks);
}

/** Loggable error summary: code + message (Postgres / PostgREST errors are plain objects). */
function describe(e: unknown): { code?: string; cause: string } {
  if (typeof e === 'object' && e !== null) {
    const code = 'code' in e && typeof e.code === 'string' ? e.code : undefined;
    const message = 'message' in e && typeof e.message === 'string' ? e.message.slice(0, 200) : 'unknown';
    return code ? { code, cause: message } : { cause: message };
  }
  return { cause: typeof e };
}

/** Notify without failing or slowing the caller: after the response (Next `after`), else in the background. */
export function notifyLater(event: AppointmentEvent, appointmentId: string): void {
  const run = () =>
    notifyAppointment(event, appointmentId).catch((e: unknown) => {
      log('error', 'notification failed', { kind: event, ...describe(e) });
    });
  try {
    after(run);
  } catch {
    // Outside a request scope (scripts, tests): run detached.
    void run();
  }
}

/** Notify many events with bounded concurrency (cron jobs), awaiting completion. */
export async function notifyMany(
  events: { event: AppointmentEvent; appointmentId: string }[],
  concurrency = 8,
): Promise<{ failed: number }> {
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < events.length) {
      const e = events[next++];
      if (!e) return;
      try {
        await notifyAppointment(e.event, e.appointmentId);
      } catch (err) {
        failed++;
        log('error', 'notification failed', { kind: e.event, ...describe(err) });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, events.length) }, worker));
  return { failed };
}
