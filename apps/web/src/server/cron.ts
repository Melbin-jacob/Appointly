import 'server-only';

import { createHash, timingSafeEqual } from 'node:crypto';

import { ApiError } from '@appointly/shared';
import * as Sentry from '@sentry/nextjs';
import type { NextRequest } from 'next/server';

import { serverEnv } from './env';
import { log } from './log';

/**
 * Cron route wrapper (D-09, ARCHITECTURE §3.9). Vercel Cron calls `GET /api/cron/<job>` with
 * `Authorization: Bearer $CRON_SECRET`. Anything else is refused before the job runs: no secret configured →
 * 503, wrong or missing bearer → 401. Jobs are idempotent and bounded, so a retry or overlap is harmless.
 */

function errorResponse(
  code: 'UNAUTHENTICATED' | 'SERVICE_UNAVAILABLE' | 'INTERNAL',
  status: number,
): Response {
  const err = new ApiError(code);
  return Response.json(
    { error: { code: err.code, message: err.message } },
    { status, headers: { 'cache-control': 'no-store' } },
  );
}

/** Constant-time comparison of the bearer token (hashed first, so lengths never leak). */
export function isCronAuthorized(header: string | null, secret: string): boolean {
  const given = header?.startsWith('Bearer ') ? header.slice(7) : '';
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(secret).digest();
  return given.length > 0 && timingSafeEqual(a, b);
}

export function withCron<R extends Record<string, unknown>>(job: string, run: () => Promise<R>) {
  return async (req: NextRequest): Promise<Response> => {
    const secret = serverEnv().CRON_SECRET;
    if (!secret) {
      log('error', 'CRON_SECRET is not configured', { job });
      return errorResponse('SERVICE_UNAVAILABLE', 503);
    }
    if (!isCronAuthorized(req.headers.get('authorization'), secret)) {
      return errorResponse('UNAUTHENTICATED', 401);
    }
    const started = Date.now();
    try {
      const result = await run();
      const ms = Date.now() - started;
      log('info', 'cron run', { job, ms, ...result });
      return Response.json({ job, ms, ...result }, { headers: { 'cache-control': 'no-store' } });
    } catch (e) {
      const code = typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : undefined;
      log('error', 'cron run failed', {
        job,
        code,
        cause: e instanceof Error ? e.message.slice(0, 200) : undefined,
      });
      Sentry.captureException(e, { tags: { job } });
      return errorResponse('INTERNAL', 500);
    }
  };
}
