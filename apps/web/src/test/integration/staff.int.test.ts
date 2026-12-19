import type { Database } from '@appointly/db';
import type { Staff, StaffHours, TimeOff, UploadResponse } from '@appointly/shared';
import { createClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, inject, it } from 'vitest';

import { addStaff, call, createShop, type Shop, type TestUser } from './harness';

const staffRoute = await import('@/app/api/v1/staff/route');
const staffById = await import('@/app/api/v1/staff/[id]/route');
const staffByIdHours = await import('@/app/api/v1/staff/[id]/hours/route');
const me = await import('@/app/api/v1/staff/me/route');
const meHours = await import('@/app/api/v1/staff/me/hours/route');
const meTimeOff = await import('@/app/api/v1/staff/me/time-off/route');
const meTimeOffById = await import('@/app/api/v1/staff/me/time-off/[id]/route');
const meServices = await import('@/app/api/v1/staff/me/services/route');
const mePhoto = await import('@/app/api/v1/staff/me/photo-upload/route');
const staffPhoto = await import('@/app/api/v1/staff/[id]/photo-upload/route');
const logo = await import('@/app/api/v1/business/logo-upload/route');
const business = await import('@/app/api/v1/business/route');
const services = await import('@/app/api/v1/services/route');

const cfg = inject('supabase');
let shop: Shop;
let devon: { user: TestUser; staffId: string };
let aisha: { user: TestUser; staffId: string };

beforeAll(async () => {
  shop = await createShop();
  devon = await addStaff(shop, 'Devon K.');
  aisha = await addStaff(shop, 'Aisha M.');
  await call(staffById.PATCH, 'PATCH', '', {
    as: shop.owner,
    params: { id: aisha.staffId },
    body: { email: 'aisha@example.com', phone: '+1 416 555 0144' },
  });
});

const week = (start: number) => ({
  weekdays: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isWorking: weekday > 0 && weekday < 6,
    startMin: start,
    endMin: 1080,
  })),
});

describe('staff directory', () => {
  it('owner lists a staff member without a login, with the business week as default hours', async () => {
    const res = await call<{ staff: Staff }>(staffRoute.POST, 'POST', '/api/v1/staff', {
      as: shop.owner,
      body: { displayName: 'Marcus B.', role: 'Barber', color: '#2F6F8F' },
    });
    expect(res.status).toBe(201);
    expect(res.body.staff).toMatchObject({
      displayName: 'Marcus B.',
      role: 'Barber',
      hasLogin: false,
      isActive: true,
    });
    expect(res.body.staff.schedule.filter((d) => d.isWorking)).toHaveLength(6);
    expect(
      (await call(staffRoute.POST, 'POST', '/api/v1/staff', { as: devon.user, body: { displayName: 'X' } }))
        .status,
    ).toBe(403);
  });

  it('staff see colleagues without their contact details; the owner sees everything', async () => {
    const asDevon = await call<{ items: Staff[] }>(staffRoute.GET, 'GET', '/api/v1/staff', {
      as: devon.user,
    });
    const aishaSeenByDevon = asDevon.body.items.find((s) => s.id === aisha.staffId);
    expect(aishaSeenByDevon).toMatchObject({ displayName: 'Aisha M.', email: null, phone: null });

    const asOwner = await call<{ items: Staff[] }>(staffRoute.GET, 'GET', '/api/v1/staff', {
      as: shop.owner,
    });
    expect(asOwner.body.items.find((s) => s.id === aisha.staffId)).toMatchObject({
      email: 'aisha@example.com',
    });
    expect(JSON.stringify(asOwner.body)).not.toContain(aisha.user.id); // auth user ids never leave the server
  });

  it('only the owner changes permission levels', async () => {
    const ok = await call<{ staff: Staff }>(staffById.PATCH, 'PATCH', '', {
      as: shop.owner,
      params: { id: devon.staffId },
      body: { permissionLevel: 3 },
    });
    expect(ok.body.staff.permissionLevel).toBe(3);
    const self = await call(staffById.PATCH, 'PATCH', '', {
      as: devon.user,
      params: { id: devon.staffId },
      body: { permissionLevel: 5 },
    });
    expect(self.status).toBe(403);
    const sneaky = await call(me.PATCH, 'PATCH', '/api/v1/staff/me', {
      as: devon.user,
      body: { permissionLevel: 5 },
    });
    expect(sneaky.status).toBe(400);
  });
});

