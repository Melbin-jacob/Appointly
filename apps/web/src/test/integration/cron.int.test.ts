import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { addStaff, admin, createShop, type Shop, type TestUser } from './harness';

const SECRET = 'cron-integration-secret-0123456789abcdef';
process.env.CRON_SECRET = SECRET;

const outbox = vi.hoisted(() => [] as { to: string; subject: string; kind: string }[]);
vi.mock('@/server/email', () => ({
  sendEmail: (m: { to: string; subject: string; kind: string }) => {
    outbox.push(m);
    return Promise.resolve(true);
  },
}));

const reminders = await import('@/app/api/cron/reminders/route');
const showup = await import('@/app/api/cron/showup-prompts/route');
const trials = await import('@/app/api/cron/trial-expiry/route');
const invites = await import('@/app/api/cron/expire-invites/route');
const holds = await import('@/app/api/cron/pending-holds/route');
const receipts = await import('@/app/api/cron/push-receipts/route');

type Handler = (req: NextRequest) => Promise<Response>;
async function run(handler: Handler, auth: string | null = `Bearer ${SECRET}`) {
  const res = await handler(
    new NextRequest('http://localhost:3000/api/cron/x', auth ? { headers: { authorization: auth } } : {}),
  );
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

let shop: Shop;
let devon: { user: TestUser; staffId: string };
let serviceId: string;
let customerId: string;
const email = `cron-${String(Date.now())}@example.com`;

async function appointment(startMs: number, status = 'accepted'): Promise<string> {
  const { data, error } = await admin
    .from('appointments')
    .insert({
      business_id: shop.businessId,
      customer_id: customerId,
      staff_id: devon.staffId,
      service_id: serviceId,
      starts_at: new Date(Date.now() + startMs).toISOString(),
      ends_at: new Date(Date.now() + startMs + 4 * 60_000).toISOString(),
      status,
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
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
        .insert({ business_id: shop.businessId, name: 'Jo Client', email })
        .select('id')
        .single()
    ).data?.id ?? '';
});

describe('cron auth', () => {
  it.each([
    ['missing', null],
    ['wrong', 'Bearer not-the-secret'],
    ['not bearer', SECRET],
  ])('refuses a %s secret before running anything', async (_, auth) => {
    const res = await run(reminders.GET, auth);
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
  });
});

describe('jobs', () => {
  it('reminders: emails accepted bookings due within 24 h, once', async () => {
    const id = await appointment(20 * 3_600_000);
    const first = await run(reminders.GET);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ job: 'reminders', more: false, failed: 0 });
    expect(first.body.reminded).toBeGreaterThanOrEqual(1);
    const mine = () => outbox.filter((m) => m.to === email && m.kind === 'appointment-reminder');
    expect(mine()).toHaveLength(1);
    expect(mine()[0]?.subject).toMatch(/^Reminder: Haircut at Integration Cuts, /);
    await run(reminders.GET);
    expect(mine()).toHaveLength(1);
    const row = await admin.from('appointments').select('reminder_sent').eq('id', id).single();
    expect(row.data?.reminder_sent).toBe(true);
  });

  it('show-up prompts: asks the assigned staff member once', async () => {
    const id = await appointment(-10 * 60_000);
    const res = await run(showup.GET);
    expect(res.body.prompted).toBeGreaterThanOrEqual(1);
    const rows = await admin
      .from('notifications')
      .select('kind, title, recipient_user_id')
      .eq('appointment_id', id);
    expect(rows.data).toEqual([
      { kind: 'showup_prompt', title: 'Did Jo Client show up?', recipient_user_id: devon.user.id },
    ]);
    await run(showup.GET);
    expect((await admin.from('notifications').select('id').eq('appointment_id', id)).data).toHaveLength(1);
  });

  it('trial expiry: restricts ended trials and tells the owner', async () => {
    const other = await createShop();
    await admin
      .from('businesses')
      .update({ trial_ends_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', other.businessId);
    const res = await run(trials.GET);
    expect(res.body.expired).toBeGreaterThanOrEqual(1);
    const b = await admin
      .from('businesses')
      .select('subscription_status')
      .eq('id', other.businessId)
      .single();
    expect(b.data?.subscription_status).toBe('restricted');
    expect(outbox.filter((m) => m.to === other.owner.email && m.kind === 'trial-ended')).toHaveLength(1);
    const n = await admin.from('notifications').select('kind').eq('recipient_user_id', other.owner.id);
    expect(n.data).toEqual([{ kind: 'trial_ended' }]);
  });

  it('expire-invites, pending-holds and push-receipts run and report', async () => {
    const inv = await run(invites.GET);
    expect(inv).toMatchObject({ status: 200, body: { job: 'expire-invites' } });
    expect(typeof inv.body.expired).toBe('number');
    const h = await run(holds.GET);
    expect(h).toMatchObject({ status: 200, body: { job: 'pending-holds', more: false } });
    // Tickets left by earlier runs on a long-lived local stack would be due and call the real Expo API.
    await admin.from('push_tickets').delete().neq('ticket_id', '');
    const r = await run(receipts.GET);
    expect(r).toMatchObject({ status: 200, body: { job: 'push-receipts', checked: 0, pruned: 0 } });
  });
});
