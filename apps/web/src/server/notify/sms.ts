import 'server-only';

import { serverEnv } from '../env';
import { log } from '../log';

/** E.164 after removing spaces, dashes, dots and brackets; null if the number cannot be used for SMS. */
export function toE164(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const compact = phone.replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(compact) ? compact : null;
}

export interface SmsGate {
  /** Platform admin turned SMS on for this business (paid add-on, audited in `sms_audit`). */
  businessEnabled: boolean;
  /** The customer agreed to texts (`customers.sms_consent_at`). */
  consented: boolean;
  phone: string | null | undefined;
}

/** Every condition must hold, and Twilio must be configured; otherwise nothing is sent. */
export function smsRecipient(gate: SmsGate): string | null {
  const env = serverEnv();
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) return null;
  if (!gate.businessEnabled || !gate.consented) return null;
  return toE164(gate.phone);
}

/** Send one text through Twilio. Best effort: logs the kind and status only, never the number or body. */
export async function sendSms(to: string, body: string, kind: string): Promise<boolean> {
  const env = serverEnv();
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) return false;
  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ To: to, From: env.TWILIO_FROM_NUMBER, Body: body.slice(0, 320) }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) {
      log('error', 'sms send failed', { kind, status: res.status });
      return false;
    }
    return true;
  } catch (e) {
    log('error', 'sms send failed', { kind, cause: e instanceof Error ? e.name : typeof e });
    return false;
  }
}
