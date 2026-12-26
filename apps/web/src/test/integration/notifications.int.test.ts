import { type AvailabilityResponse, type Notification, zonedParts } from '@appointly/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addListedStaff, addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

// SMS is configured for this file only (each test file runs in its own worker).
process.env.TWILIO_ACCOUNT_SID = 'AC_integration';
process.env.TWILIO_AUTH_TOKEN = 'integration-token';
process.env.TWILIO_FROM_NUMBER = '+15550000000';

const outbox = vi.hoisted(
  () => [] as { to: string; subject: string; text: string; html?: string; kind: string }[],
);
vi.mock('@/server/email', () => ({
  sendEmail: (m: { to: string; subject: string; text: string; html?: string; kind: string }) => {
    outbox.push(m);
    return Promise.resolve(true);
  },
}));

// Fake Expo and Twilio; everything else (Supabase) goes to the real local stack.
const pushes: { to: string; title: string }[] = [];
const texts: { to: string; body: string }[] = [];
const deadTokens = new Set<string>();
const receipts: Record<string, { status: string; details?: { error: string } }> = {};
const realFetch = globalThis.fetch;
const bodyText = (init?: RequestInit): string => (typeof init?.body === 'string' ? init.body : '');
vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url === 'https://exp.host/--/api/v2/push/send') {
    const msgs = JSON.parse(bodyText(init)) as { to: string; title: string }[];
    pushes.push(...msgs);
    return Response.json({
      data: msgs.map((m, i) =>
        deadTokens.has(m.to)
          ? { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok', id: `ticket-${String(Date.now())}-${String(i)}-${m.to}` },
      ),
    });
  }
  if (url === 'https://exp.host/--/api/v2/push/getReceipts') {
    const { ids } = JSON.parse(bodyText(init)) as { ids: string[] };
    return Response.json({
      data: Object.fromEntries(ids.filter((id) => receipts[id]).map((id) => [id, receipts[id]])),
    });
  }
  if (url.startsWith('https://api.twilio.com/')) {
    const form = init?.body instanceof URLSearchParams ? init.body : new URLSearchParams(bodyText(init));
    texts.push({ to: form.get('To') ?? '', body: form.get('Body') ?? '' });
    return Response.json({ sid: 'SM1' }, { status: 201 });
  }
  return realFetch(input, init);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const verifyStart = await import('@/app/api/v1/public/verify/start/route');
const verifyCheck = await import('@/app/api/v1/public/verify/check/route');
const publicBookings = await import('@/app/api/v1/public/bookings/route');
const publicCancel = await import('@/app/api/v1/public/bookings/[id]/cancel/route');
const availability = await import('@/app/api/v1/public/businesses/[slug]/availability/route');
const decision = await import('@/app/api/v1/appointments/[id]/decision/route');
const appointment = await import('@/app/api/v1/appointments/[id]/route');
const showUp = await import('@/app/api/v1/appointments/[id]/show-up/route');
const publicView = await import('@/app/api/v1/public/bookings/[id]/view/route');
const publicReview = await import('@/app/api/v1/public/reviews/route');
const notifications = await import('@/app/api/v1/notifications/route');
const readOne = await import('@/app/api/v1/notifications/[id]/read/route');
const devices = await import('@/app/api/v1/devices/route');
const deviceByToken = await import('@/app/api/v1/devices/[token]/route');
const { checkPushReceipts } = await import('@/server/notify/push');
const { runPendingHolds } = await import('@/server/jobs/pending-holds');

const TZ = 'America/Toronto';
let shop: Shop;
let devon: { user: TestUser; staffId: string };
let listedId: string;
let serviceId: string;
let day: string;

async function waitFor<T>(fn: () => T | Promise<T>, ok: (v: T) => boolean, ms = 5000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (ok(v) || Date.now() > until) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
}

function openDay(): string {
  for (let i = 3; i < 11; i++) {
    const date = zonedParts(new Date(Date.now() + i * 86_400_000), TZ).date;
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (dow >= 2 && dow <= 5) return date;
  }
  throw new Error('unreachable');
}

async function freeStart(staffId: string, n = 0): Promise<string> {
  const res = await call<AvailabilityResponse>(
    availability.GET,
    'GET',
    `/x?serviceId=${serviceId}&date=${day}&staffId=${staffId}`,
    { params: { slug: shop.slug } },
  );
  return res.body.slots[n]?.start ?? '';
}

/** A verified visitor books `staffId`; returns the booking id and manage token. */
async function book(
  staffId: string,
  email: string,
  opts: { sms?: boolean; phone?: string; n?: number } = {},
) {
  await call(verifyStart.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, turnstileToken: 'dev' },
  });
  const code = /\b(\d{6})\b/.exec(outbox.filter((m) => m.to === email).at(-1)?.text ?? '')?.[1] ?? '';
  const v = await call<{ verificationToken: string }>(verifyCheck.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, code },
  });
  const res = await call<{ appointmentId: string; manageToken: string }>(publicBookings.POST, 'POST', '', {
    body: {
      businessSlug: shop.slug,
      serviceId,
      staffId,
      start: await freeStart(staffId, opts.n ?? 0),
      customer: { name: 'Ana <b>Client</b>', email, ...(opts.phone ? { phone: opts.phone } : {}) },
      consent: { email: true, sms: opts.sms ?? false },
      verificationToken: v.body.verificationToken,
    },
    headers: { 'idempotency-key': `n-${String(Date.now())}-${Math.random().toString(36).slice(2)}` },
  });
  expect(res.status).toBe(201);
  return res.body;
}

