import { describe, expect, it } from 'vitest';

import {
  bookingCodeFormSchema,
  bookingDetailsFormSchema,
  publicBookingSchema,
  toPublicBooking,
} from './public';

const pick = {
  businessSlug: 'mikes-luxury',
  serviceId: '0e4c5d6a-1111-4000-8000-000000000001',
  staffId: '0e4c5d6a-1111-4000-8000-000000000002',
  start: '2027-03-11T15:00:00Z',
  verificationToken: 'v1.x.y',
};

describe('booking details form', () => {
  it('maps blanks away and builds a valid booking request', () => {
    const v = bookingDetailsFormSchema.parse({
      name: ' Ana Client ',
      email: 'ana@example.com',
      phone: '',
      note: '  ',
      smsConsent: true,
    });
    const body = toPublicBooking(pick, v);
    expect(body.customer).toEqual({ name: 'Ana Client', email: 'ana@example.com' });
    expect(body.note).toBeNull();
    // No phone → no SMS, whatever the box said.
    expect(body.consent).toEqual({ email: true, sms: false });
    expect(publicBookingSchema.safeParse(body).success).toBe(true);
  });

  it('keeps the phone and SMS consent together', () => {
    const v = bookingDetailsFormSchema.parse({
      name: 'Ana',
      email: 'ana@example.com',
      phone: '+1 416 555 0100',
      note: 'Short on the sides',
      smsConsent: true,
    });
    const body = toPublicBooking(pick, v);
    expect(body.customer.phone).toBeDefined();
    expect(body.consent.sms).toBe(true);
    expect(body.note).toBe('Short on the sides');
    expect(publicBookingSchema.safeParse(body).success).toBe(true);
  });

  it('requires a name and a valid email', () => {
    const r = bookingDetailsFormSchema.safeParse({
      name: ' ',
      email: 'nope',
      phone: '',
      note: '',
      smsConsent: false,
    });
    expect(r.error?.issues.map((i) => i.path[0]).sort()).toEqual(['email', 'name']);
  });

  it('accepts only a 6-digit code', () => {
    expect(bookingCodeFormSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(bookingCodeFormSchema.safeParse({ code: '12345' }).success).toBe(false);
  });
});
