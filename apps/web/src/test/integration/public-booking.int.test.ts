import { type AvailabilityResponse, type BookingSummary, zonedParts } from '@appointly/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { addStaff, admin, call, createShop, type Shop } from './harness';

// Capture outgoing email so the test can read the one-time code (D-14).
const outbox = vi.hoisted(() => [] as { to: string; text: string; kind: string }[]);
vi.mock('@/server/email', () => ({
  sendEmail: (m: { to: string; text: string; kind: string }) => {
    outbox.push(m);
    return Promise.resolve(true);
  },
}));

const verifyStart = await import('@/app/api/v1/public/verify/start/route');
const verifyCheck = await import('@/app/api/v1/public/verify/check/route');
const bookings = await import('@/app/api/v1/public/bookings/route');
const view = await import('@/app/api/v1/public/bookings/[id]/view/route');
const cancel = await import('@/app/api/v1/public/bookings/[id]/cancel/route');
const waitlist = await import('@/app/api/v1/public/waitlist/route');
const reviews = await import('@/app/api/v1/public/reviews/route');
const availability = await import('@/app/api/v1/public/businesses/[slug]/availability/route');

type Err = { error: { code: string } };

let shop: Shop;
let devonId: string;
let serviceId: string;
let monday: string;

function nextMonday(): string {
  for (let i = 3; i < 11; i++) {
    const date = zonedParts(new Date(Date.now() + i * 86_400_000), 'America/Toronto').date;
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 1) return date;
  }
  throw new Error('unreachable');
}

async function verify(email: string): Promise<string> {
  const start = await call(verifyStart.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, turnstileToken: 'dev' },
  });
  expect(start.status).toBe(204);
  const mail = outbox.filter((m) => m.to === email).at(-1);
  const code = /\b(\d{6})\b/.exec(mail?.text ?? '')?.[1] ?? '';
  const res = await call<{ verificationToken: string }>(verifyCheck.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, code },
  });
  expect(res.status).toBe(200);
  return res.body.verificationToken;
}

async function slots(): Promise<AvailabilityResponse['slots']> {
  const res = await call<AvailabilityResponse>(
    availability.GET,
    'GET',
    `/x?serviceId=${serviceId}&date=${monday}`,
    { params: { slug: shop.slug } },
  );
  return res.body.slots;
}

function bookingBody(start: string, email: string, verificationToken: string) {
  return {
    businessSlug: shop.slug,
    serviceId,
    staffId: devonId,
    start,
    customer: { name: 'Ana Client', email, phone: '+1 416 555 0199' },
    consent: { email: true, sms: false },
    verificationToken,
  };
}

beforeAll(async () => {
  shop = await createShop();
  devonId = (await addStaff(shop, 'Devon K.')).staffId;
  serviceId =
    (
      await admin
        .from('services')
        .insert({ business_id: shop.businessId, name: 'Haircut', duration_mins: 30, price: 35 })
        .select('id')
        .single()
    ).data?.id ?? '';
  monday = nextMonday();
});

