import type {
  BusinessHours,
  BusinessProfile,
  CancellationPolicy,
  Service,
  SpecialDay,
} from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addListedStaff, addStaff, call, createShop, type Shop, type TestUser } from './harness';

const business = await import('@/app/api/v1/business/route');
const hours = await import('@/app/api/v1/business/hours/route');
const specialDays = await import('@/app/api/v1/business/special-days/route');
const specialDay = await import('@/app/api/v1/business/special-days/[day]/route');
const policy = await import('@/app/api/v1/business/cancellation-policy/route');
const services = await import('@/app/api/v1/services/route');
const service = await import('@/app/api/v1/services/[id]/route');

interface ErrorBody {
  error: { code: string; details?: { path: string }[] };
}

let shop: Shop;
let rival: Shop;
let staff: TestUser;
let marcusId: string;

beforeAll(async () => {
  [shop, rival] = await Promise.all([createShop(), createShop()]);
  staff = (await addStaff(shop)).user;
  marcusId = await addListedStaff(shop, 'Marcus B.');
});

const week = (slotMinutes: number) => ({
  slotMinutes,
  weekdays: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isOpen: weekday < 5,
    openMin: 540,
    closeMin: weekday === 4 ? 1260 : 1080,
  })),
});

describe('GET/PATCH /business', () => {
  it('owner and staff read the profile; only the owner edits it', async () => {
    const asOwner = await call<{ business: BusinessProfile }>(business.GET, 'GET', '/api/v1/business', {
      as: shop.owner,
    });
    expect(asOwner.status).toBe(200);
    expect(asOwner.body.business).toMatchObject({
      id: shop.businessId,
      slug: shop.slug,
      subscriptionStatus: 'trialing',
    });
    expect(asOwner.body.business).not.toHaveProperty('stripeCustomerId');

    expect((await call(business.GET, 'GET', '/api/v1/business', { as: staff })).status).toBe(200);

    const patch = await call<{ business: BusinessProfile }>(business.PATCH, 'PATCH', '/api/v1/business', {
      as: shop.owner,
      body: {
        name: 'Integration Cuts & Co',
        description: 'Fades.',
        googleMapsLink: 'https://maps.example.com/x',
      },
    });
    expect(patch.status).toBe(200);
    expect(patch.body.business).toMatchObject({ name: 'Integration Cuts & Co', description: 'Fades.' });

    const staffPatch = await call<ErrorBody>(business.PATCH, 'PATCH', '/api/v1/business', {
      as: staff,
      body: { name: 'Hijack' },
    });
    expect(staffPatch.status).toBe(403);
  });

  it('ignores server-managed fields in the body (billing/SMS are not editable)', async () => {
    const res = await call<{ business: BusinessProfile }>(business.PATCH, 'PATCH', '/api/v1/business', {
      as: shop.owner,
      body: { phone: '+1 416 555 0199', subscriptionStatus: 'active', smsEnabled: true },
    });
    expect(res.status).toBe(200);
    expect(res.body.business).toMatchObject({
      phone: '+1 416 555 0199',
      subscriptionStatus: 'trialing',
      smsEnabled: false,
    });
  });

  it('another owner cannot select this business with X-Business-Id', async () => {
    const res = await call<ErrorBody>(business.GET, 'GET', '/api/v1/business', {
      as: rival.owner,
      businessId: shop.businessId,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('anonymous callers get 401', async () => {
    expect((await call(business.GET, 'GET', '/api/v1/business')).status).toBe(401);
  });
});

describe('GET/PUT /business/hours', () => {
  it('defaults to Mon–Sat 9–18 and can be replaced atomically', async () => {
    const before = await call<BusinessHours>(hours.GET, 'GET', '/api/v1/business/hours', { as: staff });
    expect(before.body.slotMinutes).toBe(30);
    expect(before.body.weekdays.filter((d) => d.isOpen)).toHaveLength(6);

    const put = await call<BusinessHours>(hours.PUT, 'PUT', '/api/v1/business/hours', {
      as: shop.owner,
      body: week(45),
    });
    expect(put.status).toBe(200);
    expect(put.body.slotMinutes).toBe(45);
    expect(put.body.weekdays.find((d) => d.weekday === 4)).toMatchObject({ isOpen: true, closeMin: 1260 });
    expect(put.body.weekdays.find((d) => d.weekday === 5)?.isOpen).toBe(false);
  });

  it('rejects bad weeks before touching the database', async () => {
    const six = { ...week(30), weekdays: week(30).weekdays.slice(1) };
    expect(
      (await call(hours.PUT, 'PUT', '/api/v1/business/hours', { as: shop.owner, body: six })).status,
    ).toBe(400);
    const backwards = week(30);
    backwards.weekdays[0] = { weekday: 0, isOpen: true, openMin: 1080, closeMin: 540 };
    expect(
      (await call(hours.PUT, 'PUT', '/api/v1/business/hours', { as: shop.owner, body: backwards })).status,
    ).toBe(400);
    expect(
      (await call(hours.PUT, 'PUT', '/api/v1/business/hours', { as: shop.owner, body: week(20) })).status,
    ).toBe(400);
    expect(
      (await call(hours.PUT, 'PUT', '/api/v1/business/hours', { as: staff, body: week(30) })).status,
    ).toBe(403);
  });
});

describe('/business/special-days', () => {
  it('owner adds, replaces and removes special days; staff can read them', async () => {
    const closed = { day: '2027-12-25', isClosed: true, openMin: null, closeMin: null, note: 'Holiday' };
    const late = { day: '2027-12-24', isClosed: false, openMin: 720, closeMin: 1200, note: null };
    expect(
      (
        await call(specialDays.POST, 'POST', '/api/v1/business/special-days', {
          as: shop.owner,
          body: closed,
        })
      ).status,
    ).toBe(201);
    const second = await call<{ items: SpecialDay[] }>(
      specialDays.POST,
      'POST',
      '/api/v1/business/special-days',
      {
        as: shop.owner,
        body: late,
      },
    );
    expect(second.body.items.map((d) => d.day)).toEqual(['2027-12-24', '2027-12-25']);

    const replaced = await call<{ items: SpecialDay[] }>(
      specialDays.POST,
      'POST',
      '/api/v1/business/special-days',
      {
        as: shop.owner,
        body: { ...late, openMin: 600 },
      },
    );
    expect(replaced.body.items).toHaveLength(2);
    expect(replaced.body.items[0]?.openMin).toBe(600);

    const read = await call<{ items: SpecialDay[] }>(
      specialDays.GET,
      'GET',
      '/api/v1/business/special-days',
      { as: staff },
    );
    expect(read.body.items).toHaveLength(2);
    expect(
      (await call(specialDays.POST, 'POST', '/api/v1/business/special-days', { as: staff, body: closed }))
        .status,
    ).toBe(403);

    const del = await call(specialDay.DELETE, 'DELETE', '/api/v1/business/special-days/2027-12-25', {
      as: shop.owner,
      params: { day: '2027-12-25' },
    });
    expect(del.status).toBe(204);
    const bad = await call(specialDay.DELETE, 'DELETE', '/api/v1/business/special-days/xmas', {
      as: shop.owner,
      params: { day: 'xmas' },
    });
    expect(bad.status).toBe(404);
  });

  it('an open special day needs a valid range', async () => {
    const res = await call<ErrorBody>(specialDays.POST, 'POST', '/api/v1/business/special-days', {
      as: shop.owner,
      body: { day: '2027-12-31', isClosed: false, openMin: 900, closeMin: 600, note: null },
    });
    expect(res.status).toBe(400);
  });
});

describe('/business/cancellation-policy', () => {
  it('starts at 24 h notice and the owner can change it', async () => {
    const get = await call<{ policy: CancellationPolicy }>(
      policy.GET,
      'GET',
      '/api/v1/business/cancellation-policy',
      {
        as: staff,
      },
    );
    expect(get.body.policy).toMatchObject({ hoursNotice: 24, feeType: 'none' });

    const next: CancellationPolicy = {
      hoursNotice: 12,
      feeType: 'fixed',
      feeAmount: 15,
      depositRequired: false,
      depositAmount: 20,
      depositType: 'fixed',
      policyText: 'Cancel 12 h ahead.',
    };
    const put = await call<{ policy: CancellationPolicy }>(
      policy.PUT,
      'PUT',
      '/api/v1/business/cancellation-policy',
      {
        as: shop.owner,
        body: next,
      },
    );
    expect(put.status).toBe(200);
    expect(put.body.policy).toMatchObject({ hoursNotice: 12, feeAmount: 15, depositAmount: null });
    expect(
      (await call(policy.PUT, 'PUT', '/api/v1/business/cancellation-policy', { as: staff, body: next }))
        .status,
    ).toBe(403);
  });
});

describe('/services', () => {
  it('owner manages the menu; deleting deactivates; staff see only active services', async () => {
    const cut = await call<{ service: Service }>(services.POST, 'POST', '/api/v1/services', {
      as: shop.owner,
      body: { name: 'Haircut', durationMins: 30, price: 35, staffMode: 'any' },
    });
    expect(cut.status).toBe(201);
    expect(cut.body.service).toMatchObject({
      name: 'Haircut',
      currency: 'CAD',
      staffIds: [],
      isActive: true,
    });

    const shave = await call<{ service: Service }>(services.POST, 'POST', '/api/v1/services', {
      as: shop.owner,
      body: {
        name: 'Hot Towel Shave',
        durationMins: 30,
        price: 40,
        staffMode: 'selected',
        staffIds: [marcusId],
      },
    });
    expect(shave.body.service.staffIds).toEqual([marcusId]);

    const patched = await call<{ service: Service }>(
      service.PATCH,
      'PATCH',
      `/api/v1/services/${cut.body.service.id}`,
      {
        as: shop.owner,
        params: { id: cut.body.service.id },
        body: { price: 38, displayOrder: 2 },
      },
    );
    expect(patched.body.service).toMatchObject({ name: 'Haircut', price: 38, displayOrder: 2 });

    const del = await call(service.DELETE, 'DELETE', `/api/v1/services/${shave.body.service.id}`, {
      as: shop.owner,
      params: { id: shave.body.service.id },
    });
    expect(del.status).toBe(204);

    const ownerList = await call<{ items: Service[] }>(services.GET, 'GET', '/api/v1/services', {
      as: shop.owner,
    });
    expect(ownerList.body.items.map((s) => [s.name, s.isActive])).toEqual([
      ['Hot Towel Shave', false],
      ['Haircut', true],
    ]);
    const staffList = await call<{ items: Service[] }>(services.GET, 'GET', '/api/v1/services', {
      as: staff,
    });
    expect(staffList.body.items.map((s) => s.name)).toEqual(['Haircut']);
  });

  it('validates staff selection and tenant boundaries', async () => {
    const noStaff = await call<ErrorBody>(services.POST, 'POST', '/api/v1/services', {
      as: shop.owner,
      body: { name: 'Beard', durationMins: 15, price: 20, staffMode: 'selected' },
    });
    expect(noStaff.status).toBe(400);

    const rivalStaff = await addListedStaff(rival, 'Rival barber');
    const poach = await call<ErrorBody>(services.POST, 'POST', '/api/v1/services', {
      as: shop.owner,
      body: { name: 'Beard', durationMins: 15, price: 20, staffMode: 'selected', staffIds: [rivalStaff] },
    });
    expect(poach.status).toBe(400);
    expect(poach.body.error.code).toBe('VALIDATION');

    const rivalSvc = await call<{ service: Service }>(services.POST, 'POST', '/api/v1/services', {
      as: rival.owner,
      body: { name: 'Rival cut', durationMins: 30, price: 30, staffMode: 'any' },
    });
    const cross = await call<ErrorBody>(
      service.PATCH,
      'PATCH',
      `/api/v1/services/${rivalSvc.body.service.id}`,
      {
        as: shop.owner,
        params: { id: rivalSvc.body.service.id },
        body: { price: 1 },
      },
    );
    expect(cross.status).toBe(404);
    expect(
      (
        await call(services.POST, 'POST', '/api/v1/services', {
          as: staff,
          body: { name: 'X', durationMins: 30, staffMode: 'any' },
        })
      ).status,
    ).toBe(403);
  });
});
