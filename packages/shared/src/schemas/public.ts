import { z } from 'zod';

import { validationCopy as V } from '../copy/validation';
import { customerInputSchema } from './appointments';
import { cancellationPolicySchema } from './business';
import {
  calendarDateSchema,
  emailSchema,
  isoDateTimeSchema,
  optionalText,
  personNameSchema,
  phoneSchema,
  usernameSchema,
  uuidSchema,
} from './common';

/** Public payloads never include staff email/phone, customers or other bookings (ARCHITECTURE §5). */

// ── GET /public/businesses/:slug ───────────────────────────────────────────────────────────────────
export const publicBusinessSchema = z.object({
  business: z.object({
    id: uuidSchema,
    name: z.string(),
    slug: z.string(),
    logoUrl: z.string().nullable(),
    address: z.string(),
    phone: z.string().nullable(),
    timezone: z.string(),
    slotMinutes: z.number().int(),
    description: z.string().nullable(),
    googleMapsLink: z.string().nullable(),
    showPricingTab: z.boolean(),
    pricingInfo: z.string().nullable(),
    rating: z.object({ average: z.number(), count: z.number().int() }),
    acceptingBookings: z.boolean(),
  }),
  services: z.array(
    z.object({
      id: uuidSchema,
      name: z.string(),
      description: z.string().nullable(),
      durationMins: z.number().int(),
      price: z.number().nullable(),
      currency: z.string(),
      category: z.string().nullable(),
      icon: z.string().nullable(),
    }),
  ),
  staff: z.array(
    z.object({
      id: uuidSchema,
      displayName: z.string(),
      role: z.string().nullable(),
      bio: z.string().nullable(),
      photoUrl: z.string().nullable(),
      serviceIds: z.array(uuidSchema),
    }),
  ),
  hours: z.object({
    weekdays: z.array(
      z.object({
        weekday: z.number().int(),
        isOpen: z.boolean(),
        openMin: z.number().int(),
        closeMin: z.number().int(),
      }),
    ),
    specialDays: z.array(
      z.object({
        day: z.string(),
        isClosed: z.boolean(),
        openMin: z.number().int().nullable(),
        closeMin: z.number().int().nullable(),
        note: z.string().nullable(),
      }),
    ),
  }),
  policy: cancellationPolicySchema.pick({
    hoursNotice: true,
    feeType: true,
    feeAmount: true,
    policyText: true,
  }),
});
export type PublicBusiness = z.infer<typeof publicBusinessSchema>;

// ── GET /public/businesses/:slug/availability ──────────────────────────────────────────────────────
export const availabilityQuerySchema = z.object({
  serviceId: uuidSchema,
  staffId: uuidSchema.optional(),
  date: calendarDateSchema,
});
export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;

/** GET /availability (members): as the public query, plus the booking being edited, whose own time is free. */
export const memberAvailabilityQuerySchema = availabilityQuerySchema.extend({
  ignoreId: uuidSchema.optional(),
});
export type MemberAvailabilityQuery = z.infer<typeof memberAvailabilityQuerySchema>;

export const availabilityResponseSchema = z.object({
  date: z.string(),
  status: z.enum(['ok', 'closed', 'staff_off']),
  note: z.string().nullable(),
  slots: z.array(z.object({ start: z.string(), staffId: uuidSchema, afterBooking: z.boolean() })),
});
export type AvailabilityResponse = z.infer<typeof availabilityResponseSchema>;

// ── Email verification (D-14) ──────────────────────────────────────────────────────────────────────
export const verifyStartSchema = z.object({
  businessSlug: usernameSchema,
  email: emailSchema,
  turnstileToken: z.string().min(1).max(2048),
});
export const verifyCheckSchema = z.object({
  businessSlug: usernameSchema,
  email: emailSchema,
  code: z.string().regex(/^\d{6}$/, { error: V.enterCode }),
});
export const verifyCheckResponseSchema = z.object({ verificationToken: z.string() });

// ── POST /public/bookings ──────────────────────────────────────────────────────────────────────────
export const publicBookingSchema = z.object({
  businessSlug: usernameSchema,
  serviceId: uuidSchema,
  staffId: uuidSchema,
  start: isoDateTimeSchema,
  customer: customerInputSchema.extend({ email: emailSchema }),
  note: optionalText(1000),
  consent: z.object({ email: z.literal(true), sms: z.boolean().optional() }),
  verificationToken: z.string().min(1).max(2048),
});
export type PublicBookingInput = z.infer<typeof publicBookingSchema>;
export const publicBookingResponseSchema = z.object({
  appointmentId: uuidSchema,
  status: z.literal('pending'),
  manageToken: z.string(),
});

/** Manage tokens: 32 random bytes, base64url. Sent in the body, never the URL query (not logged). */
export const manageTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, { error: V.invalidLink });

export const bookingViewSchema = z.object({ token: manageTokenSchema });
export const bookingSummarySchema = z.object({
  id: uuidSchema,
  status: z.string(),
  start: z.string(),
  end: z.string(),
  businessName: z.string(),
  businessSlug: z.string(),
  timezone: z.string(),
  serviceName: z.string(),
  staffName: z.string(),
  canCancel: z.boolean(),
  canReview: z.boolean(),
});
export type BookingSummary = z.infer<typeof bookingSummarySchema>;

