import 'server-only';

import { createHash } from 'node:crypto';

import { serverEnv } from './env';
import { log } from './log';

/**
 * Fixed-window rate limiting (ARCHITECTURE §2). Shared counters live in Upstash Redis (REST API, so no client
 * library: one pipelined INCR + EXPIRE per check); without Upstash, counters are kept in process memory, which is
 * fine for local dev but per-instance only — so production without Upstash logs an error. If Upstash is
 * unreachable the request is allowed (fail open, logged): an outage must not take the booking page down.
 * Keys hold a hash of the client identifier, never a raw IP.
 */

export interface RateLimitRule {
  /** Short name, part of the key: requests in different buckets never share a counter. */
  bucket: string;
  limit: number;
  windowSec: number;
}

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until the current window ends (for `Retry-After`). */
  retryAfterSec: number;
}

/** ARCHITECTURE §2: public endpoints 30/min/IP; auth-adjacent 10/min/IP; email-code requests stricter. */
export const RATE_LIMITS = {
  public: { bucket: 'public', limit: 30, windowSec: 60 },
  auth: { bucket: 'auth', limit: 10, windowSec: 60 },
  verifyStart: { bucket: 'verify-start', limit: 5, windowSec: 60 },
} as const satisfies Record<string, RateLimitRule>;

// ── In-memory store ────────────────────────────────────────────────────────────────────────────────────
const memory = new Map<string, { count: number; expiresAt: number }>();

function memoryIncr(key: string, ttlMs: number, now: number): number {
  if (memory.size > 10_000) {
    for (const [k, v] of memory) if (v.expiresAt <= now) memory.delete(k);
  }
  const cur = memory.get(key);
  if (!cur || cur.expiresAt <= now) {
    memory.set(key, { count: 1, expiresAt: now + ttlMs });
    return 1;
  }
  cur.count += 1;
  return cur.count;
}

/** Test hook. */
export function resetMemoryRateLimits(): void {
  memory.clear();
}

// ── Upstash REST store ─────────────────────────────────────────────────────────────────────────────────
async function upstashIncr(url: string, token: string, key: string, ttlSec: number): Promise<number> {
  const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, String(ttlSec)],
    ]),
    signal: AbortSignal.timeout(1_500),
  });
  if (!res.ok) throw new Error(`upstash ${String(res.status)}`);
  const data: unknown = await res.json();
  const first: unknown = Array.isArray(data) ? data[0] : undefined;
  const n =
    typeof first === 'object' && first !== null && 'result' in first ? Number(first.result) : Number.NaN;
  if (!Number.isFinite(n)) throw new Error('upstash: unexpected reply');
  return n;
}

let warnedNoUpstash = false;

/** Count one request for `identifier` under `rule`. */
export async function rateLimit(
  rule: RateLimitRule,
  identifier: string,
  now = Date.now(),
): Promise<RateLimitResult> {
  const windowMs = rule.windowSec * 1000;
  const windowIndex = Math.floor(now / windowMs);
  const retryAfterSec = Math.max(1, Math.ceil(((windowIndex + 1) * windowMs - now) / 1000));
  const id = createHash('sha256').update(identifier).digest('base64url').slice(0, 22);
  const key = `rl:${rule.bucket}:${String(windowIndex)}:${id}`;

  const env = serverEnv();
  let count: number;
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    try {
      count = await upstashIncr(
        env.UPSTASH_REDIS_REST_URL,
        env.UPSTASH_REDIS_REST_TOKEN,
        key,
        rule.windowSec * 2,
      );
    } catch (e) {
      log('error', 'rate limit store unavailable; allowing request', {
        bucket: rule.bucket,
        cause: e instanceof Error ? e.message.slice(0, 100) : typeof e,
      });
      return { ok: true, retryAfterSec };
    }
  } else {
    if (env.VERCEL_ENV === 'production' && !warnedNoUpstash) {
      warnedNoUpstash = true;
      log('error', 'UPSTASH_REDIS_REST_URL/TOKEN not configured: rate limits are per instance only');
    }
    count = memoryIncr(key, windowMs, now);
  }
  return { ok: count <= rule.limit, retryAfterSec };
}

/**
 * The caller's IP: first hop of `x-forwarded-for` (Vercel sets it and overwrites client-supplied values),
 * then `x-real-ip`; 'unknown' locally.
 */
export function clientKey(headers: Headers): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip')?.trim() || 'unknown'
  );
}
