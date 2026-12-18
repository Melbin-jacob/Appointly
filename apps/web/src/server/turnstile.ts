import 'server-only';

import { ApiError } from '@appointly/shared';

import { serverEnv } from './env';
import { log } from './log';

/**
 * Cloudflare Turnstile check for public endpoints that send email (D-14). Without
 * `TURNSTILE_SECRET_KEY` the check is skipped outside production (local dev, tests, previews) and the
 * endpoint is unavailable in production, so a missing secret can never open it up.
 */
export async function verifyTurnstile(token: string, ip: string | null): Promise<void> {
  const env = serverEnv();
  if (!env.TURNSTILE_SECRET_KEY) {
    if (env.VERCEL_ENV === 'production') {
      log('error', 'TURNSTILE_SECRET_KEY is not configured');
      throw new ApiError('SERVICE_UNAVAILABLE');
    }
    return;
  }
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token });
  if (ip) form.set('remoteip', ip);
  let ok: boolean;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(5_000),
    });
    const data: unknown = await res.json();
    ok = typeof data === 'object' && data !== null && 'success' in data && data.success === true;
  } catch (e) {
    log('error', 'turnstile verify failed', { cause: e instanceof Error ? e.name : typeof e });
    throw new ApiError('SERVICE_UNAVAILABLE');
  }
  if (!ok) throw new ApiError('VERIFICATION_REQUIRED', 'Please complete the check and try again');
}

/** First hop of x-forwarded-for (Vercel sets it), for Turnstile's optional remoteip. */
export function clientIp(headers: Headers): string | null {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
}
