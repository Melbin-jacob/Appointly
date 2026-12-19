import { describe, expect, it } from 'vitest';

import {
  acceptInviteSchema,
  type BookingForm,
  bookingFormSchema,
  businessHoursSchema,
  createAppointmentSchema,
  createServiceSchema,
  createTimeOffSchema,
  listAppointmentsQuerySchema,
  publicBookingSchema,
  reliabilityBadge,
  serviceFormSchema,
  specialDaySchema,
  toCreateAppointment,
  toServiceInput,
  toUpdateAppointment,
  updateBusinessSchema,
  updateMyStaffSchema,
  updateServiceSchema,
  uploadRequestSchema,
} from './index';

const uuid = '10000000-0000-4000-8000-000000000001';
const week = (over: Partial<{ isOpen: boolean; openMin: number; closeMin: number }> = {}) =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isOpen: weekday < 6,
    openMin: 540,
    closeMin: 1080,
    ...over,
  }));

describe('reliabilityBadge', () => {
  it('is red at two or more no-shows, amber for any other strike', () => {
    expect(reliabilityBadge({ noShows: 0, lateCancels: 0 })).toBe('none');
    expect(reliabilityBadge({ noShows: 0, lateCancels: 1 })).toBe('warn');
    expect(reliabilityBadge({ noShows: 1, lateCancels: 0 })).toBe('warn');
    expect(reliabilityBadge({ noShows: 2, lateCancels: 0 })).toBe('red');
  });
});

describe('hours', () => {
  it('needs exactly one entry per weekday with open < close', () => {
    expect(businessHoursSchema.safeParse({ slotMinutes: 30, weekdays: week() }).success).toBe(true);
    expect(businessHoursSchema.safeParse({ slotMinutes: 20, weekdays: week() }).success).toBe(false);
    expect(businessHoursSchema.safeParse({ slotMinutes: 30, weekdays: week().slice(1) }).success).toBe(false);
    const dup = week();
    dup[6] = { weekday: 0, isOpen: true, openMin: 540, closeMin: 1080 };
    expect(businessHoursSchema.safeParse({ slotMinutes: 30, weekdays: dup }).success).toBe(false);
    expect(
      businessHoursSchema.safeParse({ slotMinutes: 30, weekdays: week({ closeMin: 540 }) }).success,
    ).toBe(false);
    expect(
      businessHoursSchema.safeParse({ slotMinutes: 30, weekdays: week({ closeMin: 1441 }) }).success,
    ).toBe(false);
  });

  it('special days are either closed or have a valid range', () => {
    const base = { day: '2026-12-25', note: null };
    expect(
      specialDaySchema.safeParse({ ...base, isClosed: true, openMin: null, closeMin: null }).success,
    ).toBe(true);
    expect(
      specialDaySchema.safeParse({ ...base, isClosed: false, openMin: 720, closeMin: 1200 }).success,
    ).toBe(true);
    expect(
      specialDaySchema.safeParse({ ...base, isClosed: false, openMin: null, closeMin: 1200 }).success,
    ).toBe(false);
    expect(
      specialDaySchema.safeParse({
        ...base,
        day: '25/12/2026',
        isClosed: true,
        openMin: null,
        closeMin: null,
      }).success,
    ).toBe(false);
  });
});

describe('business & staff updates', () => {
  it('rejects empty patches and normalises cleared text to null', () => {
    expect(updateBusinessSchema.safeParse({}).success).toBe(false);
    expect(updateBusinessSchema.parse({ description: '  ' })).toEqual({ description: null });
    expect(updateBusinessSchema.safeParse({ googleMapsLink: 'http://maps.example.com' }).success).toBe(false);
  });

  it('staff cannot send privileged fields to /staff/me', () => {
    expect(updateMyStaffSchema.safeParse({ displayName: 'Devon K.' }).success).toBe(true);
    expect(updateMyStaffSchema.safeParse({ displayName: 'Devon K.', permissionLevel: 5 }).success).toBe(
      false,
    );
    expect(updateMyStaffSchema.safeParse({ userId: uuid }).success).toBe(false);
  });

  it('time off must not end before it starts', () => {
    expect(createTimeOffSchema.safeParse({ fromDay: '2026-12-20', toDay: '2026-12-19' }).success).toBe(false);
    expect(createTimeOffSchema.safeParse({ fromDay: '2026-12-20', toDay: '2026-12-20' }).success).toBe(true);
  });

  it('services limited to selected staff must name some', () => {
    const svc = { name: 'Cut', durationMins: 30, price: 35, staffMode: 'selected' as const };
    expect(createServiceSchema.safeParse(svc).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...svc, staffIds: [uuid] }).success).toBe(true);
    expect(createServiceSchema.safeParse({ ...svc, staffMode: 'any', price: 35.123 }).success).toBe(false);
  });

  it('invite acceptance needs a well-formed token and a full week', () => {
    const token = 'a'.repeat(43);
    const hours = week().map(({ weekday, isOpen }) => ({
      weekday,
      isWorking: isOpen,
      startMin: 540,
      endMin: 1080,
    }));
    expect(acceptInviteSchema.safeParse({ token, profile: { displayName: 'Aisha M.' }, hours }).success).toBe(
      true,
    );
    expect(
      acceptInviteSchema.safeParse({ token: 'short', profile: { displayName: 'A' }, hours }).success,
    ).toBe(false);
  });

  it('uploads are images up to 2 MB', () => {
    expect(uploadRequestSchema.safeParse({ contentType: 'image/png', size: 1024 }).success).toBe(true);
    expect(uploadRequestSchema.safeParse({ contentType: 'image/svg+xml', size: 1024 }).success).toBe(false);
    expect(uploadRequestSchema.safeParse({ contentType: 'image/png', size: 3 * 1024 * 1024 }).success).toBe(
      false,
    );
  });
});

