import type { Messages } from './messages';

/** Supabase Auth error → user copy (web and mobile). Unknown errors get a generic message (never raw server text). */
export function authErrorMessage(
  error: { code?: string | undefined; status?: number | undefined } | null,
  t: Messages,
): string {
  if (!error) return t.errors.INTERNAL;
  switch (error.code) {
    case 'invalid_credentials':
      return t.auth.invalidCredentials;
    case 'email_not_confirmed':
      return t.errors.EMAIL_NOT_CONFIRMED;
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return t.errors.RATE_LIMITED;
    case 'weak_password':
      return t.auth.weakPassword;
    case 'same_password':
      return t.auth.samePassword;
    case 'otp_expired':
    case 'flow_state_expired':
      return t.auth.linkInvalid;
    default:
      return error.status === 429 ? t.errors.RATE_LIMITED : t.errors.INTERNAL;
  }
}
