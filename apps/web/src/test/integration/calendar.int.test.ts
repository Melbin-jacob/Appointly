import type { AnalyticsSummary, CalendarMonthResponse, CalendarResponse } from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

const calendar = await import('@/app/api/v1/calendar/route');
const analytics = await import('@/app/api/v1/analytics/summary/route');
const month = await import('@/app/api/v1/calendar/month/route');

// A fixed past week (Toronto, EST = UTC-5): Monday 2027-01-04 … Sunday 2027-01-10.
const MON = '2027-01-04';

let shop: Shop;
let devon: { user: TestUser; staffId: string };
let aisha: { user: TestUser; staffId: string };

beforeAll(async () => {
  shop = await createShop(); // America/Toronto, Mon–Sat 9–18, Sunday closed
  devon = await addStaff(shop, 'Devon K.');
  aisha = await addStaff(shop, 'Aisha M.');
  await admin.from('staff').update({ color: '#2F6F8F' }).eq('id', devon.staffId);
  const svc = await admin
    .from('services')
    .insert({ business_id: shop.businessId, name: 'Haircut', price: 40 })
    .select('id')
    .single();
  const cust = await admin
    .from('customers')
    .insert({ business_id: shop.businessId, name: 'Jordan P.' })
    .select('id')
    .single();
  await admin.from('special_days').insert({
    business_id: shop.businessId,
    day: '2027-01-06',
    is_closed: false,
    open_min: 600,
    close_min: 1260,
    note: 'Late opening',
  });
  const appt = (staffId: string, startUtc: string, status: string) => ({
    business_id: shop.businessId,
    customer_id: cust.data?.id ?? '',
    staff_id: staffId,
    service_id: svc.data?.id ?? '',
    starts_at: startUtc,
    ends_at: new Date(Date.parse(startUtc) + 30 * 60_000).toISOString(),
    status,
  });
  const { error } = await admin.from('appointments').insert([
    appt(devon.staffId, '2027-01-04T15:00:00Z', 'completed'), // Mon 10:00 local
    appt(aisha.staffId, '2027-01-04T15:00:00Z', 'no_show'), // Mon 10:00 local, same slot
    appt(devon.staffId, '2027-01-05T02:00:00Z', 'completed'), // Mon 21:00 local = Tue in UTC
    appt(devon.staffId, '2027-01-07T16:00:00Z', 'cancelled'), // hidden on the calendar
    appt(devon.staffId, '2027-01-11T15:00:00Z', 'completed'), // next week
  ]);
  if (error) throw error;
});

describe('GET /calendar', () => {
  it('returns 7 local days with hours (special days win) and the owner sees everyone', async () => {
    const res = await call<CalendarResponse>(calendar.GET, 'GET', `/api/v1/calendar?weekStart=${MON}`, {
      as: shop.owner,
    });
    expect(res.status).toBe(200);
    expect(res.body.days.map((d) => d.date)).toEqual([
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
      '2027-01-08',
      '2027-01-09',
      '2027-01-10',
    ]);
    expect(res.body.days[0]?.hours).toEqual({ isOpen: true, openMin: 540, closeMin: 1080, note: null });
    expect(res.body.days[2]?.hours).toEqual({
      isOpen: true,
      openMin: 600,
      closeMin: 1260,
      note: 'Late opening',
    });
    expect(res.body.days[6]?.hours.isOpen).toBe(false);

    const monday = res.body.days[0]?.bookings ?? [];
    expect(monday).toHaveLength(3); // two staff at 10:00 + the 21:00 local booking
    expect(monday[0]).toMatchObject({ staffName: 'Devon K.', color: '#2F6F8F', serviceName: 'Haircut' });
    expect(new Set(monday.slice(0, 2).map((b) => b.staffId))).toEqual(
      new Set([devon.staffId, aisha.staffId]),
    );
    expect(res.body.days[1]?.bookings).toEqual([]);
    expect(res.body.days[3]?.bookings).toEqual([]); // cancelled is hidden
  });

  it('staff see only their own bookings; bad dates are rejected', async () => {
    const res = await call<CalendarResponse>(calendar.GET, 'GET', `/api/v1/calendar?weekStart=${MON}`, {
      as: aisha.user,
    });
    const all = res.body.days.flatMap((d) => d.bookings);
    expect(all.map((b) => b.staffId)).toEqual([aisha.staffId]);
    expect(
      (await call(calendar.GET, 'GET', '/api/v1/calendar?weekStart=2027-13-01', { as: shop.owner })).status,
    ).toBe(400);
  });
});

describe('GET /calendar/month', () => {
  it('counts blocking bookings per local date; staff see their own', async () => {
    const res = await call<CalendarMonthResponse>(month.GET, 'GET', '/api/v1/calendar/month?month=2027-01', {
      as: shop.owner,
    });
    expect(res.status).toBe(200);
    // Monday: 10:00 completed + 21:00 local (Tuesday in UTC); the no-show and the cancelled one don't count.
    expect(res.body.days).toEqual([
      { date: '2027-01-04', total: 2, pending: 0 },
      { date: '2027-01-11', total: 1, pending: 0 },
    ]);
    const mine = await call<CalendarMonthResponse>(month.GET, 'GET', '/api/v1/calendar/month?month=2027-01', {
      as: aisha.user,
    });
    expect(mine.body.days).toEqual([]);
    expect(
      (await call(month.GET, 'GET', '/api/v1/calendar/month?month=2027-13', { as: shop.owner })).status,
    ).toBe(400);
  });
});

describe('GET /analytics/summary', () => {
  it('summarises the week by local date (owner only)', async () => {
    const res = await call<AnalyticsSummary>(
      analytics.GET,
      'GET',
      `/api/v1/analytics/summary?from=${MON}&to=2027-01-10`,
      { as: shop.owner },
    );
    expect(res.status).toBe(200);
    expect(res.body.counts).toMatchObject({ completed: 2, no_show: 1, cancelled: 1, pending: 0 });
    expect(res.body.revenue).toEqual({ amount: 80, currency: 'CAD' });
    expect(res.body.noShowRate).toBe(33);
    expect(res.body.busiest[0]).toEqual({ weekday: 0, hour: 10, count: 2 });
    expect(res.body.byStaff).toContainEqual({ staffId: aisha.staffId, completed: 0, noShows: 1 });

    expect(
      (
        await call(analytics.GET, 'GET', `/api/v1/analytics/summary?from=${MON}&to=2027-01-10`, {
          as: devon.user,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await call(analytics.GET, 'GET', '/api/v1/analytics/summary?from=2027-01-10&to=2027-01-04', {
          as: shop.owner,
        })
      ).status,
    ).toBe(400);
  });
});
