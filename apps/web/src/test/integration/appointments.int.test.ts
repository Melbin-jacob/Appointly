import { type Appointment, type Reliability, zonedParts } from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

const appointments = await import('@/app/api/v1/appointments/route');
const byId = await import('@/app/api/v1/appointments/[id]/route');
const decision = await import('@/app/api/v1/appointments/[id]/decision/route');
const cancel = await import('@/app/api/v1/appointments/[id]/cancel/route');
const showUp = await import('@/app/api/v1/appointments/[id]/show-up/route');
const pendingMine = await import('@/app/api/v1/appointments/pending/mine/route');
const showUpDue = await import('@/app/api/v1/appointments/showup-due/route');
const availability = await import('@/app/api/v1/availability/route');

const TZ = 'America/Toronto';

/** The next date ≥ `minDays` ahead (business-local) that falls on `weekday` (0 = Monday). */
function nextDate(weekday: number, minDays = 3): string {
  for (let i = minDays; i < minDays + 8; i++) {
    const d = new Date(Date.now() + i * 86_400_000);
    const local = zonedParts(d, TZ).date;
    const [y, m, day] = local.split('-').map(Number);
    if ((new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, day)).getUTCDay() + 6) % 7 === weekday) return local;
  }
  throw new Error('unreachable');
}

/** Business-local wall time → ISO instant (tries EST then EDT). */
function at(date: string, minute: number): string {
  const hh = String(Math.floor(minute / 60)).padStart(2, '0');
  const mm = String(minute % 60).padStart(2, '0');
  for (const off of ['-05:00', '-04:00']) {
    const iso = `${date}T${hh}:${mm}:00${off}`;
    const p = zonedParts(new Date(iso), TZ);
    if (p.date === date && p.minute === minute) return iso;
  }
  throw new Error(`no offset for ${date} ${String(minute)}`);
}

type ErrorBody = { error: { code: string } };

let shop: Shop;
let devon: { user: TestUser; staffId: string };
let aisha: { user: TestUser; staffId: string };
let serviceId: string;
let customerId: string;
const MON = nextDate(0);
const TUE = nextDate(1);
const SUN = nextDate(6);
const THU = nextDate(3);

beforeAll(async () => {
  shop = await createShop(); // default hours Mon–Sat 9:00–18:00, Sun closed
  devon = await addStaff(shop, 'Devon K.');
  aisha = await addStaff(shop, 'Aisha M.');
  const svc = await admin
    .from('services')
    .insert({ business_id: shop.businessId, name: 'Haircut', duration_mins: 30 })
    .select('id')
    .single();
  serviceId = svc.data?.id ?? '';
  const cust = await admin
    .from('customers')
    .insert({ business_id: shop.businessId, name: 'Jordan P.', email: 'jordan@example.com' })
    .select('id')
    .single();
  customerId = cust.data?.id ?? '';
});

async function book(staffId: string, start: string, status: 'pending' | 'accepted' = 'accepted') {
  return call<{ appointment: Appointment } & ErrorBody>(appointments.POST, 'POST', '/api/v1/appointments', {
    as: shop.owner,
    body: { customerId, staffId, serviceId, start, status },
  });
}

