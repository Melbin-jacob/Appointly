import { type ApiClient, createApiClient } from '@appointly/shared';
import { expect, test } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

import { emailText, uniqueEmail } from './mailpit';

/**
 * Phase 2 gate: the whole booking → decision → show-up loop over real HTTP against `next start` and the local
 * Supabase stack (seed: Mike's Luxury). Uses the typed client, so every response is also schema-checked.
 * The only shortcut is time: the accepted booking is moved into the past with the service key, as if its start
 * had passed, so the show-up prompt becomes due.
 */
const BASE = 'http://localhost:3000';
const SLUG = 'mikes-luxury';
const DEMO_PASSWORD = 'demo-pass-2026';

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (see playwright.config.ts)`);
  return v;
}

async function signIn(email: string): Promise<ApiClient> {
  const res = await fetch(`${env('NEXT_PUBLIC_SUPABASE_URL')}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: DEMO_PASSWORD }),
  });
  expect(res.status, `sign in ${email}`).toBe(200);
  const { access_token: token } = (await res.json()) as { access_token: string };
  return createApiClient({ baseUrl: `${BASE}/api/v1`, getAccessToken: () => Promise.resolve(token) });
}

/** `YYYY-MM-DD` for `days` from today (UTC calendar; the availability call works in the business zone). */
function isoDay(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

test.describe('Phase 2 gate: booking → decision → show-up', () => {
  // HTTP only: one viewport is enough.
  test.skip(({ viewport }) => (viewport?.width ?? 0) < 600, 'API flow, runs once');

  test('customer books, staff accepts, staff records a no-show, owner sees reliability', async () => {
    const pub = createApiClient({ baseUrl: `${BASE}/api/v1` });
    const admin = createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), {
      auth: { persistSession: false },
    });

    // 1. Public page: business, a service Devon offers, the first free slot in the next two weeks.
    const page = await pub.call('public.business', { params: { slug: SLUG } });
    expect(page.business.acceptingBookings).toBe(true);
    const devon = page.staff.find((s) => s.displayName.startsWith('Devon'));
    if (!devon) throw new Error('seed staff Devon missing');
    const service = page.services.find((s) => devon.serviceIds.includes(s.id));
    if (!service) throw new Error('Devon offers no service');

    let start: string | undefined;
    for (let d = 1; d <= 14 && !start; d++) {
      const day = await pub.call('public.availability', {
        params: { slug: SLUG },
        query: { serviceId: service.id, staffId: devon.id, date: isoDay(d) },
      });
      start = day.slots[0]?.start;
    }
    if (!start) throw new Error('no free slot for Devon in the next 14 days');

    // 2. Email verification (D-14): the code arrives by email (Mailpit locally).
    const email = uniqueEmail('smoke');
    await pub.call('public.verifyStart', { body: { businessSlug: SLUG, email, turnstileToken: 'local' } });
    const codeMail = await emailText(email, 'booking code');
    const code = /\b(\d{6})\b/.exec(codeMail)?.[1];
    if (!code) throw new Error('no 6-digit code in the email');
    const { verificationToken } = await pub.call('public.verifyCheck', {
      body: { businessSlug: SLUG, email, code },
    });

    // 3. Book. The request is pending and addressed to Devon; the customer gets a "request received" email.
    const booking = await pub.call('public.createBooking', {
      idempotencyKey: crypto.randomUUID(),
      body: {
        businessSlug: SLUG,
        serviceId: service.id,
        staffId: devon.id,
        start,
        customer: { name: 'Smoke Test', email },
        consent: { email: true },
        verificationToken,
      },
    });
    expect(booking.status).toBe('pending');
    await emailText(email, 'Request received');

    // First come, first served: the slot is gone for the next customer.
    const after = await pub.call('public.availability', {
      params: { slug: SLUG },
      query: { serviceId: service.id, staffId: devon.id, date: start.slice(0, 10) },
    });
    expect(after.slots.map((s) => s.start)).not.toContain(start);

    // 4. Devon sees the request and accepts it; the customer is told.
    const devonApi = await signIn('devon@example.com');
    const pending = await devonApi.call('appointments.pendingMine');
    const request = pending.items.find((a) => a.id === booking.appointmentId);
    expect(request?.status).toBe('pending');
    const accepted = await devonApi.call('appointments.decide', {
      params: { id: booking.appointmentId },
      body: { accepted: true },
    });
    expect(accepted.appointment.status).toBe('accepted');
    await emailText(email, 'Confirmed');

    // The customer's manage link shows the confirmed booking.
    const view = await pub.call('public.viewBooking', {
      params: { id: booking.appointmentId },
      body: { token: booking.manageToken },
    });
    expect(view.status).toBe('accepted');

    // 5. Time passes: move the booking into the last 24 h (first free half-hour back from now).
    const durationMs = service.durationMins * 60_000;
    const base = Math.floor(Date.now() / 1_800_000) * 1_800_000;
    let moved = false;
    for (let k = 1; k <= 44 && !moved; k++) {
      const s = base - k * 1_800_000;
      const { error } = await admin
        .from('appointments')
        .update({ starts_at: new Date(s).toISOString(), ends_at: new Date(s + durationMs).toISOString() })
        .eq('id', booking.appointmentId);
      if (!error) moved = true;
      else expect(error.code, 'only overlaps may block the move').toBe('23P01');
    }
    expect(moved).toBe(true);

    // 6. The show-up cron prompts Devon (in-app notification) and the booking is due for an answer.
    const cron = await fetch(`${BASE}/api/cron/showup-prompts`, {
      headers: { authorization: `Bearer ${env('CRON_SECRET')}` },
    });
    expect(cron.status).toBe(200);
    expect(((await cron.json()) as { prompted: number }).prompted).toBeGreaterThanOrEqual(1);
    const due = await devonApi.call('appointments.showUpDue');
    expect(due.items.map((a) => a.id)).toContain(booking.appointmentId);
    const inbox = await devonApi.call('notifications.list', { query: { unreadOnly: true } });
    expect(inbox.items.some((n) => n.kind === 'showup_prompt')).toBe(true);

    // 7. Devon records a no-show; the client's reliability counts it, and it is no longer due.
    const shown = await devonApi.call('appointments.showUp', {
      params: { id: booking.appointmentId },
      body: { showed: false },
    });
    expect(shown.appointment.status).toBe('no_show');
    expect(shown.reliability.noShows).toBe(1);
    const dueAfter = await devonApi.call('appointments.showUpDue');
    expect(dueAfter.items.map((a) => a.id)).not.toContain(booking.appointmentId);

    // 8. The owner sees the same counter on the client record.
    const mikeApi = await signIn('mike@example.com');
    const client = await mikeApi.call('clients.get', { params: { id: shown.appointment.client.id } });
    expect(client.client.reliability.noShows).toBe(1);
    expect(client.client.recent.map((a) => a.status)).toContain('no_show');
  });
});
