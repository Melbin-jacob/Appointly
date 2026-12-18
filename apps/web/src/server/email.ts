import 'server-only';

import { BRAND } from '@appointly/shared';

import { serverEnv } from './env';
import { log } from './log';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML part (server/notify/templates.ts); every value in it must already be escaped. */
  html?: string;
  /** Short machine tag for logs (never the address). */
  kind: string;
}

/**
 * Local dev only: deliver to the Supabase stack's Mailpit (HTTP send API) so emails can be read at
 * http://127.0.0.1:54324 and by the e2e smoke test. Never used in production or when Resend is configured.
 */
async function sendToMailpit(base: string, mail: OutgoingEmail): Promise<boolean> {
  try {
    const res = await fetch(new URL('/api/v1/send', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        From: { Email: BRAND.emails.noReply, Name: BRAND.name },
        To: [{ Email: mail.to }],
        Subject: mail.subject,
        Text: mail.text,
        ...(mail.html ? { HTML: mail.html } : {}),
        Tags: [mail.kind],
      }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) log('error', 'mailpit send failed', { kind: mail.kind, status: res.status });
    return res.ok;
  } catch (e) {
    log('error', 'mailpit send failed', { kind: mail.kind, cause: e instanceof Error ? e.name : typeof e });
    return false;
  }
}

/**
 * Send one transactional email through Resend. Without `RESEND_API_KEY` (local dev, tests) nothing is sent —
 * except to Mailpit when `MAILPIT_URL` is set outside production — and `false` is returned, so callers must not depend on delivery (e.g. invites also return a copyable link).
 * Failures are logged with the kind only — never the recipient or body.
 */
export async function sendEmail(mail: OutgoingEmail): Promise<boolean> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY) {
    if (env.MAILPIT_URL && env.VERCEL_ENV !== 'production') return sendToMailpit(env.MAILPIT_URL, mail);
    log('info', 'email skipped: RESEND_API_KEY not set', { kind: mail.kind });
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM ?? `${BRAND.name} <${BRAND.emails.noReply}>`,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        ...(mail.html ? { html: mail.html } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      log('error', 'email send failed', { kind: mail.kind, status: res.status });
      return false;
    }
    return true;
  } catch (e) {
    log('error', 'email send failed', { kind: mail.kind, cause: e instanceof Error ? e.name : typeof e });
    return false;
  }
}