export const publicCancelSchema = z.object({ token: manageTokenSchema, reason: optionalText(500) });
export const publicCancelResponseSchema = z.object({
  status: z.literal('cancelled'),
  lateCancel: z.boolean(),
});

export const publicWaitlistSchema = z
  .object({
    businessSlug: usernameSchema,
    serviceId: uuidSchema,
    staffId: uuidSchema.optional(),
    dateFrom: calendarDateSchema,
    dateTo: calendarDateSchema.optional(),
    preferredTime: optionalText(40),
    customer: customerInputSchema.extend({ email: emailSchema }),
    verificationToken: z.string().min(1).max(2048),
  })
  .refine((v) => v.dateTo === undefined || v.dateTo >= v.dateFrom, {
    error: V.checkDates,
    path: ['dateTo'],
  });
export type PublicWaitlistInput = z.infer<typeof publicWaitlistSchema>;
export const createdIdSchema = z.object({ id: uuidSchema });

export const publicReviewSchema = z.object({
  appointmentId: uuidSchema,
  token: manageTokenSchema,
  rating: z.number().int().min(1).max(5),
  comment: optionalText(2000),
});
export type PublicReviewInput = z.infer<typeof publicReviewSchema>;

/** `Idempotency-Key` request header (POST /public/bookings). */
export const idempotencyKeySchema = z.string().regex(/^[\w.:-]{8,100}$/, { error: V.invalidIdempotencyKey });

// ── Booking page forms (`/book/[slug]`) ─────────────────────────────────────────────────────────────
/** "Your details" step: string inputs (blank phone / note allowed); `toPublicBooking` builds the request. */
export const bookingDetailsFormSchema = z.object({
  name: personNameSchema,
  email: emailSchema,
  phone: z.union([z.literal(''), phoneSchema]),
  note: z.string().trim().max(1000),
  smsConsent: z.boolean(),
});
export type BookingDetailsFormValues = z.input<typeof bookingDetailsFormSchema>;
export type BookingDetailsFormOutput = z.output<typeof bookingDetailsFormSchema>;

/** The 6-digit code step. */
export const bookingCodeFormSchema = verifyCheckSchema.pick({ code: true });
export type BookingCodeForm = z.infer<typeof bookingCodeFormSchema>;

export function toPublicBooking(
  pick: {
    businessSlug: string;
    serviceId: string;
    staffId: string;
    start: string;
    verificationToken: string;
  },
  v: BookingDetailsFormOutput,
): PublicBookingInput {
  const phone = v.phone === '' ? undefined : v.phone;
  return {
    ...pick,
    customer: { name: v.name, email: v.email, ...(phone ? { phone } : {}) },
    note: v.note === '' ? null : v.note,
    // SMS needs a number to text; email consent is required to book at all (CASL: transactional).
    consent: { email: true, sms: phone ? v.smsConsent : false },
  };
}

/** "Join the waitlist" (a fully booked day): string inputs; `toPublicWaitlist` builds the request. */
export const waitlistFormSchema = z
  .object({
    name: personNameSchema,
    email: emailSchema,
    phone: z.union([z.literal(''), phoneSchema]),
    dateFrom: calendarDateSchema,
    dateTo: z.union([z.literal(''), calendarDateSchema]),
    preferredTime: z.string().trim().max(40),
  })
  .refine((v) => v.dateTo === '' || v.dateTo >= v.dateFrom, { error: V.checkDates, path: ['dateTo'] });
export type WaitlistFormValues = z.input<typeof waitlistFormSchema>;
export type WaitlistFormOutput = z.output<typeof waitlistFormSchema>;

export function toPublicWaitlist(
  pick: { businessSlug: string; serviceId: string; staffId?: string; verificationToken: string },
  v: WaitlistFormOutput,
): PublicWaitlistInput {
  return {
    businessSlug: pick.businessSlug,
    serviceId: pick.serviceId,
    ...(pick.staffId ? { staffId: pick.staffId } : {}),
    dateFrom: v.dateFrom,
    ...(v.dateTo === '' ? {} : { dateTo: v.dateTo }),
    preferredTime: v.preferredTime === '' ? null : v.preferredTime,
    customer: { name: v.name, email: v.email, ...(v.phone === '' ? {} : { phone: v.phone }) },
    verificationToken: pick.verificationToken,
  };
}

/** Star rating on the manage page (radio values are strings); `toPublicReview` builds the request. */
export const reviewFormSchema = z.object({
  rating: z.enum(['1', '2', '3', '4', '5'], { error: V.chooseStars }),
  comment: z.string().trim().max(2000),
});
export type ReviewFormValues = z.input<typeof reviewFormSchema>;
export type ReviewFormOutput = z.output<typeof reviewFormSchema>;

export function toPublicReview(
  link: { appointmentId: string; token: string },
  v: ReviewFormOutput,
): PublicReviewInput {
  return { ...link, rating: Number(v.rating), comment: v.comment === '' ? null : v.comment };
}