describe('/staff/me', () => {
  it('staff read and edit their own profile', async () => {
    const res = await call<{ staff: Staff }>(me.PATCH, 'PATCH', '/api/v1/staff/me', {
      as: devon.user,
      body: { bio: 'Fades and classic cuts.', role: 'Senior Barber' },
    });
    expect(res.status).toBe(200);
    expect(res.body.staff).toMatchObject({
      id: devon.staffId,
      bio: 'Fades and classic cuts.',
      role: 'Senior Barber',
    });
  });

  it('an owner who is not listed as staff gets 404', async () => {
    expect((await call(me.GET, 'GET', '/api/v1/staff/me', { as: shop.owner })).status).toBe(404);
  });

  it('staff own their hours; they cannot set a colleague’s', async () => {
    const put = await call<StaffHours>(meHours.PUT, 'PUT', '/api/v1/staff/me/hours', {
      as: devon.user,
      body: week(600),
    });
    expect(put.status).toBe(200);
    expect(put.body.weekdays.filter((d) => d.isWorking).every((d) => d.startMin === 600)).toBe(true);

    const colleague = await call(staffByIdHours.PUT, 'PUT', '', {
      as: devon.user,
      params: { id: aisha.staffId },
      body: week(540),
    });
    expect(colleague.status).toBe(403);
    const byOwner = await call(staffByIdHours.PUT, 'PUT', '', {
      as: shop.owner,
      params: { id: aisha.staffId },
      body: week(720),
    });
    expect(byOwner.status).toBe(200);
  });

  it('time off: add, list, remove; cannot remove a colleague’s', async () => {
    const add = await call<{ item: TimeOff }>(meTimeOff.POST, 'POST', '/api/v1/staff/me/time-off', {
      as: aisha.user,
      body: { fromDay: '2030-01-10', toDay: '2030-01-12', reason: 'Family trip' },
    });
    expect(add.status).toBe(201);
    const list = await call<{ items: TimeOff[] }>(meTimeOff.GET, 'GET', '/api/v1/staff/me/time-off', {
      as: aisha.user,
    });
    expect(list.body.items.map((t) => t.id)).toContain(add.body.item.id);

    const steal = await call(meTimeOffById.DELETE, 'DELETE', '', {
      as: devon.user,
      params: { id: add.body.item.id },
    });
    expect(steal.status).toBe(404);
    const del = await call(meTimeOffById.DELETE, 'DELETE', '', {
      as: aisha.user,
      params: { id: add.body.item.id },
    });
    expect(del.status).toBe(204);

    const backwards = await call(meTimeOff.POST, 'POST', '/api/v1/staff/me/time-off', {
      as: aisha.user,
      body: { fromDay: '2030-01-12', toDay: '2030-01-10' },
    });
    expect(backwards.status).toBe(400);
  });

  it('staff choose the services they perform', async () => {
    const svc = await call<{ service: { id: string } }>(services.POST, 'POST', '/api/v1/services', {
      as: shop.owner,
      body: { name: 'Haircut', durationMins: 30, price: 35, staffMode: 'any' },
    });
    const res = await call<{ serviceIds: string[] }>(meServices.PUT, 'PUT', '/api/v1/staff/me/services', {
      as: devon.user,
      body: { serviceIds: [svc.body.service.id] },
    });
    expect(res.body.serviceIds).toEqual([svc.body.service.id]);
  });
});

