import type { ClientDetail, ClientListItem } from '@appointly/shared';
import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { addStaff, admin, call, createShop, type Shop, type TestUser } from './harness';

const clients = await import('@/app/api/v1/clients/route');
const clientById = await import('@/app/api/v1/clients/[id]/route');
const notes = await import('@/app/api/v1/clients/[id]/notes/route');
const tags = await import('@/app/api/v1/clients/[id]/tags/route');
const block = await import('@/app/api/v1/clients/[id]/block/route');
const exportClients = await import('@/app/api/v1/export/clients.csv/route');
const exportAppts = await import('@/app/api/v1/export/appointments.csv/route');

let shop: Shop;
let devon: { user: TestUser; staffId: string };
const ids: Record<string, string> = {};

// Names chosen to stress ordering and cursor quoting.
const PEOPLE = [
  { key: 'jordan', name: 'Jordan P.', email: 'jordan@example.com', phone: '+1 416 555 0101' },
  { key: 'comma', name: 'Lee, "Sam" (Jr)', email: 'sam@example.com', phone: null },
  { key: 'formula', name: '=HYPERLINK("http://x")', email: null, phone: null },
  { key: 'zed', name: 'Zed Q.', email: 'ZED@Example.com', phone: '+1 647 555 0199' },
];

beforeAll(async () => {
  shop = await createShop();
  devon = await addStaff(shop);
  const svc = await admin
    .from('services')
    .insert({ business_id: shop.businessId, name: 'Cut' })
    .select('id')
    .single();
  for (const p of PEOPLE) {
    const { data } = await admin
      .from('customers')
      .insert({ business_id: shop.businessId, name: p.name, email: p.email, phone: p.phone })
      .select('id')
      .single();
    ids[p.key] = data?.id ?? '';
  }
  // Devon served Jordan once (a no-show) and has an upcoming booking.
  const base = Date.now() - 3 * 86_400_000;
  await admin.from('appointments').insert([
    {
      business_id: shop.businessId,
      customer_id: ids.jordan ?? '',
      staff_id: devon.staffId,
      service_id: svc.data?.id ?? '',
      starts_at: new Date(base).toISOString(),
      ends_at: new Date(base + 1_800_000).toISOString(),
      status: 'no_show',
    },
  ]);
});

describe('client list', () => {
  it('owner pages through everyone by name with a stable cursor', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const path: string = `/api/v1/clients?limit=1${cursor ? `&cursor=${cursor}` : ''}`;
      const res = await call<{ items: ClientListItem[]; nextCursor: string | null }>(
        clients.GET,
        'GET',
        path,
        {
          as: shop.owner,
        },
      );
      expect(res.status).toBe(200);
      seen.push(...res.body.items.map((c) => c.name));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(PEOPLE.length);
    expect(new Set(seen)).toEqual(new Set(PEOPLE.map((p) => p.name)));
  });

  it('searches name, email (any case) and phone; filter syntax in the query is harmless', async () => {
    const search = async (q: string) =>
      (
        await call<{ items: ClientListItem[] }>(
          clients.GET,
          'GET',
          `/api/v1/clients?q=${encodeURIComponent(q)}`,
          {
            as: shop.owner,
          },
        )
      ).body.items.map((c) => c.id);
    expect(await search('jordan')).toEqual([ids.jordan]);
    expect(await search('zed@example')).toEqual([ids.zed]);
    expect(await search('555 0199')).toEqual([ids.zed]);
    expect(await search('Lee, "Sam')).toEqual([ids.comma]);
    const weird = await call(
      clients.GET,
      'GET',
      `/api/v1/clients?q=${encodeURIComponent('a),or(id.neq.0')}`,
      {
        as: shop.owner,
      },
    );
    expect(weird.status).toBe(200);
  });

  it('staff see only clients they have served, with reliability', async () => {
    const res = await call<{ items: ClientListItem[] }>(clients.GET, 'GET', '/api/v1/clients', {
      as: devon.user,
    });
    expect(res.body.items.map((c) => c.id)).toEqual([ids.jordan]);
    expect(res.body.items[0]?.reliability).toMatchObject({ noShows: 1, badge: 'warn' });
    const other = await call(clientById.GET, 'GET', '', { as: devon.user, params: { id: ids.zed ?? '' } });
    expect(other.status).toBe(404);
  });
});

