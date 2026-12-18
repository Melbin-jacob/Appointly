import { en } from '@appointly/shared/copy';

/** Supabase Auth error → user copy (mirrors web; unknown errors stay generic). */
export function authErrorMessage(
  error: { code?: string | undefined; status?: number | undefined } | null,
): string {
  if (!error) return en.errors.INTERNAL;
  switch (error.code) {
    case 'invalid_credentials':
      return en.auth.invalidCredentials;
    case 'email_not_confirmed':
      return en.errors.EMAIL_NOT_CONFIRMED;
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return en.errors.RATE_LIMITED;
    case 'weak_password':
      return 'Choose a stronger password: at least 10 characters with letters and numbers.';
    default:
      return error.status === 429 ? en.errors.RATE_LIMITED : en.errors.INTERNAL;
  }
}
