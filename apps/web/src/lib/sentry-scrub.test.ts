import type { ErrorEvent } from '@sentry/nextjs';
import { describe, expect, it } from 'vitest';

import { scrubEvent } from './sentry-scrub';

describe('scrubEvent', () => {
  it('removes request data, headers and PII', () => {
    const event = {
      type: undefined,
      message: 'Booking for jordan@example.com +1 (416) 555-0100 failed',
      request: {
        url: 'https://x.test/book?token=secret',
        data: { name: 'Jordan' },
        cookies: { a: 'b' },
        headers: { authorization: 'Bearer x' },
      },
      user: { id: 'u1', email: 'mike@example.com', ip_address: '1.2.3.4' },
      exception: { values: [{ value: 'duplicate key for sam@example.com' }] },
    } as unknown as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.request).toEqual({ url: 'https://x.test/book' });
    expect(out.user).toEqual({ id: 'u1' });
    expect(out.message).toBe('Booking for [email] [phone] failed');
    expect(out.exception?.values?.[0]?.value).toBe('duplicate key for [email]');
  });
});
