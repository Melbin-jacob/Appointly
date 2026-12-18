import 'server-only';

import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import { hashInviteToken, tokenPepper } from './invite-token';

/**
 * Tokens for the public booking flow, all keyed by the server pepper with a purpose label (domain
 * separation), so a value minted for one purpose never verifies as another:
 *   - email codes (D-14): 6 digits; only HMAC(email, code) is stored;
 *   - verification tokens: stateless, signed `v1.<payload>.<mac>`, scoped to one email + business, 30 min;
 *   - manage tokens: derived from the booking id (an idempotent replay returns the same link); only
 *     HMAC(token) is stored, like invite tokens.
 */

const VERIFICATION_TTL_MS = 30 * 60_000;

function mac(purpose: string, data: string): Buffer {
  return createHmac('sha256', tokenPepper()).update(`${purpose}\n${data}`).digest();
}

export function generateEmailCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashEmailCode(email: string, code: string): string {
  return mac('email-code', `${email.trim().toLowerCase()}\n${code}`).toString('hex');
}

export interface Verification {
  email: string;
  businessId: string;
}

export function signVerificationToken(v: Verification, now = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ e: v.email.trim().toLowerCase(), b: v.businessId, x: now + VERIFICATION_TTL_MS }),
  ).toString('base64url');
  return `v1.${payload}.${mac('verification-token', payload).toString('base64url')}`;
}

/** The verified email + business, or null when the token is malformed, forged or expired. */
export function readVerificationToken(token: string, now = Date.now()): Verification | null {
  const [version, payload, sig] = token.split('.');
  if (version !== 'v1' || !payload || !sig) return null;
  const expected = mac('verification-token', payload);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof data === 'object' &&
      data !== null &&
      'e' in data &&
      'b' in data &&
      'x' in data &&
      typeof data.e === 'string' &&
      typeof data.b === 'string' &&
      typeof data.x === 'number' &&
      data.x > now
    ) {
      return { email: data.e, businessId: data.b };
    }
  } catch {
    // fall through
  }
  return null;
}

/** 43-char base64url link token for a booking (matches `manageTokenSchema`). */
export function manageTokenFor(appointmentId: string): string {
  return mac('manage-token', appointmentId).toString('base64url');
}

/** The stored form of a manage token (`appointments.manage_token_hash`). */
export const hashManageToken = hashInviteToken;