const mail = (to: string, kind: string) => outbox.filter((m) => m.to === to && m.kind === kind);

beforeAll(async () => {
  shop = await createShop();
  devon = await addStaff(shop, 'Devon K.');
  listedId = await addListedStaff(shop, 'Walk-in Chair');
  serviceId =
    (
      await admin
        .from('services')
        .insert({ business_id: shop.businessId, name: 'Haircut', duration_mins: 30 })
        .select('id')
        .single()
    ).data?.id ?? '';
  day = openDay();
});

describe('devices', () => {
  it('registers, moves between users and unregisters', async () => {
    const token = `ExponentPushToken[move${String(Date.now())}]`;
    expect(
      (await call(devices.POST, 'POST', '', { as: devon.user, body: { expoToken: token, platform: 'ios' } }))
        .status,
    ).toBe(204);
    await call(devices.POST, 'POST', '', { as: shop.owner, body: { expoToken: token, platform: 'android' } });
    const row = await admin.from('push_tokens').select('user_id, platform').eq('expo_token', token).single();
    expect(row.data).toEqual({ user_id: shop.owner.id, platform: 'android' });

    const del = await call(deviceByToken.DELETE, 'DELETE', '', { as: shop.owner, params: { token } });
    expect(del.status).toBe(204);
    expect((await admin.from('push_tokens').select('id').eq('expo_token', token)).data).toEqual([]);
    const bad = await call(devices.POST, 'POST', '', {
      as: devon.user,
      body: { expoToken: 'nope', platform: 'ios' },
    });
    expect(bad.status).toBe(400);
  });
});