describe('images', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
  );

  it('staff upload a photo via a signed URL and save it; foreign URLs are refused', async () => {
    const signed = await call<UploadResponse>(mePhoto.POST, 'POST', '/api/v1/staff/me/photo-upload', {
      as: devon.user,
      body: { contentType: 'image/png', size: png.byteLength },
    });
    expect(signed.status).toBe(200);
    expect(signed.body.publicUrl).toContain(`/staff-photos/${shop.businessId}/${devon.staffId}/`);

    const path = signed.body.publicUrl.split('/staff-photos/')[1] ?? '';
    const anon = createClient<Database>(cfg.url, cfg.publishableKey, { auth: { persistSession: false } });
    const up = await anon.storage
      .from('staff-photos')
      .uploadToSignedUrl(path, signed.body.token, png, { contentType: 'image/png' });
    expect(up.error).toBeNull();
    expect((await fetch(signed.body.publicUrl)).status).toBe(200);

    const saved = await call<{ staff: Staff }>(me.PATCH, 'PATCH', '/api/v1/staff/me', {
      as: devon.user,
      body: { photoUrl: signed.body.publicUrl },
    });
    expect(saved.body.staff.photoUrl).toBe(signed.body.publicUrl);

    for (const photoUrl of [
      'https://evil.example.com/x.png',
      signed.body.publicUrl.replace(devon.staffId, aisha.staffId),
    ]) {
      const res = await call(me.PATCH, 'PATCH', '/api/v1/staff/me', { as: devon.user, body: { photoUrl } });
      expect(res.status).toBe(400);
    }
  });

  it('the owner uploads a photo for a staff member; staff cannot use the owner route', async () => {
    const signed = await call<UploadResponse>(staffPhoto.POST, 'POST', '', {
      as: shop.owner,
      params: { id: aisha.staffId },
      body: { contentType: 'image/png', size: png.byteLength },
    });
    expect(signed.status).toBe(200);
    expect(signed.body.publicUrl).toContain(`/staff-photos/${shop.businessId}/${aisha.staffId}/`);
    const path = signed.body.publicUrl.split('/staff-photos/')[1] ?? '';
    const anon = createClient<Database>(cfg.url, cfg.publishableKey, { auth: { persistSession: false } });
    const up = await anon.storage
      .from('staff-photos')
      .uploadToSignedUrl(path, signed.body.token, png, { contentType: 'image/png' });
    expect(up.error).toBeNull();
    const saved = await call<{ staff: Staff }>(staffById.PATCH, 'PATCH', '', {
      as: shop.owner,
      params: { id: aisha.staffId },
      body: { photoUrl: signed.body.publicUrl },
    });
    expect(saved.body.staff.photoUrl).toBe(signed.body.publicUrl);

    const asStaff = await call(staffPhoto.POST, 'POST', '', {
      as: devon.user,
      params: { id: devon.staffId },
      body: { contentType: 'image/png', size: png.byteLength },
    });
    expect(asStaff.status).toBe(403);
    const unknown = await call(staffPhoto.POST, 'POST', '', {
      as: shop.owner,
      params: { id: '00000000-0000-4000-8000-000000000000' },
      body: { contentType: 'image/png', size: png.byteLength },
    });
    expect(unknown.status).toBe(404);
  });

  it('storage RLS: a staff member cannot write into a colleague’s folder or the logo bucket', async () => {
    const devonDb = createClient<Database>(cfg.url, cfg.publishableKey, {
      auth: { persistSession: false },
      global: { headers: { Authorization: `Bearer ${devon.user.token}` } },
    });
    const intoAisha = await devonDb.storage
      .from('staff-photos')
      .createSignedUploadUrl(`${shop.businessId}/${aisha.staffId}/x.png`);
    expect(intoAisha.error).not.toBeNull();
    const intoLogos = await devonDb.storage.from('logos').createSignedUploadUrl(`${shop.businessId}/x.png`);
    expect(intoLogos.error).not.toBeNull();
    expect(
      (await call(logo.POST, 'POST', '', { as: devon.user, body: { contentType: 'image/png', size: 10 } }))
        .status,
    ).toBe(403);
  });

  it('owner uploads a logo and saves it on the business; oversized or non-image requests are refused', async () => {
    const signed = await call<UploadResponse>(logo.POST, 'POST', '/api/v1/business/logo-upload', {
      as: shop.owner,
      body: { contentType: 'image/webp', size: 2048 },
    });
    expect(signed.status).toBe(200);
    const saved = await call<{ business: { logoUrl: string } }>(business.PATCH, 'PATCH', '/api/v1/business', {
      as: shop.owner,
      body: { logoUrl: signed.body.publicUrl },
    });
    expect(saved.body.business.logoUrl).toBe(signed.body.publicUrl);
    expect(
      (
        await call(logo.POST, 'POST', '', {
          as: shop.owner,
          body: { contentType: 'image/svg+xml', size: 10 },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(logo.POST, 'POST', '', {
          as: shop.owner,
          body: { contentType: 'image/png', size: 5_000_000 },
        })
      ).status,
    ).toBe(400);
  });
});

describe('removing staff', () => {
  it('deactivates, unlinks the login and revokes access', async () => {
    const del = await call(staffById.DELETE, 'DELETE', '', { as: shop.owner, params: { id: aisha.staffId } });
    expect(del.status).toBe(204);
    expect((await call(business.GET, 'GET', '/api/v1/business', { as: aisha.user })).status).toBe(403);

    const list = await call<{ items: Staff[] }>(staffRoute.GET, 'GET', '/api/v1/staff', { as: shop.owner });
    expect(list.body.items.find((s) => s.id === aisha.staffId)).toMatchObject({
      isActive: false,
      hasLogin: false,
    });
    const staffView = await call<{ items: Staff[] }>(staffRoute.GET, 'GET', '/api/v1/staff', {
      as: devon.user,
    });
    expect(staffView.body.items.map((s) => s.id)).not.toContain(aisha.staffId);
  });
});
