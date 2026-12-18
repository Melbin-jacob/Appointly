import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { createApiClient } from './api-client';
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
