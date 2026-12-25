import { describe, expect, it } from 'vitest';

import {
  bookingCodeFormSchema,
  bookingDetailsFormSchema,
  publicBookingSchema,
  publicReviewSchema,
  publicWaitlistSchema,
  reviewFormSchema,
  toPublicBooking,
  toPublicReview,
  toPublicWaitlist,
  waitlistFormSchema,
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

describe('waitlist form', () => {
  const base = {
    name: 'Ana',
    email: 'ana@example.com',
    phone: '',
    dateFrom: '2027-03-11',
    dateTo: '',
    preferredTime: '',
  };
  const wpick = { businessSlug: 'mikes-luxury', serviceId: pick.serviceId, verificationToken: 'v1.x.y' };

  it('builds a valid request: blanks dropped, "anyone" sends no staff', () => {
    const body = toPublicWaitlist(wpick, waitlistFormSchema.parse(base));
    expect(body).not.toHaveProperty('staffId');
    expect(body).not.toHaveProperty('dateTo');
    expect(body.preferredTime).toBeNull();
    expect(body.customer).toEqual({ name: 'Ana', email: 'ana@example.com' });
    expect(publicWaitlistSchema.safeParse(body).success).toBe(true);
  });

  it('keeps a chosen team member, a range and a preferred time', () => {
    const v = waitlistFormSchema.parse({
      ...base,
      dateTo: '2027-03-13',
      preferredTime: ' Mornings ',
      phone: '+1 416 555 0100',
    });
    const body = toPublicWaitlist({ ...wpick, staffId: pick.staffId }, v);
    expect(body).toMatchObject({ staffId: pick.staffId, dateTo: '2027-03-13', preferredTime: 'Mornings' });
    expect(publicWaitlistSchema.safeParse(body).success).toBe(true);
  });

  it('rejects an end date before the start', () => {
    const r = waitlistFormSchema.safeParse({ ...base, dateTo: '2027-03-10' });
    expect(r.error?.issues[0]?.path).toEqual(['dateTo']);
  });
});

describe('review form', () => {
  const link = { appointmentId: pick.serviceId, token: 'a'.repeat(43) };
  it('turns the chosen star into a number and a blank comment into null', () => {
    const body = toPublicReview(link, reviewFormSchema.parse({ rating: '4', comment: '  ' }));
    expect(body).toEqual({ ...link, rating: 4, comment: null });
    expect(publicReviewSchema.safeParse(body).success).toBe(true);
  });
  it('needs a rating', () => {
    expect(reviewFormSchema.safeParse({ rating: undefined, comment: '' }).error?.issues[0]?.message).toBe(
      'Choose 1 to 5 stars',
    );
  });
});