describe('booking lifecycle notifications', () => {
  it('a request notifies the customer by email and the assigned staff in-app + push', async () => {
    const token = `ExponentPushToken[devon${String(Date.now())}]`;
    await call(devices.POST, 'POST', '', { as: devon.user, body: { expoToken: token, platform: 'ios' } });
    const email = `n1-${String(Date.now())}@example.com`;
    const b = await book(devon.staffId, email);

    const got = await waitFor(
      () => mail(email, 'appointment-requested'),
      (m) => m.length > 0,
    );
    expect(got).toHaveLength(1);
    expect(got[0]?.subject).toBe('Request received: Haircut at Integration Cuts');
    expect(got[0]?.text).toContain(`/book/${shop.slug}/manage/${b.appointmentId}#${b.manageToken}`);
    expect(got[0]?.html).toContain('Ana &lt;b&gt;Client&lt;/b&gt;');

    const inbox = await waitFor(
      () =>
        call<{ items: Notification[] }>(notifications.GET, 'GET', '/x', {
          as: devon.user,
          businessId: shop.businessId,
        }),
      (r) => r.body.items.some((n) => n.appointmentId === b.appointmentId),
    );
    const n = inbox.body.items.find((x) => x.appointmentId === b.appointmentId);
    expect(n).toMatchObject({ kind: 'requested', title: 'New booking request', isRead: false });
    expect(pushes.some((p) => p.to === token && p.title === 'New booking request')).toBe(true);

    // The owner was not the addressee.
    const ownerInbox = await call<{ items: Notification[] }>(notifications.GET, 'GET', '/x', {
      as: shop.owner,
      businessId: shop.businessId,
    });
    expect(ownerInbox.body.items.some((x) => x.appointmentId === b.appointmentId)).toBe(false);

    // Read it; someone else's id is 404.
    const id = n?.id ?? '';
    expect(
      (await call(readOne.POST, 'POST', '', { as: devon.user, params: { id }, businessId: shop.businessId }))
        .status,
    ).toBe(204);
    expect(
      (await call(readOne.POST, 'POST', '', { as: shop.owner, params: { id }, businessId: shop.businessId }))
        .status,
    ).toBe(404);
    const unread = await call<{ items: Notification[] }>(notifications.GET, 'GET', '/x?unreadOnly=true', {
      as: devon.user,
      businessId: shop.businessId,
    });
    expect(unread.body.items.some((x) => x.id === id)).toBe(false);
  });

  it('accept emails and texts the customer once, even if the decision is repeated', async () => {
    await admin.from('businesses').update({ sms_enabled: true }).eq('id', shop.businessId);
    const email = `n2-${String(Date.now())}@example.com`;
    const b = await book(devon.staffId, email, { sms: true, phone: '+1 416 555 0123', n: 2 });
    for (let i = 0; i < 2; i++) {
      const res = await call(decision.POST, 'POST', '', {
        as: devon.user,
        params: { id: b.appointmentId },
        businessId: shop.businessId,
        body: { accepted: true, note: 'Bring photos' },
      });
      expect(res.status).toBe(200);
    }
    const got = await waitFor(
      () => mail(email, 'appointment-accepted'),
      (m) => m.length > 0,
    );
    await new Promise((r) => setTimeout(r, 300));
    expect(mail(email, 'appointment-accepted')).toHaveLength(1);
    expect(got[0]?.subject).toMatch(/^Confirmed: Haircut at Integration Cuts, /);
    expect(got[0]?.text).toContain('Note from Integration Cuts: Bring photos');
    expect(texts.filter((t) => t.to === '+14165550123')).toHaveLength(1);
    expect(texts.find((t) => t.to === '+14165550123')?.body).toMatch(/^Integration Cuts: confirmed Haircut/);
  });

  it('no SMS without consent', async () => {
    const email = `n3-${String(Date.now())}@example.com`;
    const b = await book(devon.staffId, email, { sms: false, phone: '+1 416 555 0177', n: 4 });
    await call(decision.POST, 'POST', '', {
      as: devon.user,
      params: { id: b.appointmentId },
      businessId: shop.businessId,
      body: { accepted: false },
    });
    await waitFor(
      () => mail(email, 'appointment-declined'),
      (m) => m.length > 0,
    );
    expect(texts.some((t) => t.to === '+14165550177')).toBe(false);
  });

  it('a request to staff without an account goes to the owner; a customer cancel tells them too', async () => {
    const email = `n4-${String(Date.now())}@example.com`;
    const b = await book(listedId, email);
    const owner = () =>
      call<{ items: Notification[] }>(notifications.GET, 'GET', '/x', {
        as: shop.owner,
        businessId: shop.businessId,
      });
    await waitFor(owner, (r) =>
      r.body.items.some((n) => n.appointmentId === b.appointmentId && n.kind === 'requested'),
    );

    await call(publicCancel.POST, 'POST', '', {
      params: { id: b.appointmentId },
      body: { token: b.manageToken },
    });
    const after = await waitFor(owner, (r) =>
      r.body.items.some((n) => n.appointmentId === b.appointmentId && n.kind === 'cancelled_by_customer'),
    );
    expect(after.body.items.find((n) => n.kind === 'cancelled_by_customer')?.title).toBe('Booking cancelled');
  });

  it('a move tells the customer the new time and a new staff member gets the booking, once each', async () => {
    const email = `n6-${String(Date.now())}@example.com`;
    const b = await book(listedId, email, { n: 1 });
    const start = await freeStart(devon.staffId, 6);
    for (let i = 0; i < 2; i++) {
      const res = await call(appointment.PATCH, 'PATCH', '', {
        as: shop.owner,
        params: { id: b.appointmentId },
        businessId: shop.businessId,
        body: { start, staffId: devon.staffId },
      });
      expect(res.status).toBe(200);
    }
    const moved = await waitFor(
      () => mail(email, 'appointment-rescheduled'),
      (m) => m.length > 0,
    );
    expect(moved[0]?.subject).toMatch(/^New time: Haircut at Integration Cuts, /);
    expect(moved[0]?.text).toContain('with Devon K. is now on');
    const inbox = await waitFor(
      () =>
        call<{ items: Notification[] }>(notifications.GET, 'GET', '/x', {
          as: devon.user,
          businessId: shop.businessId,
        }),
      (r) => r.body.items.some((n) => n.appointmentId === b.appointmentId && n.kind === 'reassigned'),
    );
    expect(inbox.body.items.find((n) => n.kind === 'reassigned')?.title).toBe('Booking assigned to you');
    await new Promise((r) => setTimeout(r, 300));
    expect(mail(email, 'appointment-rescheduled')).toHaveLength(1);
  });

  it('a cancelled time is offered to the waitlist once; booking it closes the entry (D-20)', async () => {
    const waiting = `w1-${String(Date.now())}@example.com`;
    const { data: c } = await admin
      .from('customers')
      .insert({ business_id: shop.businessId, name: 'Wait Wren', email: waiting })
      .select('id')
      .single();
    const { data: entry } = await admin
      .from('waitlist')
      .insert({
        business_id: shop.businessId,
        customer_id: c?.id ?? '',
        service_id: serviceId,
        date_from: day,
      })
      .select('id')
      .single();
    for (const n of [8, 9]) {
      const b = await book(devon.staffId, `w-${String(n)}-${String(Date.now())}@example.com`, { n });
      await call(publicCancel.POST, 'POST', '', {
        params: { id: b.appointmentId },
        body: { token: b.manageToken },
      });
    }
    const offers = await waitFor(
      () => mail(waiting, 'waitlist-offer'),
      (m) => m.length > 0,
    );
    await new Promise((r) => setTimeout(r, 300));
    expect(mail(waiting, 'waitlist-offer')).toHaveLength(1);
    expect(offers[0]?.subject).toMatch(/^A time opened at Integration Cuts: /);
    expect(offers[0]?.text).toContain(`/book/${shop.slug}?service=${serviceId}&date=${day}`);

    await book(devon.staffId, waiting, { n: 8 });
    const { data: after } = await admin
      .from('waitlist')
      .select('status')
      .eq('id', entry?.id ?? '')
      .single();
    expect(after?.status).toBe('booked');
  });

  it('an expired hold emails the customer (D-02)', async () => {
    const email = `n5-${String(Date.now())}@example.com`;
    const b = await book(devon.staffId, email, { n: 6 });
    // Booking fires its "requested" notification detached. Its `notifications` insert briefly holds a
    // key-share lock on the booking row (FK), and the job's FOR UPDATE SKIP LOCKED skips locked rows (in
    // production the next run picks it up). Let that notification land first, or the job may skip this hold.
    await waitFor(
      async () =>
        (await admin.from('notifications').select('id').eq('appointment_id', b.appointmentId)).data ?? [],
      (rows) => rows.length > 0,
    );
    await admin
      .from('appointments')
      .update({ hold_expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', b.appointmentId);
    await runPendingHolds();
    expect(mail(email, 'appointment-expired')).toHaveLength(1);
  });
});

describe('review request', () => {
  /** Move a booking into the past so the show-up question can be answered. */
  const moveToPast = async (id: string) => {
    const start = Date.now() - 2 * 3_600_000 - Math.floor(Math.random() * 3_600_000);
    await admin
      .from('appointments')
      .update({
        starts_at: new Date(start).toISOString(),
        ends_at: new Date(start + 30 * 60_000).toISOString(),
      })
      .eq('id', id);
  };
  const answer = (as: TestUser, id: string, showed: boolean) =>
    call(showUp.POST, 'POST', '', { as, params: { id }, businessId: shop.businessId, body: { showed } });

  it('a completed online booking gets one review email linking the manage page; the review then closes it', async () => {
    const email = `r1-${String(Date.now())}@example.com`;
    const b = await book(devon.staffId, email, { n: 8 });
    await call(decision.POST, 'POST', '', {
      as: devon.user,
      params: { id: b.appointmentId },
      businessId: shop.businessId,
      body: { accepted: true },
    });
    await moveToPast(b.appointmentId);
    expect((await answer(devon.user, b.appointmentId, true)).status).toBe(200);
    const got = await waitFor(
      () => mail(email, 'appointment-review_request'),
      (m) => m.length > 0,
    );
    expect(got[0]?.subject).toBe('How was your visit to Integration Cuts?');
    expect(got[0]?.text).toContain(`/book/${shop.slug}/manage/${b.appointmentId}#${b.manageToken}`);

    // The owner corrects the answer twice: still one email.
    await answer(shop.owner, b.appointmentId, false);
    await answer(shop.owner, b.appointmentId, true);
    await new Promise((r) => setTimeout(r, 300));
    expect(mail(email, 'appointment-review_request')).toHaveLength(1);

    const view = () =>
      call<{ canReview: boolean }>(publicView.POST, 'POST', '', {
        params: { id: b.appointmentId },
        body: { token: b.manageToken },
      });
    expect((await view()).body.canReview).toBe(true);
    const review = await call(publicReview.POST, 'POST', '', {
      body: { appointmentId: b.appointmentId, token: b.manageToken, rating: 5, comment: 'Great fade' },
    });
    expect(review.status).toBe(201);
    expect((await view()).body.canReview).toBe(false);
    const again = await call(publicReview.POST, 'POST', '', {
      body: { appointmentId: b.appointmentId, token: b.manageToken, rating: 1 },
    });
    expect(again.status).toBe(409);
  });

  it('no review email without email consent (a booking the shop entered) or for a no-show', async () => {
    const email = `r2-${String(Date.now())}@example.com`;
    const consenting = `r3-${String(Date.now())}@example.com`;
    // Two clients, so the second's consent cannot reach the first's review check, which runs in the background.
    const { data: customers } = await admin
      .from('customers')
      .insert([
        { business_id: shop.businessId, name: 'Walk-in Wes', email },
        {
          business_id: shop.businessId,
          name: 'Consenting Cy',
          email: consenting,
          email_consent_at: new Date().toISOString(),
        },
      ])
      .select('id, email');
    const idOf = (e: string) => customers?.find((c) => c.email === e)?.id ?? '';
    const start = Date.now() - 4 * 86_400_000; // clear of the first test's visit (same staff)
    const rows = [0, 1].map((i) => ({
      business_id: shop.businessId,
      customer_id: idOf(i === 0 ? email : consenting),
      staff_id: devon.staffId,
      service_id: serviceId,
      starts_at: new Date(start - i * 86_400_000).toISOString(),
      ends_at: new Date(start - i * 86_400_000 + 30 * 60_000).toISOString(),
      status: 'accepted',
    }));
    const { data: appts, error } = await admin.from('appointments').insert(rows).select('id');
    expect(error).toBeNull();
    const [showed, noShow] = appts ?? [];
    expect((await answer(devon.user, showed?.id ?? '', true)).status).toBe(200);

    // A consenting customer who did not show up gets nothing either.
    expect((await answer(devon.user, noShow?.id ?? '', false)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 500));
    expect(mail(email, 'appointment-review_request')).toHaveLength(0);
    expect(mail(consenting, 'appointment-review_request')).toHaveLength(0);
  });
});

describe('push hygiene', () => {
  it('prunes tokens Expo reports as gone, on the ticket and on the receipt', async () => {
    const dead = `ExponentPushToken[dead${String(Date.now())}]`;
    const later = `ExponentPushToken[later${String(Date.now())}]`;
    deadTokens.add(dead);
    await call(devices.POST, 'POST', '', { as: devon.user, body: { expoToken: dead, platform: 'ios' } });
    await call(devices.POST, 'POST', '', { as: devon.user, body: { expoToken: later, platform: 'android' } });
    const b = await book(devon.staffId, `n6-${String(Date.now())}@example.com`, { n: 8 });
    await waitFor(
      async () => (await admin.from('push_tokens').select('id').eq('expo_token', dead)).data ?? [],
      (rows) => rows.length === 0,
    );
    expect((await admin.from('push_tokens').select('id').eq('expo_token', dead)).data).toEqual([]);

    // The surviving token's ticket later comes back DeviceNotRegistered on its receipt.
    const tickets = await waitFor(
      async () => (await admin.from('push_tickets').select('ticket_id').eq('expo_token', later)).data ?? [],
      (rows) => rows.length > 0,
    );
    for (const t of tickets)
      receipts[t.ticket_id] = { status: 'error', details: { error: 'DeviceNotRegistered' } };
    const res = await checkPushReceipts(admin, Date.now() + 20 * 60_000);
    expect(res.pruned).toBeGreaterThanOrEqual(1);
    expect((await admin.from('push_tokens').select('id').eq('expo_token', later)).data).toEqual([]);
    expect((await admin.from('push_tickets').select('ticket_id').eq('expo_token', later)).data).toEqual([]);
    expect(b.appointmentId).toBeTruthy();
  });
});
