import { type AvailabilityResponse, type PublicBusiness, zonedParts } from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, type Shop } from './harness';

const page = await import('@/app/api/v1/public/businesses/[slug]/route');
const availability = await import('@/app/api/v1/public/businesses/[slug]/availability/route');

let shop: Shop;
let devonId: string;
let serviceId: string;

/** Next business-local Monday at least 3 days out. */
function nextMonday(): string {
  for (let i = 3; i < 11; i++) {
    const date = zonedParts(new Date(Date.now() + i * 86_400_000), 'America/Toronto').date;
    if (new Date(`${date}T12:00:00Z`).getUTCDay() === 1) return date;
  }
  throw new Error('unreachable');
}

beforeAll(async () => {
  shop = await createShop();
  devonId = (await addStaff(shop, 'Devon K.')).staffId;
  await admin.from('staff').update({ email: 'devon-private@example.com' }).eq('id', devonId);
  serviceId =
    (
      await admin
        .from('services')
        .insert({ business_id: shop.businessId, name: 'Haircut', duration_mins: 30, price: 35 })
        .select('id')
        .single()
    ).data?.id ?? '';
});

describe('public booking page', () => {
  it('is readable anonymously, without private data, with CORS for the widget', async () => {
    const res = await call<PublicBusiness>(page.GET, 'GET', '', {
      params: { slug: shop.slug.toUpperCase() },
    });
    expect(res.status).toBe(200);
    expect(res.body.business).toMatchObject({
      slug: shop.slug,
      acceptingBookings: true,
      timezone: 'America/Toronto',
    });
    expect(res.body.services).toEqual([
      expect.objectContaining({ id: serviceId, price: 35, durationMins: 30 }),
    ]);
    expect(res.body.staff).toEqual([expect.objectContaining({ id: devonId, serviceIds: [serviceId] })]);
    expect(JSON.stringify(res.body)).not.toContain('devon-private');
    expect(res.body.hours.weekdays).toHaveLength(7);

    const raw = await page.GET(new (await import('next/server')).NextRequest('http://localhost:3000/x'), {
      params: Promise.resolve({ slug: shop.slug }),
    });
    expect(raw.headers.get('access-control-allow-origin')).toBe('*');
    expect(page.OPTIONS().status).toBe(204);
  });

  it('unknown shops are 404', async () => {
    const res = await call<{ error: { code: string } }>(page.GET, 'GET', '', {
      params: { slug: 'no-such-shop-xyz' },
    });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('BUSINESS_NOT_FOUND');
  });
});

describe('public availability', () => {
  it('lists free starts and hides booked time', async () => {
    const mon = nextMonday();
    const before = await call<AvailabilityResponse>(
      availability.GET,
      'GET',
      `/x?serviceId=${serviceId}&date=${mon}`,
      { params: { slug: shop.slug } },
    );
    expect(before.status).toBe(200);
    expect(before.body.status).toBe('ok');
    expect(before.body.slots).toHaveLength(18); // 9:00–17:30 every 30 min
    const first = before.body.slots[0];
    expect(first && zonedParts(new Date(first.start), 'America/Toronto')).toEqual({ date: mon, minute: 540 });

    const cust = await admin
      .from('customers')
      .insert({ business_id: shop.businessId, name: 'X' })
      .select('id')
      .single();
    await admin.from('appointments').insert({
      business_id: shop.businessId,
      customer_id: cust.data?.id ?? '',
      staff_id: devonId,
      service_id: serviceId,
      starts_at: first?.start ?? '',
      ends_at: new Date(Date.parse(first?.start ?? '') + 30 * 60_000).toISOString(),
      status: 'pending',
    });
    const after = await call<AvailabilityResponse>(
      availability.GET,
      'GET',
      `/x?serviceId=${serviceId}&date=${mon}`,
      {
        params: { slug: shop.slug },
      },
    );
    expect(after.body.slots).toHaveLength(17);
    expect(after.body.slots.map((s) => s.start)).not.toContain(first?.start);
  });

  it('reports closed days and validates the query', async () => {
    const sun = new Date(Date.parse(`${nextMonday()}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const closed = await call<AvailabilityResponse>(
      availability.GET,
      'GET',
      `/x?serviceId=${serviceId}&date=${sun}`,
      {
        params: { slug: shop.slug },
      },
    );
    expect(closed.body).toMatchObject({ status: 'closed', slots: [] });
    const bad = await call(availability.GET, 'GET', `/x?serviceId=nope&date=${sun}`, {
      params: { slug: shop.slug },
    });
    expect(bad.status).toBe(400);
  });
});
