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
 * Send one transactional email through Resend. Without `RESEND_API_KEY` (local dev, tests) nothing is sent
 * and `false` is returned, so callers must not depend on delivery (e.g. invites also return a copyable link).
 * Failures are logged with the kind only — never the recipient or body.
 */
export async function sendEmail(mail: OutgoingEmail): Promise<boolean> {
  const env = serverEnv();
  if (!env.RESEND_API_KEY) {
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
