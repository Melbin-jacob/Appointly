import type { Invite, InviteLookupResponse, Staff } from '@appointly/shared';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, createUser, type Shop } from './harness';

const invites = await import('@/app/api/v1/invites/route');
const inviteById = await import('@/app/api/v1/invites/[id]/route');
const resend = await import('@/app/api/v1/invites/[id]/resend/route');
const lookup = await import('@/app/api/v1/invites/lookup/route');
const accept = await import('@/app/api/v1/invites/accept/route');
const staffMe = await import('@/app/api/v1/staff/me/route');

interface Issued {
  id: string;
  expiresAt: string;
  link: string;
}

let shop: Shop;
beforeAll(async () => {
  shop = await createShop();
});

const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
  weekday,
  isWorking: weekday < 5,
  startMin: 600,
  endMin: 1080,
}));
const tokenOf = (link: string) => link.split('/join/')[1] ?? '';

async function invite(name = 'Aisha M.', email = 'aisha@example.com') {
  const res = await call<Issued>(invites.POST, 'POST', '/api/v1/invites', {
    as: shop.owner,
    body: { name, email, role: 'Stylist' },
  });
  expect(res.status).toBe(201);
  return res.body;
}

describe('owner invite management', () => {
  it('creates an invite with a personal link and stores only a hash', async () => {
    const issued = await invite();
    expect(issued.link).toMatch(/^http:\/\/localhost:3000\/join\/[A-Za-z0-9_-]{43}$/);
    const days = (Date.parse(issued.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThanOrEqual(14);
    const { data } = await admin.from('staff_invites').select('token_hash').eq('id', issued.id).single();
    expect(data?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(data?.token_hash).not.toContain(tokenOf(issued.link));

    const list = await call<{ items: Invite[] }>(invites.GET, 'GET', '/api/v1/invites', { as: shop.owner });
    expect(list.body.items.find((i) => i.id === issued.id)).toMatchObject({
      status: 'pending',
      role: 'Stylist',
    });
  });

  it('is owner-only', async () => {
    const staff = await addStaff(shop);
    const res = await call(invites.POST, 'POST', '/api/v1/invites', {
      as: staff.user,
      body: { name: 'X', email: 'x@example.com' },
    });
    expect(res.status).toBe(403);
    const list = await call(invites.GET, 'GET', '/api/v1/invites', { as: staff.user });
    expect(list.status).toBe(403);
  });

  it('resend rotates the link; revoke kills it; settled invites cannot change', async () => {
    const first = await invite('Marcus B.', 'marcus@example.com');
    const again = await call<Issued>(resend.POST, 'POST', '', { as: shop.owner, params: { id: first.id } });
    expect(again.status).toBe(200);
    expect(again.body.link).not.toBe(first.link);
    const old = await call(lookup.POST, 'POST', '', { body: { token: tokenOf(first.link) } });
    expect(old.status).toBe(404);
    expect((await call(lookup.POST, 'POST', '', { body: { token: tokenOf(again.body.link) } })).status).toBe(
      200,
    );

    const revoked = await call(inviteById.DELETE, 'DELETE', '', { as: shop.owner, params: { id: first.id } });
    expect(revoked.status).toBe(204);
    const dead = await call<{ error: { code: string } }>(lookup.POST, 'POST', '', {
      body: { token: tokenOf(again.body.link) },
    });
    expect(dead.body.error.code).toBe('INVITE_NOT_FOUND');
    const twice = await call(inviteById.DELETE, 'DELETE', '', { as: shop.owner, params: { id: first.id } });
    expect(twice.status).toBe(409);
  });

  it("cannot touch another business's invite", async () => {
    const mine = await invite('Ola', 'ola@example.com');
    const rival = await createShop();
    const res = await call(inviteById.DELETE, 'DELETE', '', { as: rival.owner, params: { id: mine.id } });
    expect(res.status).toBe(404);
    const re = await call(resend.POST, 'POST', '', { as: rival.owner, params: { id: mine.id } });
    expect(re.status).toBe(404);
  });
});

describe('join flow', () => {
  it('lookup is public and shows the business; malformed tokens are rejected', async () => {
    const issued = await invite('Priya', 'priya@example.com');
    const res = await call<InviteLookupResponse>(lookup.POST, 'POST', '', {
      body: { token: tokenOf(issued.link) },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      name: 'Priya',
      email: 'priya@example.com',
      role: 'Stylist',
      businessName: 'Integration Cuts',
    });
    expect((await call(lookup.POST, 'POST', '', { body: { token: 'short' } })).status).toBe(400);
  });

  it('expired invites answer 410', async () => {
    const issued = await invite('Late', 'late@example.com');
    await admin
      .from('staff_invites')
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('id', issued.id);
    const res = await call<{ error: { code: string } }>(lookup.POST, 'POST', '', {
      body: { token: tokenOf(issued.link) },
    });
    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('INVITE_EXPIRED');
  });

  it('accept links the signed-in account, is idempotent for them and single-use for others', async () => {
    const issued = await invite('Aisha M.', 'aisha@example.com');
    const joiner = await createUser('joiner');
    const body = {
      token: tokenOf(issued.link),
      profile: { displayName: 'Aisha M.', role: 'Stylist' },
      hours,
    };

    expect((await call(accept.POST, 'POST', '', { body })).status).toBe(401);

    const res = await call<{ staff: Staff }>(accept.POST, 'POST', '', { as: joiner, body });
    expect(res.status).toBe(201);
    expect(res.body.staff).toMatchObject({
      displayName: 'Aisha M.',
      role: 'Stylist',
      email: joiner.email,
      hasLogin: true,
    });

    const retry = await call<{ staff: Staff }>(accept.POST, 'POST', '', { as: joiner, body });
    expect(retry.status).toBe(201);
    expect(retry.body.staff.id).toBe(res.body.staff.id);

    const other = await createUser('other');
    expect((await call(accept.POST, 'POST', '', { as: other, body })).status).toBe(404);

    // The new staff member now has a membership and sees their own profile through RLS.
    const me = await call<{ staff: Staff }>(staffMe.GET, 'GET', '/api/v1/staff/me', {
      as: joiner,
      businessId: shop.businessId,
    });
    expect(me.status).toBe(200);
    expect(me.body.staff.id).toBe(res.body.staff.id);

    const list = await call<{ items: Invite[] }>(invites.GET, 'GET', '', { as: shop.owner });
    expect(list.body.items.find((i) => i.id === issued.id)?.status).toBe('accepted');
  });

  it('the owner cannot accept an invite to their own business', async () => {
    const issued = await invite('Self', 'self@example.com');
    const res = await call<{ error: { code: string } }>(accept.POST, 'POST', '', {
      as: shop.owner,
      body: { token: tokenOf(issued.link), profile: { displayName: 'Me' }, hours },
    });
    expect(res.status).toBe(409);
  });

  it('rejects photo URLs that are not this business’s uploads', async () => {
    const issued = await invite('Pic', 'pic@example.com');
    const joiner = await createUser('pic');
    const res = await call(accept.POST, 'POST', '', {
      as: joiner,
      body: {
        token: tokenOf(issued.link),
        profile: { displayName: 'Pic', photoUrl: 'https://evil.example.com/x.png' },
        hours,
      },
    });
    expect(res.status).toBe(400);
  });
});
