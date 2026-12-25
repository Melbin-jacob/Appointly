import { type Appointment, type AvailabilityResponse, zonedParts } from '@appointly/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

/**
 * Concurrency: requests that race for the same time must leave exactly one booking, with every loser told
 * SLOT_TAKEN (first come, first served, D-02). The EXCLUDE constraint is the final arbiter; these tests fire
 * real parallel requests through the route handlers against the local database.
 */

const outbox = vi.hoisted(() => [] as { to: string; text: string }[]);
vi.mock('@/server/email', () => ({
  sendEmail: (m: { to: string; text: string }) => {
    outbox.push(m);
    return Promise.resolve(true);
  },
}));

const verifyStart = await import('@/app/api/v1/public/verify/start/route');
const verifyCheck = await import('@/app/api/v1/public/verify/check/route');
const publicBookings = await import('@/app/api/v1/public/bookings/route');
const availability = await import('@/app/api/v1/public/businesses/[slug]/availability/route');
const appointments = await import('@/app/api/v1/appointments/route');
const byId = await import('@/app/api/v1/appointments/[id]/route');
const decision = await import('@/app/api/v1/appointments/[id]/decision/route');

type Err = { error: { code: string } };
const TZ = 'America/Toronto';
const RACERS = 8;

let shop: Shop;
let devon: { user: TestUser; staffId: string };
let serviceId: string;
let customerId: string;
let day: string;

/** A business-local weekday (Tue–Fri) at least 3 days out, so 9:00–18:00 is open. */
function openDay(): string {
  for (let i = 3; i < 11; i++) {
    const date = zonedParts(new Date(Date.now() + i * 86_400_000), TZ).date;
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (dow >= 2 && dow <= 5) return date;
  }
  throw new Error('unreachable');
}

async function freeStarts(): Promise<string[]> {
  const res = await call<AvailabilityResponse>(
    availability.GET,
    'GET',
    `/x?serviceId=${serviceId}&date=${day}&staffId=${devon.staffId}`,
    { params: { slug: shop.slug } },
  );
  return res.body.slots.map((s) => s.start);
}

async function verify(email: string): Promise<string> {
  await call(verifyStart.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, turnstileToken: 'dev' },
  });
  const code = /\b(\d{6})\b/.exec(outbox.filter((m) => m.to === email).at(-1)?.text ?? '')?.[1] ?? '';
  const res = await call<{ verificationToken: string }>(verifyCheck.POST, 'POST', '', {
    body: { businessSlug: shop.slug, email, code },
  });
  return res.body.verificationToken;
}

function publicBooking(start: string, email: string, verificationToken: string, key: string) {
  return call<{ appointmentId: string } & Err>(publicBookings.POST, 'POST', '', {
    body: {
      businessSlug: shop.slug,
      serviceId,
      staffId: devon.staffId,
      start,
      customer: { name: 'Racer', email },
      consent: { email: true },
      verificationToken,
    },
    headers: { 'idempotency-key': key },
  });
}

function ownerBooking(start: string, status: 'pending' | 'accepted' = 'accepted') {
  return call<{ appointment: Appointment } & Err>(appointments.POST, 'POST', '', {
    as: shop.owner,
    body: { customerId, staffId: devon.staffId, serviceId, start, status },
  });
}

async function liveBookingsAt(start: string): Promise<number> {
  const { count } = await admin
    .from('appointments')
    .select('id', { count: 'exact', head: true })
    .eq('staff_id', devon.staffId)
    .eq('starts_at', start)
    .in('status', ['pending', 'accepted', 'completed']);
  return count ?? -1;
}

function tally(statuses: number[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of statuses) out[String(s)] = (out[String(s)] ?? 0) + 1;
  return out;
}

