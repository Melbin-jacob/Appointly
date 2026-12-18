import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { z } from 'zod';

import { buildPath, buildQuery, type CallResult, createApiClient } from './api-client';
import { ApiError } from './errors';

const okSchema = z.object({ ok: z.boolean() });

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('createApiClient', () => {
  it('sends bearer token, business id and JSON body', async () => {
    const fetchImpl = vi.fn((_url: string, _init?: RequestInit) =>
      Promise.resolve(jsonResponse({ ok: true })),
    );
    const api = createApiClient({
      baseUrl: 'https://x.test/api/v1',
      getAccessToken: () => Promise.resolve('tok'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    await expect(
      api.request('/me', okSchema, { method: 'POST', body: { a: 1 }, businessId: 'b1' }),
    ).resolves.toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('https://x.test/api/v1/me');
    expect(init?.headers).toMatchObject({
      authorization: 'Bearer tok',
      'x-business-id': 'b1',
      'content-type': 'application/json',
    });
    expect(init?.body).toBe('{"a":1}');
  });

  it('turns error bodies into ApiError with the server code', async () => {
    const api = createApiClient({
      baseUrl: '',
      fetchImpl: () =>
        Promise.resolve(jsonResponse({ error: { code: 'SLOT_TAKEN', message: 'taken' } }, 409)),
    });
    const err = await api.request('/x', okSchema).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('SLOT_TAKEN');
    expect((err as ApiError).status).toBe(409);
  });

  it('maps network failures and unexpected payloads', async () => {
    const down = createApiClient({
      baseUrl: '',
      fetchImpl: () => Promise.reject(new TypeError('fail')),
    });
    expect(((await down.request('/x', okSchema).catch((e: unknown) => e)) as ApiError).code).toBe(
      'SERVICE_UNAVAILABLE',
    );
    const weird = createApiClient({
      baseUrl: '',
      fetchImpl: () => Promise.resolve(jsonResponse({ nope: 1 })),
    });
    expect(((await weird.request('/x', okSchema).catch((e: unknown) => e)) as ApiError).code).toBe(
      'INTERNAL',
    );
  });
});

describe('api.call', () => {
  const id = '00000000-0000-4000-8000-000000000001';

  function client(res: () => Response) {
    const fetchImpl = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(res()));
    return {
      api: createApiClient({ baseUrl: '/api/v1', fetchImpl: fetchImpl as unknown as typeof fetch }),
      fetchImpl,
    };
  }

  it('fills path params, method and body from the registry', async () => {
    const { api, fetchImpl } = client(() => jsonResponse({ appointment: null }, 200));
    await api
      .call('appointments.decide', { params: { id }, body: { accepted: true }, businessId: 'b1' })
      .catch(() => undefined);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(`/api/v1/appointments/${id}/decision`);
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"accepted":true}');
    expect(init?.headers).toMatchObject({ 'x-business-id': 'b1' });
  });

  it('serializes query: arrays repeat the key, booleans and numbers stringify, undefined is dropped', async () => {
    const { api, fetchImpl } = client(() => jsonResponse({ items: [], nextCursor: null }));
    await api.call('appointments.list', {
      query: { status: ['pending', 'accepted'], limit: 20, cursor: undefined },
    });
    await api.call('notifications.list', { query: { unreadOnly: true } });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('/api/v1/appointments?status=pending&status=accepted&limit=20');
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('/api/v1/notifications?unreadOnly=true');
  });

  it('url-encodes path params', async () => {
    const { api, fetchImpl } = client(() => new Response(null, { status: 204 }));
    await expect(
      api.call('devices.unregister', { params: { token: 'ExponentPushToken[a/b]' } }),
    ).resolves.toBeNull();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('/api/v1/devices/ExponentPushToken%5Ba%2Fb%5D');
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe('DELETE');
  });

  it('returns CSV as text', async () => {
    const { api, fetchImpl } = client(
      () => new Response('a,b\n1,2\n', { status: 200, headers: { 'content-type': 'text/csv' } }),
    );
    await expect(api.call('export.clientsCsv')).resolves.toBe('a,b\n1,2\n');
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({ accept: 'text/csv' });
  });

  it('sends the idempotency key and parses the response with the endpoint schema', async () => {
    const { api, fetchImpl } = client(() => jsonResponse({ unexpected: true }, 201));
    await expect(
      api.call('public.createBooking', { body: {} as never, idempotencyKey: 'k-123456789' }),
    ).rejects.toMatchObject({ code: 'INTERNAL' });
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({ 'idempotency-key': 'k-123456789' });
  });

  it('checks argument types at compile time', () => {
    const { api } = client(() => jsonResponse({}));
    const typeOnly = (): void => {
      // @ts-expect-error -- path params are required when the path has `:id`
      void api.call('appointments.get', {});
      // @ts-expect-error -- unknown endpoint names are rejected
      void api.call('appointments.nope');
      // @ts-expect-error -- the body must match the endpoint's schema
      void api.call('appointments.decide', { params: { id }, body: { accepted: 'maybe' } });
      // @ts-expect-error -- public bookings need an Idempotency-Key
      void api.call('public.createBooking', { body: {} as never });
      void api.call('me.get');
    };
    expect(typeof typeOnly).toBe('function');
    expectTypeOf<CallResult<'services.delete'>>().toBeNull();
    expectTypeOf<CallResult<'export.clientsCsv'>>().toBeString();
    expectTypeOf<CallResult<'me.get'>['userId']>().toBeString();
  });

  it('reports a missing path param before sending', () => {
    expect(() => buildPath('/staff/:id/time-off/:timeOffId', { id })).toThrow(ApiError);
    expect(buildQuery({})).toBe('');
  });
});
