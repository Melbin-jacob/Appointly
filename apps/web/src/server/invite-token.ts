import 'server-only';

import { createHmac, randomBytes } from 'node:crypto';

import { ApiError } from '@appointly/shared';

import { serverEnv } from './env';
import { log } from './log';

/** 32 random bytes, base64url (43 chars) — matches `inviteTokenSchema`. Shown once; never stored. */
export function generateInviteToken(): string {
  return randomBytes(32).toString('base64url');
}

/** HMAC-SHA256(token, INVITE_TOKEN_PEPPER) as hex: the only form stored (`staff_invites.token_hash`). */
export function hashInviteToken(token: string): string {
  return createHmac('sha256', tokenPepper()).update(token).digest('hex');
}

/** The server-side HMAC key for every link token (invites, manage links, verification). 503 without it. */
export function tokenPepper(): string {
  const pepper = serverEnv().INVITE_TOKEN_PEPPER;
  if (!pepper) {
    log('error', 'INVITE_TOKEN_PEPPER is not configured');
    throw new ApiError('SERVICE_UNAVAILABLE');
  }
  return pepper;
}

export function inviteLink(token: string): string {
  return new URL(`/join/${token}`, serverEnv().NEXT_PUBLIC_APP_URL).toString();
}

export function inviteExpiry(now = Date.now()): string {
  return new Date(now + serverEnv().INVITE_TTL_DAYS * 86_400_000).toISOString();
}