describe('email verification (D-14)', () => {
  it('emails a code that can be traded once for a verification token', async () => {
    const email = `ver-${Date.now()}@example.com`;
    await call(verifyStart.POST, 'POST', '', {
      body: { businessSlug: shop.slug, email, turnstileToken: 'dev' },
    });
    const mail = outbox.at(-1);
    expect(mail).toMatchObject({ to: email, kind: 'verify-code' });
    const code = /\b(\d{6})\b/.exec(mail?.text ?? '')?.[1] ?? '';

    const wrong = await call<Err>(verifyCheck.POST, 'POST', '', {
      body: { businessSlug: shop.slug, email, code: code === '000000' ? '111111' : '000000' },
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe('VERIFICATION_REQUIRED');

    const ok = await call<{ verificationToken: string }>(verifyCheck.POST, 'POST', '', {
      body: { businessSlug: shop.slug, email, code },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.verificationToken).toMatch(/^v1\./);

    const again = await call(verifyCheck.POST, 'POST', '', {
      body: { businessSlug: shop.slug, email, code },
    });
    expect(again.status).toBe(422);
  });

  it('code requests are limited to 5 per minute per IP', async () => {
    const ip = '198.51.100.77';
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await call<Err>(verifyStart.POST, 'POST', '', {
        body: {
          businessSlug: shop.slug,
          email: `rl-${String(i)}-${String(Date.now())}@example.com`,
          turnstileToken: 'dev',
        },
        headers: { 'x-forwarded-for': ip },
      });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([204, 204, 204, 204, 204, 429]);
  });

  it('unknown businesses are 404', async () => {
    const res = await call<Err>(verifyStart.POST, 'POST', '', {
      body: { businessSlug: 'no-such-shop-xyz', email: 'a@example.com', turnstileToken: 'dev' },
    });
    expect(res.status).toBe(404);
  });
});

describe('public bookings', () => {
  it('books a verified request, replays retries and refuses a taken slot', async () => {
    const email = `ana-${Date.now()}@example.com`;
    const token = await verify(email);
    const first = (await slots())[0];
    expect(first).toBeDefined();
    const start = first?.start ?? '';

    const noKey = await call<Err>(bookings.POST, 'POST', '', { body: bookingBody(start, email, token) });
    expect(noKey.status).toBe(400);

    const unverified = await call<Err>(bookings.POST, 'POST', '', {
      body: bookingBody(start, 'someone-else@example.com', token),
      headers: { 'idempotency-key': 'k-unverified-1' },
    });
    expect(unverified.body.error.code).toBe('VERIFICATION_REQUIRED');

    const key = `k-${Date.now()}`;
    const created = await call<{ appointmentId: string; status: string; manageToken: string }>(
      bookings.POST,
      'POST',
      '',
      { body: bookingBody(start, email, token), headers: { 'idempotency-key': key } },
    );
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('pending');

    const row = await admin
      .from('appointments')
      .select('source, staff_id, manage_token_hash, customers(email, email_consent_at)')
      .eq('id', created.body.appointmentId)
      .single();
    expect(row.data).toMatchObject({ source: 'public', staff_id: devonId });
    expect(row.data?.manage_token_hash).not.toBe(created.body.manageToken);
    expect(row.data?.customers.email_consent_at).not.toBeNull();

    const replay = await call<{ appointmentId: string; manageToken: string }>(bookings.POST, 'POST', '', {
      body: bookingBody(start, email, token),
      headers: { 'idempotency-key': key },
    });
    expect(replay.status).toBe(201);
    expect(replay.body).toMatchObject({
      appointmentId: created.body.appointmentId,
      manageToken: created.body.manageToken,
    });

    expect((await slots()).map((s) => s.start)).not.toContain(start);

    const other = `bo-${Date.now()}@example.com`;
    const taken = await call<Err>(bookings.POST, 'POST', '', {
      body: bookingBody(start, other, await verify(other)),
      headers: { 'idempotency-key': `k2-${Date.now()}` },
    });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('SLOT_TAKEN');

    // Manage link: view, wrong token, cancel.
    const id = created.body.appointmentId;
    const seen = await call<BookingSummary>(view.POST, 'POST', '', {
      params: { id },
      body: { token: created.body.manageToken },
    });
    expect(seen.status).toBe(200);
    expect(seen.body).toMatchObject({ id, status: 'pending', staffName: 'Devon K.', canCancel: true });
    const bad = await call(view.POST, 'POST', '', {
      params: { id },
      body: { token: 'A'.repeat(43) },
    });
    expect(bad.status).toBe(404);

    const cancelled = await call(cancel.POST, 'POST', '', {
      params: { id },
      body: { token: created.body.manageToken, reason: 'Change of plans' },
    });
    expect(cancelled).toEqual({ status: 200, body: { status: 'cancelled', lateCancel: false } });
    expect((await slots()).map((s) => s.start)).toContain(start);
  });

  it('rejects times outside opening hours', async () => {
    const email = `oh-${Date.now()}@example.com`;
    const token = await verify(email);
    const sundayNoon = new Date(Date.parse(`${monday}T16:00:00Z`) - 86_400_000).toISOString();
    const res = await call<Err>(bookings.POST, 'POST', '', {
      body: bookingBody(sundayNoon, email, token),
      headers: { 'idempotency-key': `k3-${Date.now()}` },
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('SHOP_CLOSED');
  });
});

describe('waitlist and reviews', () => {
  it('joins the waitlist once per request', async () => {
    const email = `wl-${Date.now()}@example.com`;
    const body = {
      businessSlug: shop.slug,
      serviceId,
      dateFrom: monday,
      customer: { name: 'Wait Lister', email },
      verificationToken: await verify(email),
    };
    const a = await call<{ id: string }>(waitlist.POST, 'POST', '', { body });
    expect(a.status).toBe(201);
    const b = await call<{ id: string }>(waitlist.POST, 'POST', '', { body });
    expect(b.body.id).toBe(a.body.id);
    const unverified = await call<Err>(waitlist.POST, 'POST', '', {
      body: { ...body, verificationToken: 'v1.x.y' },
    });
    expect(unverified.body.error.code).toBe('VERIFICATION_REQUIRED');
  });

  it('reviews completed bookings only, once', async () => {
    const email = `rv-${Date.now()}@example.com`;
    const start = (await slots())[2]?.start ?? '';
    const created = await call<{ appointmentId: string; manageToken: string }>(bookings.POST, 'POST', '', {
      body: bookingBody(start, email, await verify(email)),
      headers: { 'idempotency-key': `k4-${Date.now()}` },
    });
    const review = {
      appointmentId: created.body.appointmentId,
      token: created.body.manageToken,
      rating: 5,
      comment: 'Great cut',
    };
    const early = await call<Err>(reviews.POST, 'POST', '', { body: review });
    expect(early.status).toBe(409);

    await admin.from('appointments').update({ status: 'completed' }).eq('id', created.body.appointmentId);
    const ok = await call<{ id: string }>(reviews.POST, 'POST', '', { body: review });
    expect(ok.status).toBe(201);
    const twice = await call<Err>(reviews.POST, 'POST', '', { body: review });
    expect(twice.status).toBe(409);
    const biz = await admin.from('businesses').select('total_reviews').eq('id', shop.businessId).single();
    expect(biz.data?.total_reviews).toBe(1);
  });
});
