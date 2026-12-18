import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env: Record<string, string | undefined> = {};
vi.mock('./env', () => ({ serverEnv: () => env }));

const { clientKey, rateLimit, resetMemoryRateLimits } = await import('./rate-limit');

const rule = { bucket: 'test', limit: 3, windowSec: 60 };
const T0 = Date.UTC(2027, 0, 1, 12, 0, 10);

beforeEach(() => {
  resetMemoryRateLimits();
  for (const k of Object.keys(env)) env[k] = undefined;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('rateLimit (memory)', () => {
  it('allows `limit` requests per window, then refuses with Retry-After', async () => {
    for (let i = 0; i < 3; i++) expect((await rateLimit(rule, '1.2.3.4', T0)).ok).toBe(true);
    const blocked = await rateLimit(rule, '1.2.3.4', T0 + 1000);
    expect(blocked).toEqual({ ok: false, retryAfterSec: 49 });
  });

  it('counts per identifier and per bucket, and resets with the next window', async () => {
    for (let i = 0; i < 3; i++) await rateLimit(rule, 'a', T0);
    expect((await rateLimit(rule, 'a', T0)).ok).toBe(false);
    expect((await rateLimit(rule, 'b', T0)).ok).toBe(true);
    expect((await rateLimit({ ...rule, bucket: 'other' }, 'a', T0)).ok).toBe(true);
    expect((await rateLimit(rule, 'a', T0 + 60_000)).ok).toBe(true);
  });
});

describe('rateLimit (Upstash)', () => {
  beforeEach(() => {
    env.UPSTASH_REDIS_REST_URL = 'https://redis.example.upstash.io';
    env.UPSTASH_REDIS_REST_TOKEN = 'tok';
  });

  it('sends one pipelined INCR + EXPIRE with a hashed key and honours the count', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return Promise.resolve(Response.json([{ result: 4 }, { result: 1 }]));
    });
    const r = await rateLimit(rule, '203.0.113.9', T0);
    expect(r.ok).toBe(false);
    expect(calls[0]?.url).toBe('https://redis.example.upstash.io/pipeline');
    const sent = calls[0]?.init.body;
    const cmds = JSON.parse(typeof sent === 'string' ? sent : '[]') as string[][];
    expect(cmds[0]?.[0]).toBe('INCR');
    expect(cmds[1]).toEqual(['EXPIRE', cmds[0]?.[1], '120']);
    expect(cmds[0]?.[1]).toMatch(/^rl:test:\d+:[\w-]{22}$/);
    expect(JSON.stringify(cmds)).not.toContain('203.0.113.9');
  });

  it('fails open when the store is unreachable', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('down')));
    expect((await rateLimit(rule, 'x', T0)).ok).toBe(true);
  });
});

describe('clientKey', () => {
  it('uses the first forwarded hop, then x-real-ip', () => {
    expect(clientKey(new Headers({ 'x-forwarded-for': '198.51.100.1, 10.0.0.1' }))).toBe('198.51.100.1');
    expect(clientKey(new Headers({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2');
    expect(clientKey(new Headers())).toBe('unknown');
  });
});
