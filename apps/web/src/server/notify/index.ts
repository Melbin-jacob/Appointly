import 'server-only';

import { BRAND, type Copy, DEFAULT_LOCALE, format, getCopy, isLocale, type Locale } from '@appointly/shared';
import { after } from 'next/server';

import { sendEmail } from '../email';
import { serverEnv } from '../env';
import { log } from '../log';
import { manageTokenFor } from '../public-tokens';
import { createAdminClient, type Db } from '../supabase';
import { userLocales } from './locales';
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
 * | rescheduled           | email + SMS*        | —                                                   |
 * | reassigned            | —                   | the newly assigned staff (owner if no account)      |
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
 * A declined, cancelled or expired booking also emails the matching waitlist entries (D-20).
 * Delivery is best effort: errors are logged with the event kind, never thrown into the caller's request.
 */

export type AppointmentEvent =
  | 'requested'
  | 'accepted'
  | 'declined'
  | 'cancelled_by_shop'
  | 'cancelled_by_customer'
  | 'rescheduled'
  | 'reassigned'
  | 'expired'
  | 'escalated'
  | 'showup_prompt'
  | 'reminder'
  | 'review_request';

const SELECT =
  'id, business_id, staff_id, starts_at, status, decision_note, cancel_reason, businesses(name, slug, timezone, address, owner_id, sms_enabled), staff(display_name, user_id), customers(name, email, phone, email_consent_at, sms_consent_at, locale), services(name)';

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
export async function claim(db: Db, key: string, businessId: string): Promise<boolean> {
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

/** Who gets the in-app row + push for an event (see the matrix above). */
function inboxRecipients(event: AppointmentEvent, assignee: string, ownerId: string): string[] {
  switch (event) {
    case 'requested':
    case 'cancelled_by_customer':
    case 'expired':
    case 'showup_prompt':
    case 'reassigned':
      return [assignee];
    case 'escalated':
      return [ownerId];
    default:
      return [];
  }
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
  // A reminder or a move belongs to one start time, and a reassignment to one staff member, so each later
  // change sends again while a retry of the same one does not.
  const key =
    event === 'reminder' || event === 'rescheduled'
      ? `${event}:${a.id}:${a.starts_at}`
      : event === 'reassigned'
        ? `${event}:${a.id}:${a.staff_id}`
        : `${event}:${a.id}`;
  if (!(await claim(db, key, a.business_id))) return;

  const appUrl = serverEnv().NEXT_PUBLIC_APP_URL;
  const link = new URL(`/book/${b.slug}/manage/${a.id}#${manageTokenFor(a.id)}`, appUrl).toString();
  const bookLink = new URL(`/book/${b.slug}`, appUrl).toString();
  const noteText =
    event === 'cancelled_by_shop' ? a.cancel_reason : event === 'rescheduled' ? null : a.decision_note;
  // Placeholders for one language: the date and the note line are worded per locale.
  const valuesFor = (locale: Locale) => ({
    name: a.customers.name,
    customer: a.customers.name,
    business: b.name,
    service: a.services.name,
    staff: a.staff.display_name,
    when: formatWhen(a.starts_at, b.timezone, locale),
    address: b.address,
    link,
    bookLink,
    note: noteText
      ? format(getCopy(locale).notify.customer.noteLine, { business: b.name, note: noteText })
      : '',
  });

  const assignee = a.staff.user_id ?? b.owner_id;
  // D-19: the customer gets the language they booked in (else the owner's); team members get their own.
  const saved = await userLocales(db, inboxRecipients(event, assignee, b.owner_id).concat(b.owner_id));
  const ownerLocale = saved.get(b.owner_id) ?? DEFAULT_LOCALE;
  const customerLocale = isLocale(a.customers.locale) ? a.customers.locale : ownerLocale;
  const customerValues = valuesFor(customerLocale);
  const c = getCopy(customerLocale).notify;

  const tasks: Promise<unknown>[] = [];
  const email = (pick: (m: Copy['notify']['customer']) => [string, string]) => {
    if (!a.customers.email) return;
    const [subject, body] = pick(c.customer);
    const r = renderEmail(subject, body, customerValues, customerLocale);
    tasks.push(sendEmail({ to: a.customers.email, ...r, kind: `appointment-${event}` }));
  };
  const sms = (pick: (m: Copy['notify']['sms']) => string) => {
    const to = smsRecipient({
      businessEnabled: b.sms_enabled,
      consented: a.customers.sms_consent_at !== null,
      phone: a.customers.phone,
    });
    if (to) tasks.push(sendSms(to, format(pick(c.sms), customerValues), `appointment-${event}`));
  };
  /** In-app row + push per recipient, worded in that person's saved language. */
  const inbox = (pick: (m: Copy['notify']['staff']) => [string, string]) => {
    const ids = [...new Set(inboxRecipients(event, assignee, b.owner_id))];
    if (ids.length === 0) return;
    const byLocale = new Map<Locale, string[]>();
    for (const id of ids) {
      const l = saved.get(id) ?? DEFAULT_LOCALE;
      byLocale.set(l, [...(byLocale.get(l) ?? []), id]);
    }
    for (const [locale, group] of byLocale) {
      const [title, body] = pick(getCopy(locale).notify.staff);
      const v = valuesFor(locale);
      const t = format(title, v);
      const m = format(body, v);
      tasks.push(
        (async () => {
          const { error } = await db.from('notifications').insert(
            group.map((recipient_user_id) => ({
              business_id: a.business_id,
              recipient_user_id,
              appointment_id: a.id,
              kind: event,
              title: t,
              body: m,
            })),
          );
          if (error) log('error', 'notification row insert failed', { kind: event, code: error.code });
          await sendPush(group, { title: t, body: m, data: { appointmentId: a.id, kind: event } }, db);
        })(),
      );
    }
  };

  switch (event) {
    case 'requested':
      email((m) => [m.requestedSubject, m.requestedBody]);
      inbox((m) => [m.requestedTitle, m.requestedBody]);
      break;
    case 'accepted':
      email((m) => [m.acceptedSubject, m.acceptedBody]);
      sms((m) => m.accepted);
      break;
    case 'declined':
      email((m) => [m.declinedSubject, m.declinedBody]);
      sms((m) => m.declined);
      break;
    case 'cancelled_by_shop':
      email((m) => [m.cancelledSubject, m.cancelledBody]);
      sms((m) => m.cancelled);
      break;
    case 'rescheduled':
      email((m) => [m.rescheduledSubject, m.rescheduledBody]);
      sms((m) => m.rescheduled);
      break;
    case 'reassigned':
      inbox((m) => [m.reassignedTitle, m.reassignedBody]);
      break;
    case 'cancelled_by_customer':
      inbox((m) => [m.cancelledTitle, m.cancelledBody]);
      break;
    case 'expired':
      email((m) => [m.expiredSubject, m.expiredBody]);
      inbox((m) => [m.expiredTitle, m.expiredBody]);
      break;
    case 'escalated':
      inbox((m) => [m.escalatedTitle, m.escalatedBody]);
      break;
    case 'showup_prompt':
      inbox((m) => [m.showupTitle, m.showupBody]);
      break;
    case 'reminder':
      email((m) => [m.reminderSubject, m.reminderBody]);
      sms((m) => m.reminder);
      break;
    case 'review_request':
      email((m) => [m.reviewSubject, m.reviewBody]);
      break;
  }
  if (FREES_TIME.has(event)) tasks.push(offerWaitlist(db, a, ownerLocale));
  await Promise.allSettled(tasks);
}

const FREES_TIME = new Set<AppointmentEvent>([
  'declined',
  'cancelled_by_shop',
  'cancelled_by_customer',
  'expired',
]);

/**
 * D-20: a freed time is emailed to every matching waitlist entry at once; the first to book gets it. The
 * database picks the entries (at most one offer each per day) and the booking page re-checks the time.
 */
async function offerWaitlist(
  db: Db,
  a: Awaited<ReturnType<typeof loadContext>>,
  ownerLocale: Locale,
): Promise<void> {
  const { data, error } = await db.rpc('claim_waitlist_offers', { p_appointment_id: a.id });
  if (error) {
    log('error', 'waitlist offer claim failed', { code: error.code });
    return;
  }
  const b = a.businesses;
  await Promise.allSettled(
    data.map((w) => {
      const locale = isLocale(w.locale) ? w.locale : ownerLocale;
      const link = new URL(`/book/${b.slug}`, serverEnv().NEXT_PUBLIC_APP_URL);
      link.search = new URLSearchParams({
        service: w.service_id,
        date: w.day,
        ...(w.staff_id ? { staff: w.staff_id } : {}),
      }).toString();
      const m = getCopy(locale).notify.customer;
      const values = {
        name: w.name,
        business: b.name,
        service: a.services.name,
        when: formatWhen(a.starts_at, b.timezone, locale),
        link: link.toString(),
      };
      return sendEmail({
        to: w.email,
        ...renderEmail(m.waitlistOfferSubject, m.waitlistOfferBody, values, locale),
        kind: 'waitlist-offer',
      });
    }),
  );
}

/** Trial ended (cron `trial-expiry`): owner email + in-app row + push, once per business. */
export async function notifyTrialEnded(
  t: { businessId: string; name: string; ownerId: string; ownerEmail: string | null },
  db: Db = createAdminClient(),
): Promise<void> {
  if (!(await claim(db, `trial_ended:${t.businessId}`, t.businessId))) return;
  const locale = (await userLocales(db, [t.ownerId])).get(t.ownerId) ?? DEFAULT_LOCALE;
  const o = getCopy(locale).notify.owner;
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
        ...renderEmail(o.trialEndedSubject, o.trialEndedEmail, values, locale),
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