describe('owner booking validation', () => {
  it('books a new client and returns the hydrated appointment', async () => {
    const res = await call<{ appointment: Appointment }>(appointments.POST, 'POST', '', {
      as: shop.owner,
      body: {
        customer: { name: 'Riley Q.', email: 'riley@example.com' },
        staffId: devon.staffId,
        serviceId,
        start: at(MON, 600),
        note: 'Skin fade',
      },
    });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({
      status: 'accepted',
      source: 'admin',
      staffId: devon.staffId,
      note: 'Skin fade',
      client: { name: 'Riley Q.', reliability: { badge: 'none' } },
    });
    expect(Date.parse(res.body.appointment.end) - Date.parse(res.body.appointment.start)).toBe(30 * 60_000);
  });

  it.each([
    ['closed day', () => at(SUN, 600), 422, 'SHOP_CLOSED'],
    ['past closing', () => at(MON, 17 * 60 + 45), 422, 'OUTSIDE_HOURS'],
    ['overlap', () => at(MON, 615), 409, 'SLOT_TAKEN'],
    ['in the past', () => new Date(Date.now() - 3_600_000).toISOString(), 400, 'VALIDATION'],
  ])('rejects %s', async (_name, start, status, code) => {
    const res = await book(devon.staffId, start());
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it('respects staff time off', async () => {
    await admin
      .from('staff_time_off')
      .insert({ business_id: shop.businessId, staff_id: aisha.staffId, from_day: TUE, to_day: TUE });
    const res = await book(aisha.staffId, at(TUE, 600));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('STAFF_OFF');
    await admin.from('staff_time_off').delete().eq('staff_id', aisha.staffId);
  });

  it('staff cannot create bookings', async () => {
    const res = await call(appointments.POST, 'POST', '', {
      as: devon.user,
      body: { customerId, staffId: devon.staffId, serviceId, start: at(TUE, 660) },
    });
    expect(res.status).toBe(403);
  });
});

describe('listing', () => {
  it('owner sees everyone, staff see their own; cursor pagination is stable', async () => {
    await book(aisha.staffId, at(MON, 600));
    await book(aisha.staffId, at(MON, 660));
    const owner = await call<{ items: Appointment[] }>(appointments.GET, 'GET', '/api/v1/appointments', {
      as: shop.owner,
    });
    expect(new Set(owner.body.items.map((a) => a.staffId))).toEqual(new Set([devon.staffId, aisha.staffId]));

    const mine = await call<{ items: Appointment[] }>(appointments.GET, 'GET', '/api/v1/appointments', {
      as: aisha.user,
    });
    expect(mine.body.items.length).toBeGreaterThan(0);
    expect(mine.body.items.every((a) => a.staffId === aisha.staffId)).toBe(true);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const qs: string = `?limit=1${cursor ? `&cursor=${cursor}` : ''}&staffId=${aisha.staffId}`;
      const pageRes = await call<{ items: Appointment[]; nextCursor: string | null }>(
        appointments.GET,
        'GET',
        `/api/v1/appointments${qs}`,
        { as: shop.owner },
      );
      seen.push(...pageRes.body.items.map((a) => a.id));
      cursor = pageRes.body.nextCursor;
    } while (cursor);
    expect(seen).toEqual(mine.body.items.map((a) => a.id));

    // order=desc: newest first, and the cursor keeps walking backwards.
    const back: string[] = [];
    cursor = null;
    do {
      const qs: string = `?order=desc&limit=1${cursor ? `&cursor=${cursor}` : ''}&staffId=${aisha.staffId}`;
      const pageRes = await call<{ items: Appointment[]; nextCursor: string | null }>(
        appointments.GET,
        'GET',
        `/api/v1/appointments${qs}`,
        { as: shop.owner },
      );
      back.push(...pageRes.body.items.map((a) => a.id));
      cursor = pageRes.body.nextCursor;
    } while (cursor);
    expect(back).toEqual([...seen].reverse());

    const bad = await call(appointments.GET, 'GET', '/api/v1/appointments?cursor=nonsense', {
      as: shop.owner,
    });
    expect(bad.status).toBe(400);
  });
});

describe('pending requests and decisions', () => {
  it('only the assigned staff member (or owner) decides; decisions are final', async () => {
    const created = await book(devon.staffId, at(TUE, 600), 'pending');
    const id = created.body.appointment.id;
    expect(created.body.appointment.holdExpiresAt).not.toBeNull();

    const pend = await call<{ items: (Appointment & { availabilityWarning: string | null })[] }>(
      pendingMine.GET,
      'GET',
      '',
      { as: devon.user },
    );
    expect(pend.body.items.find((a) => a.id === id)?.availabilityWarning).toBeNull();

    // Time off added after the request → warning before accepting.
    await admin
      .from('staff_time_off')
      .insert({ business_id: shop.businessId, staff_id: devon.staffId, from_day: TUE, to_day: TUE });
    const warned = await call<{ items: (Appointment & { availabilityWarning: string | null })[] }>(
      pendingMine.GET,
      'GET',
      '',
      { as: devon.user },
    );
    expect(warned.body.items.find((a) => a.id === id)?.availabilityWarning).toBe('STAFF_OFF');
    await admin.from('staff_time_off').delete().eq('staff_id', devon.staffId);

    const other = await call(decision.POST, 'POST', '', {
      as: aisha.user,
      params: { id },
      body: { accepted: true },
    });
    expect(other.status).toBe(404);

    const ok = await call<{ appointment: Appointment }>(decision.POST, 'POST', '', {
      as: devon.user,
      params: { id },
      body: { accepted: true, note: 'See you then' },
    });
    expect(ok.body.appointment).toMatchObject({
      status: 'accepted',
      decisionNote: 'See you then',
      holdExpiresAt: null,
    });

    const flip = await call<ErrorBody>(decision.POST, 'POST', '', {
      as: shop.owner,
      params: { id },
      body: { accepted: false },
    });
    expect(flip.status).toBe(409);
  });

  it('owner can decide instead of the staff member', async () => {
    const created = await book(aisha.staffId, at(TUE, 720), 'pending');
    const res = await call<{ appointment: Appointment }>(decision.POST, 'POST', '', {
      as: shop.owner,
      params: { id: created.body.appointment.id },
      body: { accepted: false },
    });
    expect(res.body.appointment.status).toBe('declined');
    // The declined slot is free again.
    expect((await book(aisha.staffId, at(TUE, 720))).status).toBe(201);
  });
});

describe('reschedule and cancel', () => {
  it('owner moves and reassigns; overlaps and staff reassignment are refused', async () => {
    const created = await book(devon.staffId, at(TUE, 840));
    const id = created.body.appointment.id;
    const moved = await call<{ appointment: Appointment }>(byId.PATCH, 'PATCH', '', {
      as: shop.owner,
      params: { id },
      body: { start: at(TUE, 900), staffId: aisha.staffId },
    });
    expect(moved.status).toBe(200);
    expect(moved.body.appointment.staffId).toBe(aisha.staffId);
    expect(Date.parse(moved.body.appointment.start)).toBe(Date.parse(at(TUE, 900)));

    const clash = await call<ErrorBody>(byId.PATCH, 'PATCH', '', {
      as: shop.owner,
      params: { id },
      body: { start: at(TUE, 720) }, // Aisha's 12:00 booking from the previous test
    });
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('SLOT_TAKEN');

    const pending = await book(devon.staffId, at(TUE, 960), 'pending');
    const reassign = await call(byId.PATCH, 'PATCH', '', {
      as: devon.user,
      params: { id: pending.body.appointment.id },
      body: { staffId: aisha.staffId },
    });
    expect(reassign.status).toBe(403);
    const own = await call<{ appointment: Appointment }>(byId.PATCH, 'PATCH', '', {
      as: devon.user,
      params: { id: pending.body.appointment.id },
      body: { start: at(TUE, 1020) },
    });
    expect(own.status).toBe(200);
  });

  it('cancelling well ahead is not a late cancel; cancelled bookings are settled', async () => {
    const created = await book(devon.staffId, at(MON, 780));
    const id = created.body.appointment.id;
    const res = await call<{ appointment: Appointment }>(cancel.POST, 'POST', '', {
      as: devon.user,
      params: { id },
      body: { reason: 'Client asked' },
    });
    expect(res.body.appointment).toMatchObject({
      status: 'cancelled',
      lateCancel: false,
      cancelReason: 'Client asked',
    });
    const patch = await call(byId.PATCH, 'PATCH', '', {
      as: shop.owner,
      params: { id },
      body: { note: 'x' },
    });
    expect(patch.status).toBe(409);
  });
});

describe('show-up', () => {
  it('lists due prompts and records the answer into reliability', async () => {
    const started = new Date(Date.now() - 20 * 60_000);
    const { data } = await admin
      .from('appointments')
      .insert({
        business_id: shop.businessId,
        customer_id: customerId,
        staff_id: devon.staffId,
        service_id: serviceId,
        starts_at: started.toISOString(),
        ends_at: new Date(started.getTime() + 30 * 60_000).toISOString(),
        status: 'accepted',
      })
      .select('id')
      .single();
    const id = data?.id ?? '';

    const due = await call<{ items: { id: string; clientName: string }[] }>(showUpDue.GET, 'GET', '', {
      as: devon.user,
    });
    expect(due.body.items).toContainEqual(expect.objectContaining({ id, clientName: 'Jordan P.' }));

    const early = await book(devon.staffId, at(MON, 960));
    const tooEarly = await call(showUp.POST, 'POST', '', {
      as: devon.user,
      params: { id: early.body.appointment.id },
      body: { showed: true },
    });
    expect(tooEarly.status).toBe(409);

    const res = await call<{ appointment: Appointment; reliability: Reliability }>(showUp.POST, 'POST', '', {
      as: devon.user,
      params: { id },
      body: { showed: false },
    });
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe('no_show');
    expect(res.body.reliability).toMatchObject({ noShows: 1, badge: 'warn' });

    const after = await call<{ items: { id: string }[] }>(showUpDue.GET, 'GET', '', { as: devon.user });
    expect(after.body.items.map((i) => i.id)).not.toContain(id);
  });
});

describe('member availability', () => {
  type Slots = { status: string; slots: { start: string; staffId: string }[] } & ErrorBody;
  const free = (as: TestUser, qs: string) =>
    call<Slots>(availability.GET, 'GET', `/api/v1/availability?serviceId=${serviceId}&date=${THU}${qs}`, {
      as,
    });

  it('lists free times, frees the edited booking’s own slot, and keeps staff to their own column', async () => {
    const b = await book(devon.staffId, at(THU, 600));
    expect(b.status).toBe(201);
    const ten = Date.parse(at(THU, 600));
    const has10 = (r: Slots) => r.slots.some((x) => Date.parse(x.start) === ten);

    const owner = await free(shop.owner, `&staffId=${devon.staffId}`);
    expect(owner.status).toBe(200);
    expect(owner.body.status).toBe('ok');
    expect(has10(owner.body)).toBe(false);
    expect(owner.body.slots.length).toBeGreaterThan(0);

    const editing = await free(shop.owner, `&staffId=${devon.staffId}&ignoreId=${b.body.appointment.id}`);
    expect(has10(editing.body)).toBe(true);

    const sunday = await call<Slots>(
      availability.GET,
      'GET',
      `/api/v1/availability?serviceId=${serviceId}&date=${SUN}&staffId=${devon.staffId}`,
      { as: shop.owner },
    );
    expect(sunday.body.status).toBe('closed');

    const mine = await free(aisha.user, '');
    expect(mine.status).toBe(200);
    expect(mine.body.slots.every((x) => x.staffId === aisha.staffId)).toBe(true);
    expect((await free(aisha.user, `&staffId=${devon.staffId}`)).status).toBe(403);
  });
});