beforeAll(async () => {
  shop = await createShop();
  devon = await addStaff(shop, 'Devon K.');
  serviceId =
    (
      await admin
        .from('services')
        .insert({ business_id: shop.businessId, name: 'Haircut', duration_mins: 30 })
        .select('id')
        .single()
    ).data?.id ?? '';
  customerId =
    (
      await admin
        .from('customers')
        .insert({ business_id: shop.businessId, name: 'Jordan P.', email: 'jordan-race@example.com' })
        .select('id')
        .single()
    ).data?.id ?? '';
  day = openDay();
});

describe('racing for one slot', () => {
  it(`${String(RACERS)} visitors book the same time at once: exactly one wins`, async () => {
    const start = (await freeStarts())[0] ?? '';
    const stamp = Date.now();
    const racers = await Promise.all(
      Array.from({ length: RACERS }, async (_, i) => {
        const email = `racer-${String(i)}-${String(stamp)}@example.com`;
        return { email, token: await verify(email) };
      }),
    );
    const results = await Promise.all(
      racers.map((r, i) => publicBooking(start, r.email, r.token, `race-${String(stamp)}-${String(i)}`)),
    );
    expect(tally(results.map((r) => r.status))).toEqual({ '201': 1, '409': RACERS - 1 });
    for (const r of results.filter((x) => x.status === 409)) expect(r.body.error.code).toBe('SLOT_TAKEN');
    expect(await liveBookingsAt(start)).toBe(1);
  });

  it('parallel retries with one Idempotency-Key all return the same booking', async () => {
    const start = (await freeStarts())[0] ?? '';
    const email = `retry-${String(Date.now())}@example.com`;
    const token = await verify(email);
    const key = `retry-${String(Date.now())}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () => publicBooking(start, email, token, key)),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.appointmentId)).size).toBe(1);
    expect(await liveBookingsAt(start)).toBe(1);
  });

  it('the owner and a visitor race: exactly one wins', async () => {
    const start = (await freeStarts())[0] ?? '';
    const email = `mixed-${String(Date.now())}@example.com`;
    const token = await verify(email);
    const results = await Promise.all([
      ownerBooking(start),
      publicBooking(start, email, token, `mixed-${String(Date.now())}`),
      ownerBooking(start),
    ]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    for (const r of results.filter((x) => x.status !== 201)) {
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('SLOT_TAKEN');
    }
    expect(await liveBookingsAt(start)).toBe(1);
  });
});

describe('racing state changes', () => {
  it('two bookings moved onto the same time at once: exactly one moves', async () => {
    const [a, b, target] = (await freeStarts()).slice(0, 3);
    const one = await ownerBooking(a ?? '');
    const two = await ownerBooking(b ?? '');
    const results = await Promise.all(
      [one, two].map((r) =>
        call<Err>(byId.PATCH, 'PATCH', '', {
          as: shop.owner,
          params: { id: r.body.appointment.id },
          body: { start: target },
        }),
      ),
    );
    expect(tally(results.map((r) => r.status))).toEqual({ '200': 1, '409': 1 });
    expect(results.find((r) => r.status === 409)?.body.error.code).toBe('SLOT_TAKEN');
    expect(await liveBookingsAt(target ?? '')).toBe(1);
  });

  it('owner accepts while the staff member declines: one decision sticks', async () => {
    const start = (await freeStarts())[0] ?? '';
    const pending = await ownerBooking(start, 'pending');
    const id = pending.body.appointment.id;
    const [accept, decline] = await Promise.all([
      call<{ appointment: Appointment }>(decision.POST, 'POST', '', {
        as: shop.owner,
        params: { id },
        body: { accepted: true },
      }),
      call<{ appointment: Appointment }>(decision.POST, 'POST', '', {
        as: devon.user,
        params: { id },
        body: { accepted: false },
      }),
    ]);
    expect([accept.status, decline.status].sort()).toEqual([200, 409]);
    const winner = accept.status === 200 ? 'accepted' : 'declined';
    const row = await admin.from('appointments').select('status').eq('id', id).single();
    expect(row.data?.status).toBe(winner);
  });
});
