import { ApiError } from '@appointly/shared';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { fakeDb } from '@/test/fake-db';

vi.mock('@/server/supabase', () => ({
  createCookieClient: () => Promise.resolve(fakeDb({ claims: null })),
  createBearerClient: () => fakeDb({ claims: null }),
}));
vi.mock('@/server/env', () => ({ serverEnv: () => ({ PLATFORM_ADMIN_EMAILS: [] }) }));
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

const { readBodyText, withApi } = await import('./with-api');
const { resetMemoryRateLimits } = await import('./rate-limit');

const echo = withApi({
  auth: 'public',
  cors: true,
  body: z.object({ text: z.string() }),
  response: z.object({ length: z.number() }),
  handler: ({ body }) => Promise.resolve({ length: body.text.length }),
});

function post(body: string, ip = '198.51.100.7', extra: Record<string, string> = {}) {
  return new NextRequest('http://localhost:3000/api/v1/public/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...extra },
    body,
  });
}

beforeEach(() => {
  resetMemoryRateLimits();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('public route limits', () => {
  it('rate limits per IP with 429 RATE_LIMITED, Retry-After and CORS headers', async () => {
    for (let i = 0; i < 30; i++) expect((await echo(post('{"text":"hi"}'))).status).toBe(200);
    const res = await echo(post('{"text":"hi"}'));
    expect(res.status).toBe(429);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('RATE_LIMITED');
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-expose-headers')).toContain('retry-after');
    expect((await echo(post('{"text":"hi"}', '198.51.100.8'))).status).toBe(200);
  });

  it('refuses bodies over 16 KB on public routes', async () => {
    const res = await echo(post(JSON.stringify({ text: 'x'.repeat(17 * 1024) })));
    expect(res.status).toBe(413);
  });

  it('refuses very long URLs on public routes', async () => {
    const res = await echo(
      new NextRequest(`http://localhost:3000/api/v1/public/x?q=${'a'.repeat(2100)}`, {
        method: 'POST',
        body: '{"text":"a"}',
      }),
    );
    expect(res.status).toBe(400);
  });
});

describe('readBodyText', () => {
  function streamed(chunks: number, size: number, declared?: string): Request {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ >= chunks) controller.close();
        else controller.enqueue(new Uint8Array(size).fill(97));
      },
    });
    return new Request('http://x/', {
      method: 'POST',
      body,
      headers: declared ? { 'content-length': declared } : {},
      // @ts-expect-error -- `duplex` is required by Node for streamed request bodies but missing from lib.dom types
      duplex: 'half',
    });
  }

  it('stops reading at the limit when no length is declared', async () => {
    await expect(readBodyText(streamed(100, 1024), 4096)).rejects.toThrow(ApiError);
  });

  it('refuses a declared length over the limit without reading', async () => {
    await expect(readBodyText(streamed(1, 10, '999999'), 4096)).rejects.toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
    });
  });

  it('returns bodies within the limit', async () => {
    expect(await readBodyText(streamed(2, 1000), 4096)).toBe('a'.repeat(2000));
  });
});
