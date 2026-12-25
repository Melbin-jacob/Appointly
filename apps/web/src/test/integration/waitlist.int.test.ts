import type { WaitlistEntry } from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

const list = await import('@/app/api/v1/waitlist/route');
const one = await import('@/app/api/v1/waitlist/[id]/route');

let shop: Shop;
let rival: Shop;
let devon: { user: TestUser; staffId: string };
let entryId: string;
let serviceId: string;

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [shop, rival] = await Promise.all([createShop(), createShop()]);
  devon = await addStaff(shop);
  const svc = await admin
    .from('services')
    .insert({ business_id: shop.businessId, name: 'Fade' })
    .select('id')
    .single();
  serviceId = svc.data?.id ?? '';
  const { data: customers } = await admin
    .from('customers')
    .insert([
      { business_id: shop.businessId, name: 'Later Lee', email: 'later@example.com' },
      { business_id: shop.businessId, name: 'Soon Sam', email: 'soon@example.com', phone: '+1 416 555 0100' },
    ])
    .select('id, name');
  const later = customers?.find((c) => c.name === 'Later Lee')?.id ?? '';
  const soon = customers?.find((c) => c.name === 'Soon Sam')?.id ?? '';
  const { data: rows } = await admin
    .from('waitlist')
    .insert([
      { business_id: shop.businessId, customer_id: later, date_from: day(9) },
      {
        business_id: shop.businessId,
        customer_id: soon,
        service_id: serviceId,
        staff_id: devon.staffId,
        date_from: day(3),
        date_to: day(5),
        preferred_time: 'Mornings',
      },
    ])
    .select('id, customer_id');
  entryId = rows?.find((r) => r.customer_id === soon)?.id ?? '';
});

describe('GET /waitlist', () => {
  it('lists open entries for the owner, earliest wanted date first, with customer, service and staff', async () => {
    const res = await call<{ items: WaitlistEntry[] }>(list.GET, 'GET', '/api/v1/waitlist', {
      as: shop.owner,
      businessId: shop.businessId,
    });
    expect(res.status).toBe(200);
    expect(res.body.items.map((e) => e.customer.name)).toEqual(['Soon Sam', 'Later Lee']);
    expect(res.body.items[0]).toMatchObject({
      status: 'waiting',
      serviceName: 'Fade',
      staffName: 'Devon K.',
      preferredTime: 'Mornings',
      dateTo: day(5),
      customer: { email: 'soon@example.com', phone: '+1 416 555 0100' },
    });
  });

  it('is owner-only: staff get 403, another shop sees none of it', async () => {
    const staff = await call(list.GET, 'GET', '/api/v1/waitlist', {
      as: devon.user,
      businessId: shop.businessId,
    });
    expect(staff.status).toBe(403);
    const other = await call<{ items: WaitlistEntry[] }>(list.GET, 'GET', '/api/v1/waitlist', {
      as: rival.owner,
      businessId: rival.businessId,
    });
    expect(other.body.items).toEqual([]);
    const foreign = await call(list.GET, 'GET', '/api/v1/waitlist', {
      as: rival.owner,
      businessId: shop.businessId,
    });
    expect(foreign.status).toBe(403);
  });
});

describe('PATCH /waitlist/:id', () => {
  it('marks an entry contacted, then removed; removed entries move to the closed view', async () => {
    const contacted = await call<{ entry: WaitlistEntry }>(
      one.PATCH,
      'PATCH',
      `/api/v1/waitlist/${entryId}`,
      {
        as: shop.owner,
        businessId: shop.businessId,
        params: { id: entryId },
        body: { status: 'notified' },
      },
    );
    expect(contacted.status).toBe(200);
    expect(contacted.body.entry.status).toBe('notified');

    await call(one.PATCH, 'PATCH', `/api/v1/waitlist/${entryId}`, {
      as: shop.owner,
      businessId: shop.businessId,
      params: { id: entryId },
      body: { status: 'expired' },
    });
    const open = await call<{ items: WaitlistEntry[] }>(list.GET, 'GET', '/api/v1/waitlist', {
      as: shop.owner,
      businessId: shop.businessId,
    });
    expect(open.body.items.map((e) => e.id)).not.toContain(entryId);
    const closed = await call<{ items: WaitlistEntry[] }>(list.GET, 'GET', '/api/v1/waitlist?view=closed', {
      as: shop.owner,
      businessId: shop.businessId,
    });
    expect(closed.body.items.map((e) => e.id)).toEqual([entryId]);
  });

  it("is 404 for another shop's entry and rejects unknown statuses or extra keys", async () => {
    const foreign = await call(one.PATCH, 'PATCH', `/api/v1/waitlist/${entryId}`, {
      as: rival.owner,
      businessId: rival.businessId,
      params: { id: entryId },
      body: { status: 'waiting' },
    });
    expect(foreign.status).toBe(404);
    for (const body of [{ status: 'gone' }, { status: 'waiting', businessId: rival.businessId }]) {
      const bad = await call(one.PATCH, 'PATCH', `/api/v1/waitlist/${entryId}`, {
        as: shop.owner,
        businessId: shop.businessId,
        params: { id: entryId },
        body,
      });
      expect(bad.status).toBe(400);
    }
  });
});