describe('appointments', () => {
  const base = { staffId: uuid, serviceId: uuid, start: '2026-12-21T15:00:00Z' };

  it('takes exactly one of customerId / customer and defaults to accepted', () => {
    expect(createAppointmentSchema.safeParse(base).success).toBe(false);
    expect(
      createAppointmentSchema.safeParse({ ...base, customerId: uuid, customer: { name: 'X' } }).success,
    ).toBe(false);
    expect(createAppointmentSchema.parse({ ...base, customerId: uuid }).status).toBe('accepted');
    expect(
      createAppointmentSchema.safeParse({ ...base, customerId: uuid, start: 'Oct 21 2:30 PM' }).success,
    ).toBe(false);
  });

  it('list filters accept one or many statuses', () => {
    expect(listAppointmentsQuerySchema.parse({ status: 'pending' }).status).toEqual(['pending']);
    expect(listAppointmentsQuerySchema.parse({ status: ['pending', 'accepted'], limit: '10' })).toMatchObject(
      {
        status: ['pending', 'accepted'],
        limit: 10,
      },
    );
    expect(listAppointmentsQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
  });

  it('public bookings require email consent, a customer email and a verification token', () => {
    const booking = {
      businessSlug: 'mikes-luxury',
      ...base,
      customer: { name: 'Sam L.', email: 'sam@example.com' },
      consent: { email: true },
      verificationToken: 'v',
    };
    expect(publicBookingSchema.safeParse(booking).success).toBe(true);
    expect(publicBookingSchema.safeParse({ ...booking, consent: { email: false } }).success).toBe(false);
    expect(publicBookingSchema.safeParse({ ...booking, customer: { name: 'Sam L.' } }).success).toBe(false);
    expect(publicBookingSchema.safeParse({ ...booking, verificationToken: '' }).success).toBe(false);
  });
});

describe('booking form', () => {
  const svc = '00000000-0000-4000-8000-0000000000a1';
  const st = '00000000-0000-4000-8000-0000000000b2';
  const cust = '00000000-0000-4000-8000-0000000000c3';
  const base: BookingForm = {
    clientMode: 'existing',
    customerId: cust,
    name: '',
    phone: '',
    email: '',
    serviceId: svc,
    staffId: st,
    date: '2026-12-21',
    start: '2026-12-21T15:00:00.000Z',
    note: '',
  };

  it('needs a client, a valid new-client contact and a picked time', () => {
    expect(bookingFormSchema.safeParse(base).success).toBe(true);
    const paths = (v: BookingForm) =>
      (bookingFormSchema.safeParse(v).error?.issues ?? []).map((i) => i.path.join('.'));
    expect(paths({ ...base, customerId: '' })).toEqual(['customerId']);
    expect(paths({ ...base, clientMode: 'new' })).toEqual(['name']);
    expect(paths({ ...base, clientMode: 'new', name: 'Kim', phone: 'abc', email: 'nope' })).toEqual([
      'phone',
      'email',
    ]);
    expect(paths({ ...base, start: '' })).toEqual(['start']);
  });

  it('converts to a confirmed create body the API accepts', () => {
    const existing = toCreateAppointment({ ...base, note: 'Fringe' });
    expect(createAppointmentSchema.parse(existing)).toMatchObject({
      customerId: cust,
      status: 'accepted',
      note: 'Fringe',
    });
    const fresh = toCreateAppointment({ ...base, clientMode: 'new', name: 'Kim', email: 'kim@example.com' });
    expect(createAppointmentSchema.parse(fresh).customer).toEqual({ name: 'Kim', email: 'kim@example.com' });
  });

  it('patches only what changed', () => {
    const current = { start: base.start, staffId: st, serviceId: svc, note: 'Old' };
    expect(toUpdateAppointment({ ...base, note: 'Old' }, current)).toBeNull();
    expect(toUpdateAppointment({ ...base, note: '' }, current)).toEqual({ note: null });
    const later = '2026-12-21T16:00:00.000Z';
    expect(toUpdateAppointment({ ...base, start: later, note: 'Old' }, current)).toEqual({ start: later });
  });
});

describe('serviceFormSchema / toServiceInput', () => {
  const base = {
    name: ' Skin fade ',
    description: '',
    durationMins: 45,
    bufferMins: 0,
    price: '',
    category: '',
    icon: '',
    staffMode: 'any' as const,
    staffIds: [],
  };
  const staffId = '3f1c8a52-7d1e-4b8f-9b4a-2a1d6c0e9f11';

  it('maps blanks to null, hides an empty price and leaves staff alone for "any"', () => {
    const body = toServiceInput(serviceFormSchema.parse(base));
    expect(body).toEqual({
      name: 'Skin fade',
      description: null,
      durationMins: 45,
      bufferMins: 0,
      price: null,
      category: null,
      icon: null,
      staffMode: 'any',
    });
    expect(createServiceSchema.safeParse(body).success).toBe(true);
  });

  it('parses a price and sends the selected staff', () => {
    const body = toServiceInput(
      serviceFormSchema.parse({ ...base, price: '35.5', staffMode: 'selected', staffIds: [staffId] }),
    );
    expect(body).toMatchObject({ price: 35.5, staffMode: 'selected', staffIds: [staffId] });
    expect(updateServiceSchema.safeParse(body).success).toBe(true);
  });

  it('rejects a bad price and "selected" with nobody picked', () => {
    expect(serviceFormSchema.safeParse({ ...base, price: '12.345' }).success).toBe(false);
    expect(serviceFormSchema.safeParse({ ...base, price: 'abc' }).success).toBe(false);
    const r = serviceFormSchema.safeParse({ ...base, staffMode: 'selected' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['staffIds']);
  });
});
