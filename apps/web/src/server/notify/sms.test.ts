import { beforeEach, describe, expect, it } from 'vitest';

import { resetServerEnvCache } from '../env';
import { smsRecipient, toE164 } from './sms';

beforeEach(() => {
  process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test';
  process.env.TWILIO_ACCOUNT_SID = 'AC_test';
  process.env.TWILIO_AUTH_TOKEN = 'token';
  process.env.TWILIO_FROM_NUMBER = '+15550000000';
  resetServerEnvCache();
});

describe('sms gate', () => {
  it('normalises E.164 numbers and rejects local ones', () => {
    expect(toE164('+1 (416) 555-0101')).toBe('+14165550101');
    expect(toE164('416-555-0101')).toBeNull();
    expect(toE164('')).toBeNull();
    expect(toE164(null)).toBeNull();
  });

  it('needs the add-on, consent and a usable number', () => {
    const ok = { businessEnabled: true, consented: true, phone: '+1 416 555 0101' };
    expect(smsRecipient(ok)).toBe('+14165550101');
    expect(smsRecipient({ ...ok, businessEnabled: false })).toBeNull();
    expect(smsRecipient({ ...ok, consented: false })).toBeNull();
    expect(smsRecipient({ ...ok, phone: '555 0101' })).toBeNull();
  });

  it('is off platform-wide without Twilio credentials', () => {
    process.env.TWILIO_AUTH_TOKEN = '';
    resetServerEnvCache();
    expect(smsRecipient({ businessEnabled: true, consented: true, phone: '+14165550101' })).toBeNull();
  });
});
