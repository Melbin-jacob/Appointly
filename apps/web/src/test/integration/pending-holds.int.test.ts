import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, createShop, type Shop } from './harness';

const { runPendingHolds } = await import('@/server/jobs/pending-holds');

let shop: Shop;
let staffId: string;
let serviceId: string;
let customerId: string;

beforeAll(async () => {
  shop = await createShop();
  staffId = (await addStaff(shop)).staffId;
  serviceId =
    (await admin.from('services').insert({ business_id: shop.businessId, name: 'Cut' }).select('id').single())
      .data?.id ?? '';
  customerId =
    (
      await admin
        .from('customers')
        .insert({ business_id: shop.businessId, name: 'Jordan' })
        .select('id')
        .single()
    ).data?.id ?? '';
});

const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

async function pending(startInH: number, createdAgoH: number, holdInH: number): Promise<string> {
  const { data, error } = await admin
    .from('appointments')
    .insert({
      business_id: shop.businessId,
      customer_id: customerId,
      staff_id: staffId,
      service_id: serviceId,
      starts_at: hours(startInH),
      ends_at: hours(startInH + 0.5),
      status: 'pending',
      created_at: hours(-createdAgoH),
      hold_expires_at: hours(holdInH),
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

describe('pending-holds job', () => {
  it('escalates at 12 h, expires lapsed holds, and is safe to run twice', async () => {
    const stale = await pending(72, 13, 11);
    const fresh = await pending(96, 1, 23);
    const lapsed = await pending(120, 25, -1);

    const first = await runPendingHolds();
    expect(first.escalated.map((e) => e.appointmentId)).toContain(stale);
    expect(first.expired).toContainEqual(
      expect.objectContaining({ appointmentId: lapsed, businessId: shop.businessId }),
    );

    const { data } = await admin
      .from('appointments')
      .select('id, status, escalated_at')
      .in('id', [stale, fresh, lapsed]);
    const byId = new Map(data?.map((r) => [r.id, r]));
    expect(byId.get(stale)).toMatchObject({ status: 'pending' });
    expect(byId.get(stale)?.escalated_at).not.toBeNull();
    expect(byId.get(fresh)).toMatchObject({ status: 'pending', escalated_at: null });
    expect(byId.get(lapsed)?.status).toBe('expired');

    const second = await runPendingHolds();
    const mine = [stale, fresh, lapsed];
    expect([...second.escalated, ...second.expired].filter((e) => mine.includes(e.appointmentId))).toEqual(
      [],
    );
  });
});