describe('client records', () => {
  it('notes: owner and serving staff; written as the caller', async () => {
    const id = ids.jordan ?? '';
    const byStaff = await call<{ note: { createdBy: string } }>(notes.POST, 'POST', '', {
      as: devon.user,
      params: { id },
      body: { note: 'Prefers mornings' },
    });
    expect(byStaff.status).toBe(201);
    expect(byStaff.body.note.createdBy).toBe(devon.user.id);
    const elsewhere = await call(notes.POST, 'POST', '', {
      as: devon.user,
      params: { id: ids.zed ?? '' },
      body: { note: 'x' },
    });
    expect(elsewhere.status).toBe(404);
    expect(
      (await call(notes.POST, 'POST', '', { as: shop.owner, params: { id }, body: { note: 'Owner note' } }))
        .status,
    ).toBe(201);
  });

  it('tags: owner only, normalised', async () => {
    const id = ids.jordan ?? '';
    const res = await call<{ tags: string[] }>(tags.PUT, 'PUT', '', {
      as: shop.owner,
      params: { id },
      body: { tags: ['VIP', ' Regular ', 'VIP'] },
    });
    expect(res.body.tags).toEqual(['Regular', 'VIP']);
    expect(
      (await call(tags.PUT, 'PUT', '', { as: devon.user, params: { id }, body: { tags: [] } })).status,
    ).toBe(403);
  });

  it('block / unblock (owner); detail shows everything the caller may see', async () => {
    const id = ids.jordan ?? '';
    expect((await call(block.POST, 'POST', '', { as: devon.user, params: { id }, body: {} })).status).toBe(
      403,
    );
    expect(
      (
        await call(block.POST, 'POST', '', {
          as: shop.owner,
          params: { id },
          body: { reason: 'Repeat no-show' },
        })
      ).status,
    ).toBe(204);

    const owner = await call<{ client: ClientDetail }>(clientById.GET, 'GET', '', {
      as: shop.owner,
      params: { id },
    });
    expect(owner.body.client).toMatchObject({
      isBlocked: true,
      blockedReason: 'Repeat no-show',
      tags: ['Regular', 'VIP'],
      reliability: { noShows: 1 },
    });
    expect(owner.body.client.notes.map((n) => n.note)).toEqual(['Owner note', 'Prefers mornings']);
    expect(owner.body.client.recent).toHaveLength(1);

    const staff = await call<{ client: ClientDetail }>(clientById.GET, 'GET', '', {
      as: devon.user,
      params: { id },
    });
    expect(staff.body.client).toMatchObject({ isBlocked: false, blockedReason: null });

    expect((await call(block.DELETE, 'DELETE', '', { as: shop.owner, params: { id } })).status).toBe(204);
    const after = await call<{ client: ClientDetail }>(clientById.GET, 'GET', '', {
      as: shop.owner,
      params: { id },
    });
    expect(after.body.client.isBlocked).toBe(false);
  });
});

describe('CSV export', () => {
  async function csv(handler: (req: NextRequest) => Promise<Response>, as: TestUser) {
    return handler(
      new NextRequest('http://localhost:3000/api/v1/export/x.csv', {
        headers: { authorization: `Bearer ${as.token}` },
      }),
    );
  }

  it('exports clients with formula cells neutralised', async () => {
    const res = await csv(exportClients.GET, shop.owner);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="clients.csv"');
    const text = await res.text();
    const lines = text
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n');
    expect(lines[0]).toMatch(/^id,name,email,phone,visits,no_shows/);
    expect(lines).toHaveLength(PEOPLE.length + 1);
    expect(text).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(text).toContain('"Lee, ""Sam"" (Jr)"');
  });

  it('exports appointments; staff are refused', async () => {
    const res = await csv(exportAppts.GET, shop.owner);
    const lines = (await res.text()).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('no_show');
    expect((await csv(exportAppts.GET, devon.user)).status).toBe(403);
  });
});
